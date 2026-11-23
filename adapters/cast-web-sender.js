// @ts-check
import { NAMESPACE } from '../src/protocol.js';

/**
 * A sender transport for the Cast Web Sender API (Chrome: `cast.framework`, `chrome.cast`). Give it the connected session.
 *
 * ```js
 * const session = cast.framework.CastContext.getInstance().getCurrentSession();
 * const sender = new IceCastSender({ transport: webSenderTransport(session) });
 * ```
 *
 * @param {any} session  a `cast.framework.CastSession`
 * @param {string} [namespace]
 * @returns {import('../src/sender.js').SenderTransport}
 */
export function webSenderTransport(session, namespace = NAMESPACE) {
  return {
    send: (message) =>
      new Promise((resolve, reject) => {
        session.sendMessage(namespace, message).then(resolve, reject);
      }),
    onMessage(handler) {
      const listener = (/** @type {string} */ _ns, /** @type {string} */ message) => handler(message);
      session.addMessageListener(namespace, listener);
      return () => session.removeMessageListener(namespace, listener);
    },
  };
}
