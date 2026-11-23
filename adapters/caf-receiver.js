// @ts-check
import { NAMESPACE } from '../src/protocol.js';

/**
 * The receiver's transport and clock for the Cast Web Receiver (CAF v3), the page the TV opens.
 *
 * @param {any} context  `cast.framework.CastReceiverContext.getInstance()`
 * @param {string} [namespace]
 * @returns {import('../src/receiver.js').ReceiverTransport}
 */
export function cafTransport(context, namespace = NAMESPACE) {
  return {
    send: (senderId, message) => context.sendCustomMessage(namespace, senderId, message),
    onMessage: (handler) => context.addCustomMessageListener(namespace, (/** @type {any} */ event) => handler(event.senderId, event.data)),
  };
}

/**
 * Where the video is: the Cast player's own position.
 * @param {any} playerManager  `context.getPlayerManager()`
 * @returns {import('../src/receiver.js').Clock}
 */
export function cafClock(playerManager) {
  return {
    nowMs() {
      const state = playerManager.getPlayerState && playerManager.getPlayerState();
      if (state === 'IDLE') return null; // (cast.framework.messages.PlayerState.IDLE)
      const sec = playerManager.getCurrentTimeSec();
      return typeof sec === 'number' && Number.isFinite(sec) ? sec * 1000 : null;
    },
  };
}
