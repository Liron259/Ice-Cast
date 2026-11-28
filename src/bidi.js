// @ts-check
/**
 * The direction of one line of subtitles, decided by the letters in it and nothing else.
 *
 * A browser's own "auto" direction takes the first strong letter, so a Hebrew line that starts with an English word in quotation marks ("Hello" said Danny) comes out left to right, with its
 * punctuation on the wrong side. Here only letters count (marks of every kind, digits, spaces and symbols are neutral and never decide anything): the line is right to left when the
 * right-to-left letters (Hebrew, Arabic, Syriac, Thaana, N'Ko, Samaritan, Mandaic and the like) are as many as the others or more, left to right when the others are more, and
 * left to right when it has no letters at all.
 */
const RTL_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}\p{Script=Adlam}]/u;
const LETTER = /\p{L}/u;

/**
 * A subtitle file sometimes carries direction controls of its own (left-to-right and right-to-left marks, embeddings, overrides and isolates, the Arabic letter mark), often just before a
 * quotation mark. They would fight the direction decided here (an embedding or an override at the start of a line sets the whole line the other way), so they are taken out.
 * @param {string} text
 */
export function stripBidiControls(text) {
  return text.replace(/[؜‎‏‪-‮⁦-⁩]/g, '');
}

/**
 * @param {string} line
 * @returns {'rtl' | 'ltr'}
 */
export function lineDirection(line) {
  let rtl = 0;
  let other = 0;
  for (const ch of line) {
    if (!LETTER.test(ch)) continue;
    if (RTL_LETTER.test(ch)) rtl++;
    else other++;
  }
  return rtl > 0 && rtl >= other ? 'rtl' : 'ltr';
}
