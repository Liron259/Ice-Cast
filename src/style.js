// @ts-check
import { isNum } from './protocol.js';

/**
 * How the text looks. Every field is optional and means "as the receiver's default" when it is absent. Sizes are relative to the picture, so they mean the same on any screen.
 *
 * @typedef {Object} Style
 * @property {number} [size] text height, percent of the picture's height (default 4.6; 2 to 12)
 * @property {string} [color] text colour: #rgb, #rrggbb, #rrggbbaa, or rgb()/rgba()
 * @property {string} [background] the box behind each line, same forms, or "none" (default "none")
 * @property {'none' | 'outline' | 'shadow'} [edge] a dark edge round the letters (default "outline")
 * @property {string} [edgeColor] the edge's colour (default black)
 * @property {'sans' | 'serif' | 'mono' | 'rounded'} [font] a generic family (a receiver may offer more; an unknown one is the default)
 * @property {number} [weight] 400 or 700
 * @property {number} [bottom] distance of the text block from the bottom, percent of the picture's height (default 8; 0 to 50)
 * @property {number} [opacity] 0.1 to 1
 */

const COLOR = /^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\))$/;
const FONTS = ['sans', 'serif', 'mono', 'rounded'];

/** What a receiver starts with. */
export const DEFAULT_STYLE = Object.freeze({ size: 4.6, color: '#ffffff', background: 'none', edge: 'outline', edgeColor: '#000000', font: 'sans', weight: 400, bottom: 8, opacity: 1 });

/**
 * Keeps only the valid parts of a style from the wire (a receiver must not trust it: the values end up in CSS): unknown keys are dropped, numbers are clamped,
 * a colour that is not one of the allowed forms is dropped.
 * @param {unknown} raw
 * @returns {Style}
 */
export function sanitizeStyle(raw) {
  /** @type {Style} */
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const s = /** @type {Record<string, any>} */ (raw);
  if (isNum(s.size)) out.size = Math.min(12, Math.max(2, s.size));
  if (typeof s.color === 'string' && COLOR.test(s.color)) out.color = s.color;
  if (typeof s.background === 'string' && (s.background === 'none' || COLOR.test(s.background))) out.background = s.background;
  if (s.edge === 'none' || s.edge === 'outline' || s.edge === 'shadow') out.edge = s.edge;
  if (typeof s.edgeColor === 'string' && COLOR.test(s.edgeColor)) out.edgeColor = s.edgeColor;
  if (typeof s.font === 'string' && FONTS.includes(s.font)) out.font = /** @type {Style['font']} */ (s.font);
  if (s.weight === 400 || s.weight === 700) out.weight = s.weight;
  if (isNum(s.bottom)) out.bottom = Math.min(50, Math.max(0, s.bottom));
  if (isNum(s.opacity)) out.opacity = Math.min(1, Math.max(0.1, s.opacity));
  return out;
}
