// @ts-check
import { ERR, FEATURES, LIMITS, TYPES, VERSION, isNum, makeMessage, readMessage } from './protocol.js';
import { Reassembler } from './chunker.js';
import { Track, TrackStore, isWireCue } from './track.js';
import { DEFAULT_STYLE, sanitizeStyle } from './style.js';

/**
 * The three things a receiver needs from its surroundings. Any player can supply them, so the same engine runs in a Cast receiver, in another kind of receiver or in a test.
 *
 * @typedef {Object} ReceiverTransport  how messages come and go
 * @property {(senderId: string, message: object) => void} send  `senderId` is the peer to answer
 * @property {(handler: (senderId: string, raw: unknown) => void) => void} onMessage
 *
 * @typedef {Object} Clock  where the video is
 * @property {() => number | null} nowMs  the media time in milliseconds, or null when nothing is playing
 *
 * @typedef {Object} Renderer  how the text gets on the screen
 * @property {(texts: string[], track: { direction: string, language?: string }) => void} show  the cue texts now showing (more than one when cues overlap)
 * @property {() => void} clear
 * @property {(style: import('./style.js').Style) => void} setStyle  the whole style, defaults already applied
 */

/** The receiver engine: it keeps the tracks the sender sends, and tells its renderer what to show at the time its clock says. */
export class IceCastReceiver {
  /**
   * @param {{ transport: ReceiverTransport, clock: Clock, renderer: Renderer, info?: { name?: string, version?: string }, tickMs?: number, schedule?: (fn: () => void, ms: number) => unknown, limits?: Partial<typeof LIMITS> }} options
   */
  constructor({ transport, clock, renderer, info = {}, tickMs = 100, schedule, limits }) {
    this.transport = transport;
    this.clock = clock;
    this.renderer = renderer;
    this.info = { name: 'ice-cast-receiver', version: '0.1.0', ...info };
    this.limits = { ...LIMITS, ...limits };
    this.tickMs = tickMs;
    this.schedule = schedule ?? ((fn, ms) => setInterval(fn, ms));
    this.store = new TrackStore();
    /** @type {Map<string, { info: import('./track.js').TrackInfo, assembler: Reassembler, cues: number }>} */
    this.pending = new Map();
    /** @type {import('./style.js').Style} */
    this.style = {};
    this.lastKey = '';
    this.timer = /** @type {unknown} */ (null);
  }

  /** Starts listening and drawing. */
  start() {
    this.transport.onMessage((senderId, raw) => this.handle(senderId, raw));
    this.renderer.setStyle({ ...DEFAULT_STYLE });
    this.timer = this.schedule(() => this.tick(), this.tickMs);
  }

  /** One drawing step: asks the clock and shows what belongs to that time. Called by the timer; a test calls it by hand. */
  tick() {
    const track = this.store.current;
    const t = this.clock.nowMs();
    if (!track || t === null) return this.show([], '');
    const texts = track.textsAt(t);
    this.show(texts, track.info.id, track);
  }

  /** @param {string[]} texts @param {string} trackId @param {Track} [track] */
  show(texts, trackId, track) {
    const key = trackId + '\u0001' + texts.join('\u0000');
    if (key === this.lastKey) return; // the same picture: nothing to redraw
    this.lastKey = key;
    if (!texts.length || !track) this.renderer.clear();
    else this.renderer.show(texts, { direction: track.info.direction, language: track.info.language });
  }

  /** @param {string} senderId @param {unknown} raw */
  handle(senderId, raw) {
    const read = readMessage(raw);
    if (!read.ok) {
      if (read.id) this.reply(senderId, read.id, TYPES.ERROR, { code: read.code, message: read.reason });
      return;
    }
    const m = read.msg;
    try {
      this.dispatch(senderId, m);
    } catch (e) {
      if (m.id) this.reply(senderId, m.id, TYPES.ERROR, { code: ERR.INTERNAL, message: String(e && /** @type {any} */ (e).message) });
    }
  }

  /**
   * @param {string} senderId
   * @param {string | undefined} re  the request's id to answer (nothing is sent when there is none)
   * @param {string} type
   * @param {Record<string, any>} [body]
   */
  reply(senderId, re, type, body = {}) {
    if (!re) return;
    this.transport.send(senderId, makeMessage(type, { ...body, re }));
  }

  /** @param {string} from @param {Record<string, any>} m */
  dispatch(from, m) {
    const id = typeof m.id === 'string' ? m.id : undefined;
    const bad = (/** @type {string} */ reason, code = ERR.BAD_MESSAGE) => this.reply(from, id, TYPES.ERROR, { code, message: reason });

    switch (m.type) {
      case TYPES.HELLO:
        return this.reply(from, id, TYPES.READY, {
          version: VERSION,
          features: FEATURES,
          receiver: this.info,
          limits: { maxMessageBytes: this.limits.maxMessageBytes, targetChunkBytes: this.limits.targetChunkBytes, maxTracks: this.limits.maxTracks, maxCuesPerTrack: this.limits.maxCuesPerTrack },
          state: this.state(),
        });

      case TYPES.TRACK_BEGIN: {
        const t = m.track;
        if (!t || typeof t.id !== 'string' || !t.id) return bad('track.id is required');
        if (!Number.isInteger(m.chunks) || m.chunks < 1 || m.chunks > this.limits.maxChunksPerTrack) return bad('chunks is out of range', ERR.LIMIT);
        if (!isNum(m.cues, 0, this.limits.maxCuesPerTrack)) return bad('too many cues', ERR.LIMIT);
        if (!this.store.tracks.has(t.id) && this.store.tracks.size + this.pending.size >= this.limits.maxTracks && !this.pending.has(t.id)) return bad('too many tracks', ERR.LIMIT);
        const info = {
          id: t.id,
          language: typeof t.language === 'string' ? t.language.slice(0, 35) : undefined,
          label: typeof t.label === 'string' ? t.label.slice(0, 100) : undefined,
          kind: /** @type {'subtitles' | 'captions'} */ (t.kind === 'captions' ? 'captions' : 'subtitles'),
          direction: /** @type {'auto' | 'ltr' | 'rtl'} */ (t.direction === 'rtl' || t.direction === 'ltr' ? t.direction : 'auto'),
        };
        this.pending.set(t.id, { info, assembler: new Reassembler(m.chunks), cues: m.cues });
        return this.reply(from, id, TYPES.OK);
      }

      case TYPES.TRACK_CHUNK: {
        const p = typeof m.trackId === 'string' ? this.pending.get(m.trackId) : undefined;
        if (!p) return bad('no such track is being sent', ERR.UNKNOWN_TRACK);
        if (!Array.isArray(m.cues) || !m.cues.every(isWireCue)) return bad('a cue is malformed or its text is too long', ERR.LIMIT);
        if (!p.assembler.add(m.index, m.cues)) return bad('chunk index is out of range');
        return;
      }

      case TYPES.TRACK_END: {
        const p = typeof m.trackId === 'string' ? this.pending.get(m.trackId) : undefined;
        if (!p) return bad('no such track is being sent', ERR.UNKNOWN_TRACK);
        if (!p.assembler.complete) return this.reply(from, id, TYPES.TRACK_ACK, { trackId: m.trackId, status: 'incomplete', missing: p.assembler.missing() });
        const cues = p.assembler.cues();
        if (cues.length > this.limits.maxCuesPerTrack) {
          this.pending.delete(m.trackId);
          return bad('too many cues', ERR.LIMIT);
        }
        const previous = this.store.tracks.get(p.info.id);
        const track = new Track(p.info, cues);
        if (previous) track.offsetMs = previous.offsetMs; // sending a track again (the same id) keeps its timing
        this.store.put(track);
        this.pending.delete(m.trackId);
        this.lastKey = ''; // the track may be on screen: draw it again
        return this.reply(from, id, TYPES.TRACK_ACK, { trackId: m.trackId, status: 'complete', cues: cues.length });
      }

      case TYPES.TRACK_SELECT: {
        if (m.trackId !== null && typeof m.trackId !== 'string') return bad('trackId must be a string or null');
        if (m.trackId !== null && !this.store.tracks.has(m.trackId)) return bad('no such track', ERR.UNKNOWN_TRACK);
        this.store.selected = m.trackId;
        this.lastKey = '';
        this.tick();
        return this.reply(from, id, TYPES.OK);
      }

      case TYPES.TRACK_REMOVE: {
        if (typeof m.trackId !== 'string') return bad('trackId is required');
        this.store.remove(m.trackId);
        this.pending.delete(m.trackId);
        this.lastKey = '';
        this.tick();
        return this.reply(from, id, TYPES.OK);
      }

      case TYPES.STYLE_SET: {
        // `style: null` goes back to the defaults; otherwise the given fields are changed and the others stay.
        this.style = m.style === null ? {} : { ...this.style, ...sanitizeStyle(m.style) };
        this.renderer.setStyle({ ...DEFAULT_STYLE, ...this.style });
        return this.reply(from, id, TYPES.OK);
      }

      case TYPES.TIMING_SET: {
        if (!isNum(m.offsetMs, -600000, 600000)) return bad('offsetMs must be a number of milliseconds within ten minutes');
        const track = m.trackId === undefined ? this.store.current : this.store.tracks.get(m.trackId);
        if (!track) return bad('no such track', ERR.UNKNOWN_TRACK);
        track.offsetMs = Math.round(m.offsetMs);
        this.lastKey = '';
        this.tick();
        return this.reply(from, id, TYPES.OK);
      }

      case TYPES.STATE_GET:
        return this.reply(from, id, TYPES.STATE, { state: this.state() });

      case TYPES.RESET:
        this.store.clear();
        this.pending.clear();
        this.style = {};
        this.renderer.setStyle({ ...DEFAULT_STYLE });
        this.lastKey = '';
        this.tick();
        return this.reply(from, id, TYPES.OK);

      default:
        // A type this receiver does not know (a newer sender): answered only when the sender asked for an answer; never an exception.
        return this.reply(from, id, TYPES.ERROR, { code: ERR.UNSUPPORTED_TYPE, message: `unknown type ${String(m.type).slice(0, 40)}` });
    }
  }

  state() {
    return { ...this.store.describe(), style: { ...DEFAULT_STYLE, ...this.style } };
  }
}
