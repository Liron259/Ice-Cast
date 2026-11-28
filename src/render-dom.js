// @ts-check
import { parseMarkup } from './markup.js';
import { lineDirection, stripBidiControls } from './bidi.js';

const FAMILIES = {
  sans: 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Menlo, Consolas, "Courier New", monospace',
  rounded: '"Nunito", "Varela Round", system-ui, sans-serif',
};

/**
 * Draws subtitles into an element of the page (a receiver's overlay over its video). Text is only ever set as text nodes. Right-to-left text is handled by the browser's own
 * bidirectional algorithm, line by line (each line gets its direction from its letters, see bidi.js), so Hebrew and Arabic lines read and punctuate correctly even inside a left-to-right page.
 *
 * @param {HTMLElement} root  an element laid over the picture (position absolute, filling it)
 * @returns {import('./receiver.js').Renderer}
 */
export function createDomRenderer(root) {
  const doc = root.ownerDocument;
  const box = doc.createElement('div');
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'off');
  Object.assign(box.style, { position: 'absolute', left: '0', right: '0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.15em', padding: '0 5%', boxSizing: 'border-box', pointerEvents: 'none', textAlign: 'center' });
  root.appendChild(box);
  /** @type {Required<import('./style.js').Style>} */
  let style = /** @type {any} */ ({});

  const apply = () => {
    const rootH = root.clientHeight || 1080;
    const fontPx = (style.size / 100) * rootH;
    Object.assign(box.style, { bottom: `${style.bottom}%`, fontSize: `${fontPx}px`, fontFamily: FAMILIES[style.font] ?? FAMILIES.sans, fontWeight: String(style.weight), color: style.color, opacity: String(style.opacity), lineHeight: '1.25' });
    box.style.textShadow = style.edge === 'outline' ? `0 0 0.12em ${style.edgeColor}, 0 0 0.12em ${style.edgeColor}, 0 0 0.2em ${style.edgeColor}` : style.edge === 'shadow' ? `0.06em 0.06em 0.12em ${style.edgeColor}` : 'none';
  };

  return {
    setStyle(next) {
      style = /** @type {any} */ (next);
      apply();
      for (const line of /** @type {HTMLElement[]} */ ([...box.children])) line.style.background = style.background === 'none' ? 'transparent' : style.background;
    },
    show(texts, track) {
      apply(); // (the picture's height may have changed)
      box.replaceChildren();
      for (const text of texts) {
        for (const runs of parseMarkup(text)) {
          const line = doc.createElement('div');
          // (the direction of the line by its letters, see bidi.js: the browser's own "auto" takes the first letter, and a line that starts with a word in quotation marks went the wrong way)
          line.dir = track.direction === 'auto' ? lineDirection(runs.map((r) => r.text).join('')) : track.direction;
          if (track.language) line.lang = track.language;
          Object.assign(line.style, { padding: '0.05em 0.35em', borderRadius: '0.2em', background: style.background === 'none' ? 'transparent' : style.background, maxWidth: '100%' });
          for (const r of runs) {
            const span = doc.createElement('span');
            span.textContent = stripBidiControls(r.text);
            if (r.i) span.style.fontStyle = 'italic';
            if (r.b) span.style.fontWeight = '700';
            if (r.u) span.style.textDecoration = 'underline';
            line.appendChild(span);
          }
          box.appendChild(line);
        }
      }
    },
    clear() {
      box.replaceChildren();
    },
  };
}
