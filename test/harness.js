// A sender and a receiver joined by a pretend channel in memory: messages can be lost, delayed or reordered, so the protocol's recovery is tested without a Cast device.
import { IceCastReceiver } from '../src/receiver.js';
import { IceCastSender } from '../src/sender.js';

export function pair({ drop = () => false, receiverOptions = {}, senderOptions = {} } = {}) {
  let toReceiver = null;
  let toSender = null;
  const log = { toReceiver: [], toSender: [] };
  const clock = { t: 0, nowMs() { return this.t; } };
  const shown = { texts: [], style: null, cleared: 0, track: null };
  const renderer = {
    show: (texts, track) => { shown.texts = texts; shown.track = track; },
    clear: () => { shown.texts = []; shown.cleared++; },
    setStyle: (s) => { shown.style = s; },
  };
  const receiver = new IceCastReceiver({
    transport: {
      send: (_id, m) => { log.toSender.push(m); queueMicrotask(() => toSender && toSender(JSON.stringify(m))); },
      onMessage: (h) => { toReceiver = h; },
    },
    clock, renderer, schedule: () => null, ...receiverOptions,
  });
  receiver.start();
  const sender = new IceCastSender({
    transport: {
      send: (m) => { log.toReceiver.push(m); if (drop(m)) return; queueMicrotask(() => toReceiver && toReceiver('sender-1', JSON.stringify(m))); },
      onMessage: (h) => { toSender = h; return () => { toSender = null; }; },
    },
    timeoutMs: 200, retries: 3, ...senderOptions,
  });
  return { sender, receiver, clock, shown, log };
}
