// @ts-check
import { ERR, LIMITS, TYPES, makeMessage, newId, readMessage } from './protocol.js';
import { chunkCues } from './chunker.js';

/**
 * How a sender reaches its receiver. Any Cast library (or any other channel: a WebSocket, a test) can supply it.
 *
 * @typedef {Object} SenderTransport
 * @property {(message: object) => Promise<void> | void} send
 * @property {(handler: (raw: unknown) => void) => (() => void) | void} onMessage  returns a function that stops listening
 */

/** An error from the receiver, or from waiting for it. `code` is one of `ERR` (or `timeout`, `closed`). */
export class IceCastError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.name = 'IceCastError';
    this.code = code;
  }
}

/** The sender side: sends tracks to a receiver, chooses between them, and sets the look and the timing. Every call resolves when the receiver has answered. */
export class IceCastSender {
  /**
   * @param {{ transport: SenderTransport, client?: { name?: string, version?: string }, timeoutMs?: number, retries?: number, chunkBytes?: number }} options
   */
  constructor({ transport, client = {}, timeoutMs = 4000, retries = 3, chunkBytes = LIMITS.targetChunkBytes }) {
    this.transport = transport;
    this.client = client;
    this.timeoutMs = timeoutMs;
    this.retries = retries;
    this.chunkBytes = chunkBytes;
    /** @type {Map<string, { resolve: (m: Record<string, any>) => void, reject: (e: Error) => void, timer: any }>} */
    this.waiting = new Map();
    /** What the receiver said about itself in `ready` (null before `connect`). */
    this.receiver = /** @type {Record<string, any> | null} */ (null);
    this.closed = false;
    this.stop = this.transport.onMessage((raw) => this.onMessage(raw)) || (() => {});
  }

  /** @param {unknown} raw */
  onMessage(raw) {
    const read = readMessage(raw);
    if (!read.ok) return;
    const m = read.msg;
    const w = typeof m.re === 'string' ? this.waiting.get(m.re) : undefined;
    if (!w) return;
    clearTimeout(w.timer);
    this.waiting.delete(m.re);
    if (m.type === TYPES.ERROR) w.reject(new IceCastError(String(m.code ?? ERR.INTERNAL), String(m.message ?? 'the receiver refused')));
    else w.resolve(m);
  }

  /**
   * Sends a request and waits for the receiver's answer.
   * @param {string} type
   * @param {Record<string, any>} [body]
   * @param {number} [timeoutMs]
   * @returns {Promise<Record<string, any>>}
   */
  request(type, body = {}, timeoutMs = this.timeoutMs) {
    if (this.closed) return Promise.reject(new IceCastError('closed', 'the sender is closed'));
    const id = newId();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new IceCastError('timeout', `no answer to ${type} in ${timeoutMs} ms`));
      }, timeoutMs);
      this.waiting.set(id, { resolve, reject, timer });
      Promise.resolve(this.transport.send(makeMessage(type, body, id))).catch((e) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        reject(new IceCastError('closed', String(e && e.message ? e.message : e)));
      });
    });
  }

  /** A request that is tried again when no answer comes (the first message after a session starts can be lost). */
  async requestWithRetry(type, body = {}) {
    let last = /** @type {unknown} */ (null);
    for (let i = 0; i <= this.retries; i++) {
      try {
        return await this.request(type, body);
      } catch (e) {
        last = e;
        if (!(e instanceof IceCastError) || e.code !== 'timeout') throw e;
      }
    }
    throw last;
  }

  /**
   * Says hello and learns what the receiver can do. Rejects when there is no Ice Cast receiver on the other end (a receiver that does not know the protocol never answers).
   * @returns {Promise<{ version: number, features: string[], receiver: Record<string, any>, limits: Record<string, number>, state: Record<string, any> }>}
   */
  async connect() {
    const m = await this.requestWithRetry(TYPES.HELLO, { features: ['text.cues', 'style', 'timing', 'state'], client: this.client });
    this.receiver = /** @type {any} */ (m);
    if (m.limits && Number.isFinite(m.limits.targetChunkBytes)) this.chunkBytes = Math.min(this.chunkBytes, m.limits.targetChunkBytes);
    return /** @type {any} */ (m);
  }

  /**
   * Sends a whole track (and waits until the receiver has all of it). Sending a track with an id the receiver already has replaces it and keeps its timing.
   * @param {{ id: string, language?: string, label?: string, kind?: 'subtitles' | 'captions', direction?: 'auto' | 'ltr' | 'rtl' }} track
   * @param {{ start: number, end: number, text: string }[]} cues  times in milliseconds of media time
   * @returns {Promise<{ chunks: number, cues: number }>}
   */
  async addTrack(track, cues) {
    const wire = /** @type {import('./chunker.js').WireCue[]} */ (cues.map((c) => [Math.round(c.start), Math.round(c.end), c.text]));
    const chunks = chunkCues(wire, this.chunkBytes);
    await this.request(TYPES.TRACK_BEGIN, { track: { kind: 'subtitles', direction: 'auto', ...track }, chunks: chunks.length, cues: wire.length });
    const sendChunk = (/** @type {number} */ index) => Promise.resolve(this.transport.send(makeMessage(TYPES.TRACK_CHUNK, { trackId: track.id, index, cues: chunks[index] })));
    for (let i = 0; i < chunks.length; i++) await sendChunk(i);
    // The end of the track: the receiver says which chunks it lacks (a message can be lost), and those are sent again.
    for (let attempt = 0; ; attempt++) {
      const ack = await this.request(TYPES.TRACK_END, { trackId: track.id }, this.timeoutMs + chunks.length * 20);
      if (ack.status === 'complete') return { chunks: chunks.length, cues: wire.length };
      if (attempt >= this.retries) throw new IceCastError(ERR.INCOMPLETE, `the receiver still lacks chunks ${JSON.stringify(ack.missing)}`);
      for (const i of /** @type {number[]} */ (ack.missing ?? [])) if (chunks[i]) await sendChunk(i);
    }
  }

  /** @param {string | null} trackId null = no subtitles */
  select(trackId) {
    return this.request(TYPES.TRACK_SELECT, { trackId });
  }

  /** @param {string} trackId */
  removeTrack(trackId) {
    return this.request(TYPES.TRACK_REMOVE, { trackId });
  }

  /** @param {import('./style.js').Style | null} style  the fields to change; null = back to the receiver's defaults */
  setStyle(style) {
    return this.request(TYPES.STYLE_SET, { style });
  }

  /**
   * @param {number} offsetMs  positive = the subtitles come later
   * @param {string} [trackId]  default: the chosen track
   */
  setOffset(offsetMs, trackId) {
    return this.request(TYPES.TIMING_SET, trackId === undefined ? { offsetMs } : { offsetMs, trackId });
  }

  async getState() {
    return (await this.request(TYPES.STATE_GET)).state;
  }

  /** Forgets everything on the receiver (tracks, style). */
  reset() {
    return this.request(TYPES.RESET);
  }

  /** Stops listening; calls after this reject. */
  close() {
    this.closed = true;
    this.stop();
    for (const [, w] of this.waiting) {
      clearTimeout(w.timer);
      w.reject(new IceCastError('closed', 'the sender is closed'));
    }
    this.waiting.clear();
  }
}
