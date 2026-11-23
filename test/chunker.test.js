import test from 'node:test';
import assert from 'node:assert/strict';
import { Reassembler, chunkCues } from '../src/chunker.js';
import { utf8Length } from '../src/protocol.js';

const many = (n, text = 'Some words that a person says in a film.') => Array.from({ length: n }, (_, i) => [i * 3000, i * 3000 + 2500, text + ' ' + i]);

test('chunks stay under the limit and keep every cue in order', () => {
  const cues = many(4000);
  const chunks = chunkCues(cues, 20000);
  assert.ok(chunks.length > 1);
  for (const c of chunks) assert.ok(utf8Length(JSON.stringify({ icecast: 1, type: 'track.chunk', trackId: 'a', index: 0, cues: c })) < 20000);
  assert.deepEqual(chunks.flat(), cues);
});

test('wide characters are counted in bytes', () => {
  const cues = many(600, 'שלום עולם, זה טקסט בעברית עם הרבה אותיות');
  for (const c of chunkCues(cues, 8000)) assert.ok(utf8Length(JSON.stringify(c)) < 8000);
});

test('one huge cue is cut, not sent whole', () => {
  const chunks = chunkCues([[0, 1000, 'x'.repeat(50000)]], 8000);
  assert.equal(chunks.flat().length, 1);
  assert.ok(utf8Length(JSON.stringify(chunks[0])) < 8000);
  assert.ok(chunks[0][0][2].endsWith('…'));
});

test('no cues is one empty chunk', () => {
  assert.deepEqual(chunkCues([]), [[]]);
});

test('reassembly works in any order, with repeats and gaps', () => {
  const chunks = chunkCues(many(3000), 15000);
  const r = new Reassembler(chunks.length);
  assert.equal(r.complete, false);
  [...chunks.keys()].reverse().forEach((i) => { if (i !== 1) r.add(i, chunks[i]); });
  r.add(0, chunks[0]); // a repeat
  assert.deepEqual(r.missing(), [1]);
  assert.equal(r.add(99, []), false);
  r.add(1, chunks[1]);
  assert.equal(r.complete, true);
  assert.deepEqual(r.cues(), chunks.flat());
});
