// @ts-check
/**
 * Ice Cast wire protocol, version 1: the names, the limits and the checks every sender and receiver shares.
 * The whole protocol is in SPEC.md; this file is its constants. Nothing here touches Cast, the DOM or a player.
 */

/** The protocol's major version, in every message as `icecast`. A receiver answers a version it does not know with `unsupported_version`. */
export const VERSION = 1;

/** The Cast custom-message namespace. (A Cast namespace is any `urn:x-cast:` name: there is no registry. This one is the protocol's.) */
export const NAMESPACE = 'urn:x-cast:ice-cast.v1';

/** Message types. Sender to receiver: HELLO, TRACK_*, STYLE_SET, TIMING_SET, STATE_GET, RESET. Receiver to sender: READY, OK, TRACK_ACK, STATE, ERROR. */
export const TYPES = Object.freeze({
  HELLO: 'hello',
  READY: 'ready',
  OK: 'ok',
  ERROR: 'error',
  TRACK_BEGIN: 'track.begin',
  TRACK_CHUNK: 'track.chunk',
  TRACK_END: 'track.end',
  TRACK_ACK: 'track.ack',
  TRACK_SELECT: 'track.select',
  TRACK_REMOVE: 'track.remove',
  STYLE_SET: 'style.set',
  TIMING_SET: 'timing.set',
  STATE_GET: 'state.get',
  STATE: 'state',
  RESET: 'reset',
});

/** Error codes (`error.code`). */
export const ERR = Object.freeze({
  BAD_MESSAGE: 'bad_message', // not JSON, no `icecast`/`type`, or a required field is missing or of the wrong kind
  UNSUPPORTED_VERSION: 'unsupported_version',
  UNSUPPORTED_TYPE: 'unsupported_type', // a type this receiver does not know (only answered when the message has an `id`)
  UNKNOWN_TRACK: 'unknown_track',
  LIMIT: 'limit', // too many tracks, cues, or text too long
  INCOMPLETE: 'incomplete', // the track's chunks did not all arrive
  INTERNAL: 'internal',
});

/**
 * What a receiver or sender can do, in `features` (an array of names). A name that starts with `x-` is an extension; a feature a peer does not list must not be used with it.
 * v1 features: `text.cues` (tracks of timed cues), `style` (style.set), `timing` (timing.set), `state` (state.get).
 */
export const FEATURES = Object.freeze(['text.cues', 'style', 'timing', 'state']);

/**
 * Sizes. A Cast message may be up to 64 KiB; a chunk is kept well under that (its JSON, in UTF-8 bytes), because the envelope and the transport add to it.
 */
export const LIMITS = Object.freeze({
  maxMessageBytes: 60000,
  targetChunkBytes: 44000,
  maxTracks: 8,
  maxCuesPerTrack: 20000,
  maxCueTextLength: 2000,
  maxChunksPerTrack: 2000,
});

/** Length of a string in UTF-8 bytes (what counts against a Cast message's size). */
export function utf8Length(text) {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4; // a surrogate pair is one 4-byte character
      i++;
    } else n += 3;
  }
  return n;
}

let counter = 0;
/** A message id, unique within a sender's life. */
export const newId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

/**
 * Builds a message. `id` makes it a request: the peer answers with a message whose `re` is that id. Messages without an id are one-way (chunks).
 * @param {string} type
 * @param {Record<string, any>} [body]
 * @param {string} [id]
 */
export function makeMessage(type, body = {}, id) {
  /** @type {Record<string, any>} */
  const m = { icecast: VERSION, type, ...body };
  if (id) m.id = id;
  return m;
}

/**
 * Reads what a transport delivered (a string or an object) into a message, or says why it is not one.
 * @param {unknown} raw
 * @returns {{ ok: true, msg: Record<string, any> } | { ok: false, code: string, reason: string, id?: string }}
 */
export function readMessage(raw) {
  let m = raw;
  if (typeof raw === 'string') {
    try {
      m = JSON.parse(raw);
    } catch {
      return { ok: false, code: ERR.BAD_MESSAGE, reason: 'not JSON' };
    }
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { ok: false, code: ERR.BAD_MESSAGE, reason: 'not an object' };
  const o = /** @type {Record<string, any>} */ (m);
  const id = typeof o.id === 'string' ? o.id : undefined;
  if (typeof o.icecast !== 'number') return { ok: false, code: ERR.BAD_MESSAGE, reason: 'no "icecast" version', id };
  if (o.icecast !== VERSION) return { ok: false, code: ERR.UNSUPPORTED_VERSION, reason: `version ${o.icecast} is not supported`, id };
  if (typeof o.type !== 'string' || !o.type) return { ok: false, code: ERR.BAD_MESSAGE, reason: 'no "type"', id };
  return { ok: true, msg: o };
}

/** Whether a value is a finite number in a range. */
export const isNum = (v, min = -Infinity, max = Infinity) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
