import test from 'node:test';
import assert from 'node:assert/strict';
import { Track, isWireCue } from '../src/track.js';
import { parseMarkup, plainText } from '../src/markup.js';

const info = { id: 'a', kind: 'subtitles', direction: 'auto' };

test('the cue showing at a time is found, at the edges too', () => {
  const t = new Track(info, [[1000, 2000, 'one'], [3000, 4000, 'two'], [4000, 5000, 'three']]);
  assert.deepEqual(t.textsAt(0), []);
  assert.deepEqual(t.textsAt(1000), ['one']);
  assert.deepEqual(t.textsAt(1999), ['one']);
  assert.deepEqual(t.textsAt(2000), []);
  assert.deepEqual(t.textsAt(3500), ['two']);
  assert.deepEqual(t.textsAt(4000), ['three']);
  assert.deepEqual(t.textsAt(99999), []);
});

test('overlapping cues all show, a long one is not lost behind a short one', () => {
  const t = new Track(info, [[0, 10000, 'long'], [1000, 2000, 'a'], [1500, 2500, 'b']]);
  assert.deepEqual(t.textsAt(1700), ['long', 'a', 'b']);
  assert.deepEqual(t.textsAt(5000), ['long']);
});

test('the timing offset moves the cues later or earlier', () => {
  const t = new Track(info, [[1000, 2000, 'one']]);
  t.offsetMs = 500;
  assert.deepEqual(t.textsAt(1200), []);
  assert.deepEqual(t.textsAt(1500), ['one']);
  t.offsetMs = -500;
  assert.deepEqual(t.textsAt(600), ['one']);
});

test('a track of 20000 cues answers fast', () => {
  const cues = Array.from({ length: 20000 }, (_, i) => [i * 1000, i * 1000 + 900, 'x' + i]);
  const t = new Track(info, cues);
  const t0 = performance.now();
  for (let i = 0; i < 100000; i++) t.textsAt((i * 7919) % 20000000);
  assert.ok(performance.now() - t0 < 1500);
  assert.deepEqual(t.textsAt(12345 * 1000 + 10), ['x12345']);
});

test('wire cues are checked', () => {
  assert.equal(isWireCue([0, 1, 'a']), true);
  assert.equal(isWireCue([2, 1, 'a']), false);
  assert.equal(isWireCue([0, 1]), false);
  assert.equal(isWireCue([0, 1, 5]), false);
  assert.equal(isWireCue([-1, 1, 'a']), false);
  assert.equal(isWireCue([0, 1, 'a'.repeat(3000)]), false);
});

test('markup: three tags, everything else is only text', () => {
  assert.deepEqual(parseMarkup('<i>Hi</i> there\nbye'), [[{ text: 'Hi', i: true, b: false, u: false }, { text: ' there', i: false, b: false, u: false }], [{ text: 'bye', i: false, b: false, u: false }]]);
  assert.equal(plainText('<font color="red">red</font> <script>alert(1)</script> a < b'), 'red alert(1) a < b');
  assert.equal(plainText('<v Roger>Hello'), 'Hello');
});
