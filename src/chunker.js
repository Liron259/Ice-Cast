// @ts-check
import { utf8Length, LIMITS } from './protocol.js';

/**
 * A cue on the wire is an array `[startMs, endMs, text]`: no keys, so a long film's subtitles fit in as few messages as possible.
 * @typedef {[number, number, string]} WireCue
 */

/** The bytes a chunk message adds around its cues (the envelope, the track id, the index): counted once, generously. */
const OVERHEAD = 400;

/**
 * Splits cues into chunks whose JSON stays under `maxBytes` (the whole message, UTF-8). A single cue larger than a chunk cannot be sent: it is cut short with an ellipsis.
 * @param {WireCue[]} cues
 * @param {number} [maxBytes]
 * @returns {WireCue[][]}
 */
export function chunkCues(cues, maxBytes = LIMITS.targetChunkBytes) {
  const room = Math.max(1000, maxBytes - OVERHEAD);
  /** @type {WireCue[][]} */
  const chunks = [];
  let current = /** @type {WireCue[]} */ ([]);
  let size = 2; // the brackets of the array
  for (const cue of cues) {
    let c = cue;
    let bytes = utf8Length(JSON.stringify(c)) + 1; // + the comma
    if (bytes > room) {
      // (every character is at least one byte, so cutting as many characters as there are bytes over is always enough; the ellipsis is three bytes)
      const keep = Math.max(0, c[2].length - (bytes - room) - 3);
      c = [c[0], c[1], c[2].slice(0, keep) + '…'];
      bytes = utf8Length(JSON.stringify(c)) + 1;
    }
    if (current.length && size + bytes > room) {
      chunks.push(current);
      current = [];
      size = 2;
    }
    current.push(c);
    size += bytes;
  }
  if (current.length || !chunks.length) chunks.push(current);
  return chunks;
}

/** Puts the chunks of a track back together, as they arrive (in any order, with repeats and gaps). */
export class Reassembler {
  /** @param {number} total how many chunks the track has */
  constructor(total) {
    this.total = total;
    /** @type {(WireCue[] | undefined)[]} */
    this.parts = new Array(total);
    this.count = 0;
  }

  /**
   * @param {number} index
   * @param {WireCue[]} cues
   * @returns {boolean} false when the index is outside the track
   */
  add(index, cues) {
    if (!Number.isInteger(index) || index < 0 || index >= this.total) return false;
    if (!this.parts[index]) this.count++;
    this.parts[index] = cues; // a repeated chunk replaces itself
    return true;
  }

  /** The indexes of the chunks that have not arrived. */
  missing() {
    const out = [];
    for (let i = 0; i < this.total; i++) if (!this.parts[i]) out.push(i);
    return out;
  }

  get complete() {
    return this.count === this.total;
  }

  /** All the cues, in the order of the chunks. Only when complete. */
  cues() {
    /** @type {WireCue[]} */
    const out = [];
    for (const part of this.parts) if (part) for (const c of part) out.push(c);
    return out;
  }
}
