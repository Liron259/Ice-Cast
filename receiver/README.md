# The Ice Cast receiver

`index.html` here is a **Cast Web Receiver** (CAF v3) with the Ice Cast engine. When a sender starts your receiver application, the TV opens this page; the standard player plays the video the sender loads, and Ice Cast draws the subtitles the sender sends.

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

There is no Cast device in the loop for the library's own tests (`npm test` in the folder above). To see the page draw subtitles in a browser, open `index.html` from a local server: the Cast framework script will load but find no sender; you can then drive the engine from the console by importing `../adapters/html5.js` with a `BroadcastChannel` in two tabs. A first run on a real Chromecast is still needed and is the next step of the project.

## What the page does

- `context.start({ customNamespaces: { 'urn:x-cast:ice-cast.v1': JSON } })`: the Ice Cast channel.
- `cafClock(playerManager)`: the player's position, in milliseconds, asked ten times a second.
- `createDomRenderer(#icecast)`: draws into a layer laid over the player. Text is set only as text nodes; right-to-left lines use the browser's own bidirectional layout.
