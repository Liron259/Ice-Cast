import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSubtitles, parseTime } from '../src/parse.js';

test('times', () => {
  assert.equal(parseTime('00:01:02,500'), 62500);
  assert.equal(parseTime('01:02.5'), 62500);
  assert.equal(parseTime('1:02:03.004'), 3723004);
  assert.ok(Number.isNaN(parseTime('nope')));
});

test('srt', () => {
  const srt = '﻿1\r\n00:00:01,000 --> 00:00:02,500\r\nHello &amp; <i>welcome</i>\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\n{\\an8}Top\r\nline two\r\n';
  assert.deepEqual(parseSubtitles(srt), [{ start: 1000, end: 2500, text: 'Hello & <i>welcome</i>' }, { start: 3000, end: 4000, text: 'Top\nline two' }]);
});

test('vtt, with a header, notes and ids', () => {
  const vtt = 'WEBVTT\n\nNOTE a note\n\nintro\n00:01.000 --> 00:02.000 align:middle\nשלום\n\n00:03.000 --> 00:02.000\nbackwards is dropped\n';
  assert.deepEqual(parseSubtitles(vtt), [{ start: 1000, end: 2000, text: 'שלום' }]);
});

test('garbage gives nothing', () => {
  assert.deepEqual(parseSubtitles('hello'), []);
  assert.deepEqual(parseSubtitles(''), []);
});
