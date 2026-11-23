// @ts-check
/**
 * Reads subtitle files into cues: SubRip (.srt) and WebVTT (.vtt), the two a sender is likely to hold. Times come out in milliseconds. Cue text keeps `\n` and the
 * <i> <b> <u> tags (see markup.js); other tags are left in the text and dropped by the receiver.
 *
 * @typedef {{ start: number, end: number, text: string }} Cue
 */

/** "00:01:02,500", "01:02.500", "1:02:03.4" -> milliseconds, or NaN. */
export function parseTime(t) {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(t.trim());
  if (!m) return NaN;
  const ms = m[4] ? Number(m[4].padEnd(3, '0')) : 0;
  return ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + ms;
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ', '&#39;': "'", '&lrm;': '‎', '&rlm;': '‏' };

/** @param {string} text */
function tidy(text) {
  return text
    .replace(/\{\\[^}]*\}/g, '') // {\an8} style overrides of ASS-in-SRT
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39|lrm|rlm);/g, (e) => ENTITIES[/** @type {keyof typeof ENTITIES} */ (e)] ?? e)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Parses SRT or WebVTT text (it is told apart by its first line).
 * @param {string} input
 * @returns {Cue[]}
 */
export function parseSubtitles(input) {
  const text = input.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const isVtt = /^WEBVTT/.test(text);
  /** @type {Cue[]} */
  const cues = [];
  const blocks = text.split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n');
    // The line with the times is the first one that has "-->": a cue may have an id or a number line before it.
    const at = lines.findIndex((l) => l.includes('-->'));
    if (at < 0) continue;
    const m = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)/.exec(lines[at]);
    if (!m) continue;
    const start = parseTime(m[1]);
    const end = parseTime(m[2]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) continue;
    const body = tidy(lines.slice(at + 1).join('\n'));
    if (body) cues.push({ start, end, text: body });
  }
  if (isVtt && !cues.length && !/-->/.test(text)) return [];
  return cues;
}
