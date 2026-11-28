// Types for the Ice Cast library (the code is plain JavaScript modules, with these declarations next to it).

export const VERSION: 1;
export const NAMESPACE: string;
export const TYPES: Readonly<Record<'HELLO' | 'READY' | 'OK' | 'ERROR' | 'TRACK_BEGIN' | 'TRACK_CHUNK' | 'TRACK_END' | 'TRACK_ACK' | 'TRACK_SELECT' | 'TRACK_REMOVE' | 'STYLE_SET' | 'TIMING_SET' | 'STATE_GET' | 'STATE' | 'RESET', string>>;
export const ERR: Readonly<Record<'BAD_MESSAGE' | 'UNSUPPORTED_VERSION' | 'UNSUPPORTED_TYPE' | 'UNKNOWN_TRACK' | 'LIMIT' | 'INCOMPLETE' | 'INTERNAL', string>>;
export const FEATURES: readonly string[];
export const LIMITS: Readonly<{ maxMessageBytes: number; targetChunkBytes: number; maxTracks: number; maxCuesPerTrack: number; maxCueTextLength: number; maxChunksPerTrack: number }>;
export function utf8Length(text: string): number;
export function newId(): string;
export function makeMessage(type: string, body?: Record<string, unknown>, id?: string): Record<string, any>;
export function readMessage(raw: unknown): { ok: true; msg: Record<string, any> } | { ok: false; code: string; reason: string; id?: string };
export function isNum(v: unknown, min?: number, max?: number): v is number;

/** `[startMs, endMs, text]` */
export type WireCue = [number, number, string];
export type Cue = { start: number; end: number; text: string };
export function chunkCues(cues: WireCue[], maxBytes?: number): WireCue[][];
export class Reassembler {
  constructor(total: number);
  add(index: number, cues: WireCue[]): boolean;
  missing(): number[];
  readonly complete: boolean;
  cues(): WireCue[];
}

export type TrackInfo = { id: string; language?: string; label?: string; kind: 'subtitles' | 'captions'; direction: 'auto' | 'ltr' | 'rtl' };
export class Track {
  constructor(info: TrackInfo, cues: WireCue[]);
  info: TrackInfo;
  offsetMs: number;
  cues: WireCue[];
  textsAt(mediaMs: number): string[];
}
export class TrackStore {
  tracks: Map<string, Track>;
  selected: string | null;
  put(track: Track): void;
  remove(id: string): void;
  clear(): void;
  readonly current: Track | null;
  describe(): { selected: string | null; tracks: (TrackInfo & { cues: number; offsetMs: number })[] };
}
export function isWireCue(c: unknown): c is WireCue;

export type Run = { text: string; i: boolean; b: boolean; u: boolean };
export function parseMarkup(text: string): Run[][];
export function plainText(text: string): string;

export type Style = {
  size?: number;
  color?: string;
  background?: string;
  edge?: 'none' | 'outline' | 'shadow';
  edgeColor?: string;
  font?: 'sans' | 'serif' | 'mono' | 'rounded';
  weight?: 400 | 700;
  bottom?: number;
  opacity?: number;
};
export const DEFAULT_STYLE: Readonly<Required<Style>>;
export function sanitizeStyle(raw: unknown): Style;

export function parseSubtitles(text: string): Cue[];
export function parseTime(t: string): number;

export type SenderTransport = {
  send(message: object): Promise<void> | void;
  /** Returns a function that stops listening. */
  onMessage(handler: (raw: unknown) => void): (() => void) | void;
};
export class IceCastError extends Error {
  code: string;
  constructor(code: string, message: string);
}
export type ReadyInfo = { version: number; features: string[]; receiver: Record<string, any>; limits: Record<string, number>; state: Record<string, any> };
export class IceCastSender {
  constructor(options: { transport: SenderTransport; client?: { name?: string; version?: string }; timeoutMs?: number; retries?: number; chunkBytes?: number });
  receiver: Record<string, any> | null;
  connect(): Promise<ReadyInfo>;
  addTrack(track: { id: string; language?: string; label?: string; kind?: 'subtitles' | 'captions'; direction?: 'auto' | 'ltr' | 'rtl' }, cues: Cue[]): Promise<{ chunks: number; cues: number }>;
  select(trackId: string | null): Promise<Record<string, any>>;
  removeTrack(trackId: string): Promise<Record<string, any>>;
  setStyle(style: Style | null): Promise<Record<string, any>>;
  setOffset(offsetMs: number, trackId?: string): Promise<Record<string, any>>;
  getState(): Promise<Record<string, any>>;
  reset(): Promise<Record<string, any>>;
  close(): void;
}

export type ReceiverTransport = {
  send(senderId: string, message: object): void;
  onMessage(handler: (senderId: string, raw: unknown) => void): void;
};
export type Clock = { nowMs(): number | null };
export type Renderer = {
  show(texts: string[], track: { direction: string; language?: string }): void;
  clear(): void;
  setStyle(style: Required<Style>): void;
};
export class IceCastReceiver {
  constructor(options: { transport: ReceiverTransport; clock: Clock; renderer: Renderer; info?: { name?: string; version?: string }; tickMs?: number; schedule?: (fn: () => void, ms: number) => unknown; limits?: Partial<typeof LIMITS> });
  start(): void;
  tick(): void;
  handle(senderId: string, raw: unknown): void;
}
export function createDomRenderer(root: HTMLElement): Renderer;
/** The direction of a line of subtitles by its letters (marks, digits and spaces never decide it); left to right when it has no letters. */
export function lineDirection(line: string): 'rtl' | 'ltr';
/** Takes the direction controls (marks, embeddings, overrides, isolates) out of a text. */
export function stripBidiControls(text: string): string;
