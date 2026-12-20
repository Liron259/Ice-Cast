# The Ice Cast receiver

`index.html` here is a **Cast Web Receiver** (CAF v3) with the Ice Cast engine. When a sender starts your receiver application, the TV opens this page; the page plays the video the sender loads, and Ice Cast draws the subtitles the sender sends.

Nothing in this folder needs building. The page imports `../src/` and `../adapters/` as plain modules, so **host the whole `ice-cast/` folder** (not only this file).

## 1. Host it

Any static HTTPS host works. For example, with GitHub Pages: publish this repository's `ice-cast/` folder (a `docs`-style Pages source, or a separate small repository with the folder's contents), and the receiver's address is

```
https://<you>.github.io/<repository>/receiver/index.html
```

The page must be served over **HTTPS** (a Cast receiver does not load plain http).

## 2. Register it (once)

1. Open the Google Cast SDK Developer Console (`cast.google.com/publish`) and sign in. Registering a developer costs a one-time fee (about 5 US dollars).
2. **Add new application**, type **Custom Receiver**, give it a name and the address above.
3. Copy the **Application ID** (eight letters and digits, like `ABCD1234`).
4. While the application is **unpublished** it only works on devices you register in the console (**Add new device**, with the device's serial number from the Google Home app, then wait about 15 minutes and restart the device). Publish it (**Publish** in the console) when it should work on any device.

## 3. Use it in the sender app

The application id replaces the default receiver's (`CC1AD845`) in the sender. With `react-native-google-cast`, put it in the config plugin (it needs a new native build):

```json
["react-native-google-cast", { "receiverAppId": "ABCD1234" }]
```

Then talk to it with `IceCastSender` (see the top-level README). A sender that cannot reach an Ice Cast receiver (`connect()` rejects) should fall back to the platform's own subtitles.

## 4. Test it without a TV

There is no Cast device in the loop for the library's own tests (`npm test` in the folder above). To see the page draw subtitles in a browser, open `index.html` from a local server: the Cast framework script will load but find no sender; you can then drive the engine from the console by importing `../adapters/html5.js` with a `BroadcastChannel` in two tabs. It has been run on a real Chromecast with Google TV.

## What the page does

`index.html` is the receiver of the Ice Screen app, and a complete example. It plays into its own `<video class="castMediaElement">` (the Cast framework plays into it and draws no screen over it), so the whole screen is the page's own:

- **Subtitles.** `context.start({ customNamespaces: { 'urn:x-cast:ice-cast.v1': JSON } })` opens the Ice Cast channel. `cafClock(playerManager)` gives the player's position, `createDomRenderer(#icecast)` draws into a layer over the picture (text is set only as text nodes; right-to-left lines use the browser's own bidirectional layout).
- **Launch screen.** The logo melts (`melt.json`, drawn by lottie-web from cdnjs; `first.png` is its still first frame, so the animation starts exactly where the picture was) until the video has loaded, and the poster the sender sent is blurred behind it. It comes back when nothing is playing.
- **A bar of its own.** The name (series, movie or channel) at the top; above a thin progress bar with the times, the episode or the programme. They come up for a few seconds on pause, play, seek and any key, and stay while paused. The title and the line are the sender's `metadata.title` and `metadata.subtitle`; the same text is the receiver's status text (`setApplicationState`), which other devices on the network show.
- **The framework's own controls are hidden.** The Cast framework puts a panel (the element `<touch-controls>`) over the page on pause; the page hides any element it adds whose name starts with `cast-` or ends with `-controls`.
- **The remote.** The keys are taken before the framework sees them: OK and the media keys play and pause; left and right (and rewind and fast-forward) seek by a tap of 15 seconds, a minute when held, five minutes when held longer, with the bar showing where it will land; Back stops the cast.
- **Ending the cast.** Back, or the last phone leaving, stops the media first (so the phones on the network are told it has ended) and then closes the receiver, which frees the Chromecast.
- `artwork.png` is the picture a sender can give the cast when it has no poster of its own (the logo on its gradient).

Not covered by Google's documentation, found by trying it on a Chromecast with Google TV: the pause panel is an element of the page (so it can be hidden), and a receiver that sets `uiConfig.touchScreenOptimizedApp` stops getting the Back key.

## Live channels

A live channel that stops (a provider closes the connection every few minutes) is loaded again by the receiver at once, up to six stops in a minute, so the logo screen does not come back. A live channel that freezes with no event (the player stays in buffering or its clock stops while the provider's playlist goes on) is loaded again after 20 seconds, up to five times in a row. The sender puts `customData: { live, catchup }` in the media: the receiver then lists only volume and mute as supported commands (plus pause when `catchup` is true), so the phone's notification and the TV's remote show no pause, rewind or skip for a channel with no archive.
