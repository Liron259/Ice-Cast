import test from 'node:test';
import assert from 'node:assert/strict';
import { ERR, VERSION, makeMessage, readMessage, utf8Length } from '../src/protocol.js';

test('a message round trip', () => {
  const m = makeMessage('hello', { a: 1 }, 'x1');
  assert.deepEqual(m, { icecast: VERSION, type: 'hello', a: 1, id: 'x1' });
  const r = readMessage(JSON.stringify(m));
  assert.equal(r.ok, true);
  assert.equal(r.msg.type, 'hello');
});

test('bad input is told apart', () => {
  assert.equal(readMessage('{nope').code, ERR.BAD_MESSAGE);
  assert.equal(readMessage([1]).code, ERR.BAD_MESSAGE);
  assert.equal(readMessage({ type: 'x' }).code, ERR.BAD_MESSAGE);
  assert.equal(readMessage({ icecast: 99, type: 'x', id: 'q' }).code, ERR.UNSUPPORTED_VERSION);
  assert.equal(readMessage({ icecast: 99, type: 'x', id: 'q' }).id, 'q');
  assert.equal(readMessage({ icecast: 1 }).code, ERR.BAD_MESSAGE);
});

test('utf8 length counts bytes', () => {
  assert.equal(utf8Length('abc'), 3);
  assert.equal(utf8Length('שלום'), 8);
  assert.equal(utf8Length('日本'), 6);
  assert.equal(utf8Length('😀'), 4);
  assert.equal(utf8Length('😀'), new TextEncoder().encode('😀').length);
});
