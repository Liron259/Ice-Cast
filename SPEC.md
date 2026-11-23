# Ice Cast protocol, version 1 (draft)

Timed text (subtitles and captions) for Google Cast receivers, as an open protocol that any player can implement on either side.

Status: **draft 0.1**. The words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used as in RFC 2119.

## 1. Why

The standard Cast receiver reads subtitles from a web address the sender gives it. That works for a published file, and it does not work for what most apps really have: a subtitle file the app downloaded with its own login, converted or timed on the phone, in a language the receiver's player cannot lay out (right-to-left), with a look and a timing the viewer set a minute ago. Ice Cast is the missing piece: the **sender hands the cues to the receiver over Cast's own message channel**, and the **receiver draws them over its video**, at the media time its player reports.

Goals:

- **Player independent.** The protocol says nothing about how the video is played. The receiver needs only a clock (the media time in milliseconds) and a place to draw. It runs on the Cast Web Receiver, on another kind of receiver, or on any page with a video element.
- **No hosting by the sender.** No web server on the phone, no file address, no CORS.
- **Any size.** A feature film's subtitles are far bigger than one Cast message; the protocol splits, resends what was lost and puts the track together.
- **Live control.** Choosing a track, the look and the timing change at once, without reloading the video.
- **Safe.** Cue text can never become anything but text on the screen.
- **Small and stable.** Few messages, explicit versions and a feature list, so that new things can be added without breaking old peers.

Not goals: moving video or audio, DRM, ads, or a general remote control (the Cast media channel does those). Subtitle formats are not defined here (a sender converts SRT, WebVTT or anything else into cues).

## 2. Roles

- **Sender**: the app that has the subtitles (a phone, a tablet, a web page).
- **Receiver**: the program on the TV that draws them.
- A receiver MAY have several senders; it keeps one set of tracks (the last writer wins), and answers each sender its own requests.

## 3. Transport

Ice Cast runs over **one Cast custom-message namespace**: `urn:x-cast:ice-cast.v1`. A Cast namespace is any `urn:x-cast:` name and there is no registry; this is the one this protocol uses. The namespace's major number follows the protocol's major version.

- Messages are **JSON** objects (a receiver declares the namespace as `JSON`, or accepts strings and parses them; a sender SHOULD send the JSON text).
- A message MUST NOT be larger than **64 KiB**, the Cast limit; senders SHOULD stay under **60,000 bytes** (UTF-8) for the whole message, and chunks of cues under about **44,000 bytes**, since the transport adds to what it carries.
- Delivery is **ordered and usually reliable but not acknowledged**: a message can be lost when a session starts or a network drops. The protocol therefore asks for answers where it matters (section 5) and lets the sender resend.

Other transports MAY carry the same messages (a WebSocket, a `BroadcastChannel` for tests); the rest of this document does not depend on Cast.

## 4. Envelope

Every message is an object with:

| field | type | meaning |
|---|---|---|
| `icecast` | integer | the protocol's major version. This document: `1`. |
| `type` | string | the message type (section 6). |
| `id` | string, optional | makes the message a **request**: the peer answers with a message whose `re` is this id. A message without an id is one-way. |
| `re` | string, optional | in an answer: the id of the request. |

A receiver that gets a version it does not support answers `error` / `unsupported_version` (when the message has an `id`) and does nothing else. A peer MUST ignore fields it does not know, and MUST NOT fail because of them.

A receiver that gets a **type it does not know** answers `error` / `unsupported_type` when the message has an `id`, and otherwise ignores it. This is how new message types are added without breaking older receivers (section 11).

## 5. Session

1. The sender sends `hello`; the receiver answers `ready`, which says what the receiver supports: `features`, `limits`, and its current `state` (which tracks it already has, so that a sender that comes back after a drop does not send them again).
2. If no answer comes, the sender SHOULD repeat `hello` a few times (the first message of a session can be lost), and then conclude that the receiver does not run Ice Cast and use the platform's own subtitles instead.
3. A sender MUST NOT use a feature the receiver did not list.

`hello` and `ready` MAY be repeated at any time (after a reconnect, for example); they have no side effects.

## 6. Messages

### 6.1 `hello` (sender to receiver, request)

```json
{ "icecast": 1, "type": "hello", "id": "m1", "features": ["text.cues", "style", "timing", "state"], "client": { "name": "Ice Screen", "version": "1.0.3" } }
```

### 6.2 `ready` (receiver to sender, answer)

```json
{ "icecast": 1, "type": "ready", "re": "m1", "version": 1,
  "features": ["text.cues", "style", "timing", "state"],
  "receiver": { "name": "ice-cast-web-receiver", "version": "0.1.0" },
  "limits": { "maxMessageBytes": 60000, "targetChunkBytes": 44000, "maxTracks": 8, "maxCuesPerTrack": 20000 },
  "state": { "selected": "en", "tracks": [ { "id": "en", "kind": "subtitles", "direction": "auto", "cues": 1423, "offsetMs": 0 } ], "style": { "size": 4.6 } } }
```

`features` names (v1): `text.cues`, `style`, `timing`, `state`. Names starting with `x-` are for extensions. A sender SHOULD adapt its chunk size to `limits.targetChunkBytes`.

### 6.3 Sending a track: `track.begin`, `track.chunk`, `track.end`

A track is sent in three steps (section 7 explains why):

```json
{ "icecast": 1, "type": "track.begin", "id": "m2",
  "track": { "id": "en", "language": "en", "label": "English", "kind": "subtitles", "direction": "auto" },
  "chunks": 3, "cues": 1423 }
```

answered by `ok`, then, without answers, the chunks:

```json
{ "icecast": 1, "type": "track.chunk", "trackId": "en", "index": 0, "cues": [[1000, 2500, "Hello, <i>world</i>."], [3000, 4200, "Second line\nand a third"]] }
```

then

```json
{ "icecast": 1, "type": "track.end", "id": "m3", "trackId": "en" }
```

answered by `track.ack`: `{ "status": "complete", "cues": 1423 }`, or `{ "status": "incomplete", "missing": [1] }` — in which case the sender resends the chunks listed and sends `track.end` again.

- `track.id`: a string chosen by the sender, unique among its tracks. Sending a track with an id the receiver already has **replaces** it, and **keeps its timing offset**.
- `track.kind`: `subtitles` (dialogue) or `captions` (dialogue and sounds). `direction`: `auto` (default; each line follows its own text), `ltr` or `rtl`. `language`: a BCP 47 tag. `label`: free text for a menu.
- A **cue** is an array `[startMs, endMs, text]`: integers or numbers of milliseconds of **media time**, `0 <= start <= end`, and text of at most 2,000 characters. (An array, not an object: a film's subtitles then fit in few messages.) The cues in a chunk need not be sorted; the receiver sorts the whole track.
- `chunks` is the number of `track.chunk` messages (1 to 2,000); `cues` the total number of cues (at most the receiver's `maxCuesPerTrack`). A track with no cues is one empty chunk.
- The receiver shows nothing from a track until it has `track.end`'d complete: a half-sent track never appears.

### 6.4 `track.select` and `track.remove`

```json
{ "icecast": 1, "type": "track.select", "id": "m4", "trackId": "en" }
{ "icecast": 1, "type": "track.select", "id": "m5", "trackId": null }
{ "icecast": 1, "type": "track.remove", "id": "m6", "trackId": "en" }
```

`trackId: null` turns subtitles off. At most one track is shown. Removing the chosen track turns them off. Both answer `ok` (or `error` / `unknown_track`).

### 6.5 `style.set` (feature `style`)

```json
{ "icecast": 1, "type": "style.set", "id": "m7", "style": { "size": 5.5, "color": "#ffe14d", "background": "rgba(0,0,0,0.5)", "edge": "outline", "bottom": 10 } }
```

The fields given are changed and the others stay; `"style": null` goes back to the receiver's defaults. All fields are optional (section 9.2). The receiver MUST drop a field whose value is not valid and keep the rest. Answers `ok`.

### 6.6 `timing.set` (feature `timing`)

```json
{ "icecast": 1, "type": "timing.set", "id": "m8", "offsetMs": 1500 }
{ "icecast": 1, "type": "timing.set", "id": "m9", "trackId": "he", "offsetMs": -800 }
```

Shifts a track: **positive offsets show the cues later**. Without `trackId` it applies to the chosen track. The range is plus and minus 600,000 ms (ten minutes). It takes effect at once, at the position the video is at. Answers `ok`.

### 6.7 `state.get` and `state` (feature `state`)

`state.get` (request) is answered by `state` with the same `state` object as in `ready`: which track is chosen, every track (`id`, `language`, `label`, `kind`, `direction`, `cues`, `offsetMs`) and the style in force.

### 6.8 `reset`

Forgets every track and the style. Answers `ok`. A sender that loads another title SHOULD send `reset` first (a receiver does not guess when a title is "another").

### 6.9 `error`

```json
{ "icecast": 1, "type": "error", "re": "m6", "code": "unknown_track", "message": "no such track" }
```

`code`: `bad_message` (not JSON, no version or type, a field missing or of the wrong kind), `unsupported_version`, `unsupported_type`, `unknown_track`, `limit` (too many tracks or cues, text too long), `incomplete`, `internal`. `message` is for humans and is not to be parsed. An error is sent only for a request (a message with an `id`).

## 7. Sending big tracks

A feature film's subtitles can be a megabyte, and Cast messages are 64 KiB. A track is therefore sent as a `track.begin` (the description and the counts), the `track.chunk`s (about 44 KB each, no answers, so they flow quickly), and a `track.end` (the question: "have you everything?"). The receiver keeps the chunks by `index`, in any order, and a repeated chunk replaces itself. At `track.end` it answers `complete`, or lists the `missing` indexes and the sender resends exactly those and asks again. The sender SHOULD try three times before it gives up (`incomplete`).

Limits a receiver MUST enforce (and MAY make larger): at most 8 tracks, 20,000 cues a track, 2,000 chunks a track, 2,000 characters a cue. A request over a limit is answered `error` / `limit` and changes nothing.

## 8. Timing

- Cue times are **media time**: the same clock as the video's position, in milliseconds. The receiver asks its player where the video is (at least ten times a second) and shows the cues that cover that time **plus nothing else**: it holds no state about where the video was, so a seek, a pause or a speed change needs no message.
- A cue is shown from its `start` (included) to its `end` (not included), moved by the track's `offsetMs`. When cues overlap they are all shown, in the order they start.
- When nothing is playing the receiver shows nothing.
- **Live streams** have no stable media time; Ice Cast does not define timed text for them in v1 (see section 13).

## 9. Presentation

### 9.1 Text

Cue text is **plain text**. `\n` is a line break. The only markup is three tags: `<i>`, `<b>`, `<u>`, closed or left open to the end of the cue. Any other `<...>` sequence is dropped (its text stays), and **no text is ever interpreted as HTML, script or a URL**: a receiver draws runs of text with its own means. Subtitle formats' own styling (colours, positions, `{\an8}`) is for the sender to remove or translate; v1 has no per-cue positioning.

**Right-to-left text.** A receiver MUST lay each line out by the Unicode bidirectional algorithm, line by line, using the track's `direction` as the base when it is `ltr` or `rtl`, and the line's own first strong character when it is `auto`. (On the web: `dir="auto"` and `unicode-bidi: plaintext` on each line.) Senders are responsible for the order of the characters in the file: a "visual order" Hebrew file (full stops at the start of lines) has to be converted to logical order before it is sent.

### 9.2 Style

All sizes are relative to the picture, so that they mean the same on any screen.

| field | values | default |
|---|---|---|
| `size` | text height, percent of the picture height, 2 to 12 | 4.6 |
| `color` | `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()` | `#ffffff` |
| `background` | a colour as above, or `none` (a box behind each line) | `none` |
| `edge` | `none`, `outline`, `shadow` | `outline` |
| `edgeColor` | a colour | `#000000` |
| `font` | `sans`, `serif`, `mono`, `rounded` | `sans` |
| `weight` | `400`, `700` | `400` |
| `bottom` | distance of the text block from the bottom, percent of the picture height, 0 to 50 | 8 |
| `opacity` | 0.1 to 1 | 1 |

Numbers outside the range are clamped; anything else is dropped. A receiver MAY keep the text inside a TV's safe area. `font` names are generic families: the receiver maps them to the fonts it has.

## 10. Reliability and recovery

- A sender that reconnects sends `hello` and reads `ready.state`: tracks the receiver still has (the same ids and counts) need not be sent again.
- A sender SHOULD give each request a timeout (a few seconds) and report it as "the TV did not answer".
- A receiver that loses its senders keeps its tracks until it is reset or closed; a new sender sends `reset` if it wants a clean start.

## 11. Versioning and extension

- The **major version** is the number in `icecast`. A change that older peers cannot ignore is a new major version, with a new namespace (`urn:x-cast:ice-cast.v2`), so that both can run side by side.
- Within a major version, **everything new is added**: a new field (ignored by old peers), a new message type (answered `unsupported_type` by old receivers), a new `features` name that a sender checks in `ready.features` before using.
- **Extensions** use `x-` feature names and `x-` message types (`x-acme.karaoke`), which never collide with the standard's names.
- Ideas for later versions: positioned and styled cues, live timed text with an arrival clock, audio descriptions and other timed metadata on the same channel, a `cue.active` event back to the sender.

## 12. Security and privacy

- Everything a sender sends is **untrusted input** to the receiver: a receiver MUST validate lengths, counts and ranges (section 7), MUST NOT put cue text anywhere it could be interpreted (`innerHTML`, a URL, a style attribute), and MUST validate every style field (a colour such as `red; background:url(...)` is dropped).
- A Cast receiver is reached by anyone on the same network who can start a session with it, as with every Cast app; Ice Cast adds no authentication and no secrets travel on it. Subtitles are shown to everyone in the room, by nature.
- A sender SHOULD NOT send anything it would not show on the screen.

## 13. Open questions for the next draft

- Timed text for live streams (an agreed clock between sender and receiver, or cues stamped with wall-clock times).
- Per-cue positioning and styling (a small, safe subset of WebVTT cue settings).
- A binary or compressed chunk encoding for very large tracks (the JSON arrays are already compact; gzip over base64 would save about two thirds).
- Receiver to sender events (the cue now showing, for a sender that draws its own copy on the phone).
- Whether sender-side translation of formats (SRT, WebVTT, TTML, ASS) should have a reference converter in the library.

## 14. Conformance

A sender or receiver conforms to v1 when it passes the tests in `test/` (the reference suite: every message of section 6, the limits of section 7, a lost chunk, a message of an unknown type, an unsupported version, malicious style and text), run against it through its transport. The reference implementation is in `src/` (plain JavaScript modules, no dependencies; the sender, the receiver engine, the DOM renderer, and adapters for Cast senders and receivers and for HTML5 video). See `README.md`.

## Appendix A: an exchange

```
S  hello                                {features:[...]}
R  ready                       re:hello {version:1, limits, state:{tracks:[]}}
S  track.begin  (id a1)               {track:{id:"he",language:"he",direction:"rtl"}, chunks:3, cues:1423}
R  ok           re:a1
S  track.chunk  0   (no answer)
S  track.chunk  1   (lost on the network)
S  track.chunk  2
S  track.end    (id a2)               {trackId:"he"}
R  track.ack    re:a2                  {status:"incomplete", missing:[1]}
S  track.chunk  1
S  track.end    (id a3)
R  track.ack    re:a3                  {status:"complete", cues:1423}
S  track.select (id a4)               {trackId:"he"}
R  ok
S  style.set    (id a5)               {style:{size:5.5}}
R  ok
S  timing.set   (id a6)               {offsetMs:1200}
R  ok
```
