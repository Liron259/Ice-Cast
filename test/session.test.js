import test from 'node:test';
import assert from 'node:assert/strict';
import { pair } from './harness.js';
import { ERR, TYPES, makeMessage } from '../src/protocol.js';
import { IceCastError } from '../src/sender.js';

const film = (n) => Array.from({ length: n }, (_, i) => ({ start: i * 3000, end: i * 3000 + 2500, text: `Line ${i} with some words` }));

test('hello: the receiver says what it can do', async () => {
  const { sender } = pair();
  const r = await sender.connect();
  assert.equal(r.version, 1);
  assert.ok(r.features.includes('text.cues'));
  assert.ok(r.limits.maxMessageBytes > 0);
});

test('a track is sent, chosen and shown at the right time', async () => {
  const { sender, receiver, clock, shown } = pair();
  await sender.connect();
  const sent = await sender.addTrack({ id: 'en', language: 'en', label: 'English' }, film(100));
  assert.equal(sent.cues, 100);
  await sender.select('en');
  clock.t = 3100;
  receiver.tick();
  assert.deepEqual(shown.texts, ['Line 1 with some words']);
  clock.t = 2700; // a gap between cues
  receiver.tick();
  assert.deepEqual(shown.texts, []);
  await sender.select(null);
  clock.t = 3100;
  receiver.tick();
  assert.deepEqual(shown.texts, []);
});

test('a big film is split in several messages', async () => {
  const { sender, log } = pair();
  await sender.connect();
  const sent = await sender.addTrack({ id: 'en' }, film(4000));
  assert.ok(sent.chunks > 2);
  assert.equal(log.toReceiver.filter((m) => m.type === TYPES.TRACK_CHUNK).length, sent.chunks);
  for (const m of log.toReceiver) assert.ok(new TextEncoder().encode(JSON.stringify(m)).length < 60000);
});

test('lost chunks are asked for again and the track still arrives whole', async () => {
  let n = 0;
  const { sender, receiver, clock, shown } = pair({ drop: (m) => m.type === TYPES.TRACK_CHUNK && (n++ === 1 || n === 4) });
  await sender.connect();
  const sent = await sender.addTrack({ id: 'en' }, film(4000));
  assert.ok(sent.chunks >= 4);
  assert.equal((await sender.getState()).tracks[0].cues, 4000);
  await sender.select('en');
  clock.t = 3000 * 3999 + 10;
  receiver.tick();
  assert.deepEqual(shown.texts, ['Line 3999 with some words']);
});

test('timing: the offset shifts the subtitles, and is kept when the track is sent again', async () => {
  const { sender, receiver, clock, shown } = pair();
  await sender.connect();
  await sender.addTrack({ id: 'en' }, film(10));
  await sender.select('en');
  await sender.setOffset(1000);
  clock.t = 3500;
  receiver.tick();
  assert.deepEqual(shown.texts, []); // cue 1 now starts at 4000
  clock.t = 4100;
  receiver.tick();
  assert.deepEqual(shown.texts, ['Line 1 with some words']);
  await sender.addTrack({ id: 'en' }, film(10)); // sent again (a fresh download)
  assert.equal((await sender.getState()).tracks[0].offsetMs, 1000);
});

test('style: only valid fields are taken, null goes back to the defaults', async () => {
  const { sender, shown } = pair();
  await sender.connect();
  await sender.setStyle({ size: 99, color: 'red; background: url(x)', edge: 'shadow', bottom: 20, evil: 1 });
  assert.equal(shown.style.size, 12);
  assert.equal(shown.style.color, '#ffffff'); // the bad colour is dropped
  assert.equal(shown.style.edge, 'shadow');
  assert.equal(shown.style.bottom, 20);
  assert.equal(shown.style.evil, undefined);
  await sender.setStyle(null);
  assert.equal(shown.style.size, 4.6);
});

test('errors: an unknown track, a bad offset, limits', async () => {
  const { sender } = pair();
  await sender.connect();
  await assert.rejects(() => sender.select('nope'), (e) => e instanceof IceCastError && e.code === ERR.UNKNOWN_TRACK);
  await sender.addTrack({ id: 'en' }, film(3));
  await assert.rejects(() => sender.setOffset(1e9), (e) => e.code === ERR.BAD_MESSAGE);
  await assert.rejects(() => sender.addTrack({ id: 'big' }, film(30000)), (e) => e.code === ERR.LIMIT);
});

test('too many tracks are refused; replacing one is not "another"', async () => {
  const { sender } = pair({ receiverOptions: { limits: { maxTracks: 2 } } });
  await sender.connect();
  await sender.addTrack({ id: 'a' }, film(2));
  await sender.addTrack({ id: 'b' }, film(2));
  await assert.rejects(() => sender.addTrack({ id: 'c' }, film(2)), (e) => e.code === ERR.LIMIT);
  await sender.addTrack({ id: 'a' }, film(3));
  assert.equal((await sender.getState()).tracks.length, 2);
});

test('removing the chosen track clears the screen; reset forgets everything', async () => {
  const { sender, receiver, clock, shown } = pair();
  await sender.connect();
  await sender.addTrack({ id: 'en' }, film(5));
  await sender.select('en');
  clock.t = 100;
  receiver.tick();
  assert.equal(shown.texts.length, 1);
  await sender.removeTrack('en');
  assert.deepEqual(shown.texts, []);
  await sender.addTrack({ id: 'x' }, film(5));
  await sender.reset();
  assert.deepEqual((await sender.getState()).tracks, []);
});

test('a receiver that does not answer: connect times out', async () => {
  const { sender } = pair({ drop: () => true, senderOptions: { timeoutMs: 20, retries: 1 } });
  await assert.rejects(() => sender.connect(), (e) => e.code === 'timeout');
});

test('an unknown message type is answered with an error only when asked; garbage never throws', async () => {
  const { receiver, log, sender } = pair();
  await sender.connect();
  const before = log.toSender.length;
  receiver.handle('s', makeMessage('future.thing', {}));
  receiver.handle('s', 'not json');
  receiver.handle('s', makeMessage('future.thing', {}, 'q1'));
  receiver.handle('s', { icecast: 7, type: 'x', id: 'q2' });
  await new Promise((r) => setTimeout(r, 5));
  const answers = log.toSender.slice(before);
  assert.equal(answers.length, 2);
  assert.equal(answers[0].code, ERR.UNSUPPORTED_TYPE);
  assert.equal(answers[1].code, ERR.UNSUPPORTED_VERSION);
});

test('right-to-left text and the direction reach the renderer', async () => {
  const { sender, receiver, clock, shown } = pair();
  await sender.connect();
  await sender.addTrack({ id: 'he', language: 'he', direction: 'rtl' }, [{ start: 0, end: 1000, text: 'שלום, עולם.' }]);
  await sender.select('he');
  clock.t = 10;
  receiver.tick();
  assert.deepEqual(shown.texts, ['שלום, עולם.']);
  assert.equal(shown.track.direction, 'rtl');
  assert.equal(shown.track.language, 'he');
});
