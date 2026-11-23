// @ts-check

/**
 * For a receiver (or any web page) that plays with an HTML5 `<video>` element, not with the Cast Web Receiver's own player: the clock is the element's position.
 * Together with `createDomRenderer`, the engine can sit on top of any video element, which is what makes it a library and not only a Cast receiver.
 *
 * @param {HTMLVideoElement} video
 * @returns {import('../src/receiver.js').Clock}
 */
export function videoClock(video) {
  return { nowMs: () => (video.readyState > 0 ? video.currentTime * 1000 : null) };
}

/**
 * A transport over a browser `BroadcastChannel` (two tabs of one browser: for trying a receiver without a Cast device), or over anything with the same shape:
 * `{ postMessage(data), onmessage }`.
 *
 * @param {{ postMessage(data: any): void, addEventListener(type: 'message', fn: (e: { data: any }) => void): void }} channel
 * @returns {import('../src/receiver.js').ReceiverTransport}
 */
export function channelReceiverTransport(channel) {
  return {
    send: (_senderId, message) => channel.postMessage(JSON.stringify(message)),
    onMessage: (handler) => channel.addEventListener('message', (e) => handler('local', e.data)),
  };
}

/**
 * The sender's half of the same.
 * @param {{ postMessage(data: any): void, addEventListener(type: 'message', fn: (e: { data: any }) => void): void }} channel
 * @returns {import('../src/sender.js').SenderTransport}
 */
export function channelSenderTransport(channel) {
  return {
    send: (message) => channel.postMessage(JSON.stringify(message)),
    onMessage(handler) {
      const fn = (/** @type {{ data: any }} */ e) => handler(e.data);
      channel.addEventListener('message', fn);
      return () => /** @type {any} */ (channel).removeEventListener('message', fn);
    },
  };
}
