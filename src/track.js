// @ts-check
import { LIMITS, isNum } from './protocol.js';

/**
 * @typedef {import('./chunker.js').WireCue} WireCue
 * @typedef {{ id: string, language?: string, label?: string, kind: 'subtitles' | 'captions', direction: 'auto' | 'ltr' | 'rtl' }} TrackInfo
 */

/** A subtitle track: its cues, sorted by start time, and what to show at a given time. */
export class Track {
  /**
   * @param {TrackInfo} info
   * @param {WireCue[]} cues
   */
  constructor(info, cues) {
    this.info = info;
    /** Shifts the track in time: positive = the cues come later (the subtitles are early otherwise). Milliseconds. */
    this.offsetMs = 0;
    this.cues = [...cues].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    // The longest a cue lasts: a search for the cues showing at a time only looks back that far, so overlapping cues are found without a scan of the whole track.
    this.longest = this.cues.reduce((m, c) => Math.max(m, c[1] - c[0]), 0);
  }

  /**
   * The texts to show at a media time (the track's own offset applied). More than one when cues overlap, in the order they started.
   * @param {number} mediaMs
   * @returns {string[]}
   */
  textsAt(mediaMs) {
    const t = mediaMs - this.offsetMs;
    const cues = this.cues;
    // The last cue that has started: binary search.
    let lo = 0;
    let hi = cues.length - 1;
    let at = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (cues[mid][0] <= t) {
        at = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    /** @type {string[]} */
    const out = [];
    for (let i = at; i >= 0 && cues[i][0] > t - this.longest - 1; i--) {
      if (t < cues[i][1]) out.push(cues[i][2]);
    }
    return out.reverse();
  }
}

/**
 * Whether a cue from the wire is well formed and inside the limits.
 * @param {unknown} c
 * @returns {c is WireCue}
 */
export function isWireCue(c) {
  return Array.isArray(c) && c.length === 3 && isNum(c[0], 0) && isNum(c[1], 0) && typeof c[2] === 'string' && c[2].length <= LIMITS.maxCueTextLength && c[1] >= c[0];
}

/** What a receiver keeps: the tracks, which one is chosen, and the look of the text. */
export class TrackStore {
  constructor() {
    /** @type {Map<string, Track>} */
    this.tracks = new Map();
    /** @type {string | null} */
    this.selected = null;
  }

  /** @param {Track} track */
  put(track) {
    this.tracks.set(track.info.id, track);
  }

  /** @param {string} id */
  remove(id) {
    this.tracks.delete(id);
    if (this.selected === id) this.selected = null;
  }

  clear() {
    this.tracks.clear();
    this.selected = null;
  }

  get current() {
    return this.selected ? this.tracks.get(this.selected) ?? null : null;
  }

  /** What `state` reports. */
  describe() {
    return {
      selected: this.selected,
      tracks: [...this.tracks.values()].map((t) => ({ ...t.info, cues: t.cues.length, offsetMs: t.offsetMs })),
    };
  }
}
