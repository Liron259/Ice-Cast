import test from 'node:test';
import assert from 'node:assert/strict';
import { lineDirection, stripBidiControls } from '../src/index.js';

const MARKS = ['"', "'", '“', '”', '„', '‘', '’', '«', '»', '‹', '›', '״', '׳', '(', ')', '[', ']', '{', '}', '-', '–', '—', '...', '…', '¿', '¡', '♪', '*', '#', '<<', '>>', '‏', '‎'];

test('a Hebrew line is right to left, whatever mark it starts with', () => {
  for (const m of MARKS) assert.equal(lineDirection(`${m}שלום עולם, מה נשמע${m}`), 'rtl', `starts with ${JSON.stringify(m)}`);
});

test('an Arabic line is right to left, whatever mark it starts with', () => {
  for (const m of MARKS) assert.equal(lineDirection(`${m}مرحبا بالعالم${m}`), 'rtl', `starts with ${JSON.stringify(m)}`);
});

test('a Hebrew line that starts with a quoted English word is right to left', () => {
  assert.equal(lineDirection('"Hello" אמר דני בקול רם.'), 'rtl');
  assert.equal(lineDirection('«Hello» אמר דני.'), 'rtl');
  assert.equal(lineDirection('(OK) אמר דני.'), 'rtl');
  assert.equal(lineDirection('- Hello, אמר דני בקול רם.'), 'rtl');
});

test('an English line is left to right, even with a Hebrew word in it and marks all round it', () => {
  assert.equal(lineDirection('"I said שלום to him, and he left."'), 'ltr');
  assert.equal(lineDirection('...Where are you going?'), 'ltr');
});

test('numbers, marks and spaces never decide: no letters is left to right', () => {
  assert.equal(lineDirection('"..." - 12:30 ♪'), 'ltr');
  assert.equal(lineDirection(''), 'ltr');
});

test('a line with as many Hebrew as English letters is right to left', () => {
  assert.equal(lineDirection('"abc" אבג'), 'rtl');
});

test('direction controls from the file are taken out', () => {
  assert.equal(stripBidiControls('‪"שלום"‬ ‏אמר‎'), '"שלום" אמר');
  assert.equal(lineDirection('‪"שלום עולם"‬'), 'rtl');
});
