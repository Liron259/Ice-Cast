// @ts-check
import { NAMESPACE } from '../src/protocol.js';

/**
 * A sender transport for react-native-google-cast (4.x). Needs a connected session and a receiver that runs Ice Cast (your own receiver app id: see receiver/README.md).
 *
 * ```js
 * import * as Cast from 'react-native-google-cast';
 * import { IceCastSender } from 'ice-cast';
 * import { castChannelTransport } from 'ice-cast/adapters/react-native-google-cast.js';
 *
 * const sender = new IceCastSender({ transport: await castChannelTransport(Cast) });
 * await sender.connect();
 * ```
 *
 * @param {any} cast  the module: `import * as Cast from 'react-native-google-cast'`
 * @param {string} [namespace]
 * @returns {Promise<import('../src/sender.js').SenderTransport & { close(): Promise<void> }>}
 */
export async function castChannelTransport(cast, namespace = NAMESPACE) {
  const session = await cast.CastContext.getSessionManager().getCurrentCastSession();
  if (!session) throw new Error('no Cast session');
  const channel = await session.addChannel(namespace);
  /** @type {((raw: unknown) => void) | null} */
  let handler = null;
  // (the library keeps one listener per channel: it is set once, and passes everything on)
  channel.onMessage((message) => handler && handler(message));
  return {
    send: (message) => channel.sendMessage(message),
    onMessage(h) {
      handler = h;
      return () => {
        handler = null;
      };
    },
    close: () => channel.remove(),
  };
}
