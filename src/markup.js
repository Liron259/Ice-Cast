// @ts-check
/**
 * Cue text is plain text with `\n` for a line break and three optional tags: <i>, <b>, <u>. Nothing else is markup: any other `<...>` is dropped, and nothing is ever
 * interpreted as HTML, so a subtitle file cannot put anything on the screen but text. A receiver draws the pieces with its own means (DOM text nodes, a canvas, ...).
 *
 * @typedef {{ text: string, i: boolean, b: boolean, u: boolean }} Run
 * @typedef {Run[]} Line
 */

/**
 * @param {string} text one cue's text
 * @returns {Line[]} its lines, each a list of runs with their style
 */
export function parseMarkup(text) {
  /** @type {Line[]} */
  const lines = [[]];
  let i = false;
  let b = false;
  let u = false;
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*>|\n|([^<\n]+|<)/g;
  const source = text.replace(/\r\n?/g, '\n');
  let m;
  while ((m = re.exec(source))) {
    if (m[3] !== undefined) {
      lines[lines.length - 1].push({ text: m[3], i, b, u });
    } else if (m[0] === '\n') {
      lines.push([]);
    } else {
      const on = m[1] !== '/';
      const tag = m[2].toLowerCase();
      if (tag === 'i') i = on;
      else if (tag === 'b') b = on;
      else if (tag === 'u') u = on;
      // any other tag (<font>, <c.yellow>, <v Name>, <ruby>...) is dropped, its text stays
    }
  }
  return lines.filter((l) => l.length);
}

/** The text of a cue without any markup (for a receiver that cannot style, and for tests). */
export const plainText = (text) => parseMarkup(text).map((l) => l.map((r) => r.text).join('')).join('\n');
