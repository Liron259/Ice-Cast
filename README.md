# Ice Cast

**Timed text for Google Cast, for any player.** An open protocol ([SPEC.md](SPEC.md)) and a small, dependency-free JavaScript library to send subtitles from an app to a Cast receiver and draw them there, with the viewer's own look and timing.

The standard Cast receiver only reads subtitles from a web address. Ice Cast lets the **sender** (a phone app) hand over the cues on Cast's own message channel, in any size, any language (right-to-left included), and the **receiver** draws them over the video at the time its player reports. No server on the phone, no hosted files, and no reloading the video to change the subtitles' look or timing.

```
 phone / tablet / web page                      TV (Cast receiver, or any page with a video)
 ┌──────────────────────────┐   Cast message    ┌─────────────────────────────────────────┐
 │ parseSubtitles(file)     │   channel         │ IceCastReceiver                         │
 │ IceCastSender            │ ────────────────▶ │   TrackStore · timing · style           │
 │   addTrack / select      │  urn:x-cast:      │   Clock  (the player's position)        │
 │   setStyle / setOffset   │  ice-cast.v1      │   Renderer (DOM overlay, or your own)   │
 └──────────────────────────┘ ◀──────────────── └─────────────────────────────────────────┘
        SenderTransport            answers             ReceiverTransport
```

## Why it is built this way

- **Three small interfaces, no player inside.** A receiver is `transport` + `clock` + `renderer`. Cast Web Receiver, a plain `<video>`, another player library: each is a few lines of adapter (`adapters/`). The same engine runs in all of them, and in tests.
- **A real protocol, not an app's private messages.** Versioned envelope, a feature list negotiated at `hello`, explicit limits, error codes, extension names (`x-`), and a conformance test suite. See [SPEC.md](SPEC.md).
- **Big tracks, lossy channel.** A film's subtitles are split in chunks under the 64 KiB message limit; the receiver says which chunks it lacks and the sender resends only those.
- **Stateless drawing.** The receiver looks up "what covers this media time?" (a binary search) every tick. Seeks, pauses and speed changes need no messages.
- **Safe by construction.** Cue text is only ever text nodes (three tags, `<i>` `<b>` `<u>`, are understood, nothing else); every style field is validated; counts and lengths are limited.
- **No dependencies, no build.** Plain ES modules with types next to them. Host the `ice-cast/` folder as it is.

## Use it

### Sender (an app)

```js
import { IceCastSender, parseSubtitles } from 'ice-cast';
import { castChannelTransport } from 'ice-cast/adapters/react-native-google-cast.js';
import * as Cast from 'react-native-google-cast';

const sender = new IceCastSender({ transport: await castChannelTransport(Cast), client: { name: 'My App' } });
const ready = await sender.connect();                    // rejects when the TV runs no Ice Cast receiver

await sender.reset();                                     // a new title: forget the last one's tracks
await sender.addTrack({ id: 'he', language: 'he', label: 'עברית', direction: 'rtl' }, parseSubtitles(srtText));
await sender.select('he');
await sender.setStyle({ size: 5.5, color: '#ffe14d', background: 'rgba(0,0,0,.5)' });
await sender.setOffset(1200);                             // the subtitles come 1.2 s later
```

Adapters for a Cast web sender (`cast-web-sender.js`) and for tests or two browser tabs (`html5.js`) are the same shape. A transport is `{ send(message), onMessage(handler) }`: write one for your Cast library in ten lines.

### Receiver (the page on the TV)

`receiver/index.html` is a complete Cast Web Receiver with Ice Cast. To use it, see [receiver/README.md](receiver/README.md) (register it, host it, put its application id in your sender app).

To add Ice Cast to a receiver you already have, or to a page with a video:

```js
import { IceCastReceiver, createDomRenderer } from 'ice-cast';
import { videoClock } from 'ice-cast/adapters/html5.js';

new IceCastReceiver({
  transport,                                    // { send(senderId, message), onMessage(handler) }
  clock: videoClock(document.querySelector('video')),
  renderer: createDomRenderer(document.getElementById('subtitle-layer')),
}).start();
```

A different way of drawing (a canvas, a native view) is a `renderer`: `show(texts, track)`, `clear()`, `setStyle(style)`.

## What is here

```
SPEC.md              the protocol (draft 0.1)
src/                 protocol, chunker, tracks, markup, style, parse (SRT/VTT), sender, receiver, DOM renderer, types
adapters/            react-native-google-cast, Cast web sender, Cast Web Receiver (CAF), HTML5 video, BroadcastChannel
receiver/            index.html: the Cast Web Receiver with Ice Cast, and how to register and host it
test/                the reference test suite (node:test): protocol, chunking, tracks, parsing, whole sessions with lost messages
```

```
cd ice-cast
npm test          # node --test, Node 20 or newer; nothing to install
```

## Status

Draft 0.1. The library and the protocol are tested without a Cast device (a sender and a receiver joined by a pretend channel that drops messages). **Not yet tried against a real Chromecast / Google TV**: the Cast adapters and `receiver/index.html` are written from the Cast SDK documentation and need a first run on a device (you need an application id of your own: see receiver/README.md). The DOM renderer is untested in a real browser.

## License

MIT. See [LICENSE](LICENSE). The protocol text (SPEC.md) may be copied and implemented by anyone.
