# UI Extension Document

An extension document is a kind of document the engine doesn't read — video
and audio from files, streams and video sites, a web page, a Canva design, a
Google document — that the viewer and the editor open, view only. A host
registers one with `extensionDocuments` among the options, or
`registerExtensionDocument` on the viewer or the editor later. Four ship built
in: media; a web page document that frames a URL only when `open` is given
`format: "url"`, until a host registers one with its own rule; and Canva and
Google, which frame a link to one of theirs. When one opens, the shell hands it
a `<div>` where the document goes, and it renders itself there.

An extension document is not an extension. An extension (`UIExtension`,
[UI Extension](ui-extension.md)) adds a mode to the shell — edit mode is
udoc-editor's; an extension document adds a kind of document.

## Why not the engine

The engine composes pages, and a video has none: no layout, no text to search,
nothing to save back. Decoding is the browser's — a slide's video already plays
in the browser's own player over the poster the deck carries (`MediaPlayer`).
Of what the engine does for a document, an extension document needs one thing:
the license gate.

## The seam

```ts
interface ExtensionDocument {
    docType: string;
    formats: readonly string[];
    canOpen(request: ExtensionDocumentOpenRequest): boolean | Promise<boolean>;
    open(
        container: HTMLDivElement,
        request: ExtensionDocumentOpenRequest,
        host: ExtensionDocumentHost,
    ): Promise<ExtensionDocumentViewer>;
}

interface ExtensionDocumentViewer {
    sourceFormat: string;
    close(): void;
    setTheme(theme: "light" | "dark"): void;
}
```

An extension document is registered once and opens any number of times, each
open handing back its `ExtensionDocumentViewer`. What it is asked about is an
`ExtensionDocumentOpenRequest`; the host's name, `ExtensionDocumentHost`, is
provisional.

- `docType` — what kind of document it is, as `"presentation"` is an engine
  one's: `"media"`. It is the extension document's identity: registering a
  `docType` already registered replaces that one, a built-in's included, and
  one of the engine's own doc types is refused.
- `formats` — the source formats it opens, as `pptx`, `potx` and the rest are
  a presentation's: `"mp4"`, `"hls"`, `"dash"`, `"youtube"`.
- `canOpen` — whether it opens what `open` was given.
- `open` — renders it into `container`, resolving once it shows.

## Opening

`open` decides who opens what it was given:

1. The session starts, as for every open: the license is checked and,
   unlicensed, the permit taken (`WorkerClient.start`). So an extension
   document is licensed and metered as an engine document is, and a refusal
   shows the same notice. Its session opens nothing.
2. Given an `OpenOptions.format`, the extension document whose `formats` hold
   it opens it, and no `canOpen` is asked — `format` keeps its meaning, the
   source's format, which skips detection, and now takes an extension
   document's formats as well as the engine's. One that neither reads is
   refused, `unsupported`.
3. Given none, each `canOpen` is asked in turn — the host's, in the order
   registered, then the built-ins — and the first to say yes opens it. A
   `canOpen` that throws fails the open, as a document that won't open does,
   unless another document opened, or this one closed, meanwhile.
4. Otherwise the engine opens it, as it does now. `openRemote` and
   `openLocal` open packages, the engine's alone.

The request is `open`'s source and options as given, with what the shell
already makes of them: a URL source made absolute, the file's name as
`download` would name it, and `head()`. `head()` resolves with the first bytes,
at most 4 KiB, and the media type the Blob or the response declares. It reads
once, for whichever `canOpen` asks first, and the engine reads on from it when
none says yes, so a URL is fetched once. An extension document that opens a URL
loads it its own way — a video element streams it with range requests — and
the shell drops its read.

## What the shell lends and asks

**Lends.** The container, a `<div>` filling the document area. It inherits the
chrome's `--udoc-color-*`, so what renders in it takes the theme with no work
of its own; one that wants isolation makes its own iframe inside. And the
host: the theme and the locale it opens in, `signal`, aborted once another
document opens or this one closes — before `open` resolves, a sign to give up
— and `progress`, which drives the loading overlay and `document:loading`.

**Asks.** The `ExtensionDocumentViewer`: its `sourceFormat`, one of the
extension document's `formats`; `close`, when the host closes it or another
document opens; and `setTheme`, when the theme changes, with the theme the
chrome resolved, `"light"` or `"dark"`, a system theme's included — a no-op for
one that renders in the container's variables. More come later as optional members,
each turning on chrome the shell already has: `download` and `print` for the
toolbar's, then `search`, which the search panel queries and shows the matches
of, pages (`goToPage` and the view controls), thumbnails and the outline. A
viewer written before one is added keeps working, without that piece.

## Doc type and source format

`docType` and `sourceFormat` mean for an extension document what they mean for
an engine one:

|                    | `docType`                                                       | `sourceFormat`                                           |
| ------------------ | --------------------------------------------------------------- | -------------------------------------------------------- |
| engine document    | what kind of document, which picks its chrome: `"presentation"` | the file it came from: `"pptx"`                          |
| extension document | the `ExtensionDocument`'s `docType`: `"media"`                  | its viewer's, one of its `formats`: `"mp4"`, `"youtube"` |

As no engine doc type is an extension document's, `docType` alone says who
opened the document. Source formats can overlap: a host's own PDF viewer,
registered as an extension document, lists `"pdf"`, which is true, and is asked
before the engine.

## In the viewer and the editor

While an extension document is open the canvas, its scrollbars and the page
overlays hide, and so do the side panels, the view controls and the status
bar, which have nothing to show until its viewer answers them. The toolbar
keeps fullscreen and the theme; Download and Print show once the viewer has
them. The editor shows it with no mode switch and no tabs — edit mode's strip
has none without an engine doc type — and opens the next engine document in
the mode it was in.

In the store, an open extension document is a load status of its own,
`extension`, beside an engine document's `ready`, so nothing that acts on an
engine document runs; the engine's `docType` and `sourceFormat` are null, and
`extensionDocument` holds its own. Nor does it move `docGeneration`: what
reads the engine's document when that moves would find none.

The API answers as for a document without what a call needs: `pageCount` is
`0`, and the page and sheet calls, search, annotations, saving, exporting,
downloading, printing and collaboration reject; `close` closes it.

## Built-in extension documents

**Media** (`"media"`) plays on Video.js 10 (`@videojs/html`, with its
`hlsjs-video`, `dash-video`, `youtube-video` and `vimeo-video` packages), at an
exact version, as the engine is pinned: `<media-i18n>` › the video or audio
preset's player › its skin › the media element — a `<video>` or `<audio>` for
a file, `hlsjs-video` for HLS, `dash-video` for DASH, `youtube-video` and
`vimeo-video` for the sites, one set of controls over each. Its `formats` are
`mp4`, `m4v`, `mov`, `webm`, `mp3`, `m4a`, `aac`, `wav`, `ogg`, `opus`,
`flac`, `hls`, `dash`, `youtube` and `vimeo` — the containers browsers play,
and none they don't, MKV, AVI or WMV. It loads by dynamic `import` when a
media document opens — the preset, its skin and the media element's package,
hls.js and dash.js among them — so a PDF's reader downloads none of it.

Video.js is bundled into udoc-ui's `dist`, as the workers are
(`scripts/bundle-video-js.mjs`): the imports `src/app/video-js.ts` makes become
chunks in `dist/app/video-js/`, which it names relatively. So a host resolves
no Video.js package and installs none — the `@videojs` packages are udoc-ui's
dev dependencies — and a host without a bundler, whose import map names udoc's
packages alone, plays media too. It adds 2.1 MB to the package, 0.6 MB
packed — 0.85 MB of it dash.js, in a chunk only a DASH stream loads — where
the packages as dependencies added 59 MB to every host's install, and dash.js
another 130 MB.
`npm run dev` runs tsc's output, the imports resolved from the workspace. What
the bundle holds is others' software, so the same script writes
`dist/THIRD-PARTY-NOTICES.md` from it: each package, its version, its license
and its license text. dash.js ships built by webpack, its dependencies' code in
its own file, so the notices take in the packages it depends on too, and the
license comments webpack left beside that file.

- `canOpen` (`media-formats.ts`): a YouTube or Vimeo address, before anything
  is fetched, which fetching would fail on CORS anyway; a file name's
  extension, a stream's manifest's among them; then `head()` — the media type
  declared, else the signatures `ftyp` (by its brand), WebM's EBML header,
  `ID3` or an MPEG frame's sync, ADTS, `RIFF…WAVE`, `OggS` (Opus by its first
  packet), `fLaC`, `#EXTM3U` and `<MPD`.
- A URL plays from the URL, never read whole; a Blob or bytes from an object
  URL, revoked on `close`. A file in an audio format plays in the audio preset,
  anything else in the video preset until its metadata shows no picture
  (`videoWidth` and `videoHeight` 0), when it plays in the audio preset — a
  WebM, an MP4 or an Ogg file can hold either. `open` resolves once the
  metadata is read, the media fails, or ten seconds pass.
- The skins inject their own styles, in shadow roots, plus one `<style>` in
  the page's head, so a host's bundler handles no CSS. They take the chrome's
  accent through `--media-accent-color`; the audio skin follows the
  `color-scheme` the chrome sets, and the video skin is dark in either theme, so
  `setTheme` has nothing to do. Their words follow `locale` through
  `<media-i18n>`, whose 53 packs load as needed.
- A source that fails shows the skin's own error dialog, which Video.js gives
  no way to replace. A YouTube or Vimeo video that fails — private, removed,
  or not to be embedded — adds an "Open on YouTube" or "Open on Vimeo" link
  under it.
- Video.js defines its custom elements only when they aren't, so a host page
  running Video.js 10 already has them: media uses the host's version. A host
  with a strict Content Security Policy lets in the inline styles, YouTube's
  IFrame API script and the sites' frames, and the streams' origins; the guide
  says which.
- Video.js's `dash-video` is marked experimental, and maps none of dash.js's
  errors to the element, as `hlsjs-video` maps hls.js's. So the media document
  does: dash.js's errors that stop a stream — the manifest or an
  initialization segment not loading, a stream the browser can't play, one
  encrypted — become the element's `error`, a code alone, which the error
  dialog words in the player's language. The rest, which dash.js plays on
  through, don't. And when the player goes, the stream is let go first: dash.js
  takes its listeners off the `<video>` only after Video.js has taken the
  `<video>` from it, so they would stay, and throw on its next event.

**Web page** (`"webpage"`, `webpage-document.ts`) frames a page in an iframe.
No URL says it is a page, as a media file says it is media: taking every URL
would frame `report.pdf`, which `open` fetches as a document, and an HTML
file, which the engine reads — and another site's page can't be read for its
first bytes, which CORS refuses. So its one format is `url`, not the engine's
`html`, and the built-in one, `webpageDocument()`, has no rule: it frames a URL
`open` is given `format: "url"` for, and says no to every other. A host that
wants pages opened without a `format` — its Figma or Loom embeds, say —
registers `webpageDocument({ canOpen })` with its own rule, which replaces the
built-in one by its doc type.

- A host's `canOpen` is asked only of a URL source, typed with its `url` a
  string; a Blob or bytes is no page. `format: "url"` refuses a Blob,
  `unsupported`. Nothing is fetched: the frame loads the page.
- Over the frame, a bar with the page's address and an "Open in new tab" link.
  A site that refuses to be framed (`X-Frame-Options`, `frame-ancestors`)
  leaves a frame its parent can't tell from a slow one — Chrome shows its
  error page — so the link always shows. `open` resolves on the frame's
  `load`, which fires for a refused page too, or after ten seconds.
- The frame's `sandbox` grants what a page needs to show and no more: scripts,
  its own origin (its cookies and storage), forms, and popups that escape the
  sandbox, for its links to new tabs — not navigating the host's page, dialogs
  or downloads. Its `allow`: autoplay, clipboard-write, encrypted-media,
  fullscreen and picture-in-picture. A page from the host's own origin, allowed
  scripts and its origin, can lift the sandbox: the rule that admits it is the
  host's.
- The frame inherits the `color-scheme` the chrome sets, which the page reads as
  its `prefers-color-scheme`, so `setTheme` has nothing to do; its background
  is `Canvas`, the browser's own, for a page with none.
- The link is in the chrome's words, the host's `translations` included, which
  the shell lends with the host it hands `open` (`lendChromeWords`) — not a
  member of `ExtensionDocumentHost`, as a host's own document has no use for
  them. Opened anywhere else, it refuses, `invalidRequest`.

**Canva** (`"canva"`, `canva-document.ts`) and **Google** (`"google"`,
`google-document.ts`) each frame their service's own read-only page for a link.
They are two extension documents rather than one, so a host's own `"google"`
replaces Google and leaves Canva. Each has its rule and no options, so neither
is exported. The frame and its bar are the web page document's
(`openFramedPage`), with its `sandbox`, its `allow` and the chrome's words. The
shell hands that function to each, so a test loads either from `src`, where a
sibling can't be imported at runtime, and sees what it frames.

| Address                               | `sourceFormat`  | What is framed                  |
| ------------------------------------- | --------------- | ------------------------------- |
| `canva.com/design/ID[/TOKEN]/…`       | `canva`         | `/design/ID[/TOKEN]/view?embed` |
| `docs.google.com/document/d/ID/…`     | `google-docs`   | `/document/d/ID/preview`        |
| `docs.google.com/spreadsheets/d/ID/…` | `google-sheets` | `/spreadsheets/d/ID/preview`    |
| `docs.google.com/presentation/d/ID/…` | `google-slides` | `/presentation/d/ID/embed`      |

- `canOpen` knows a link by its address, before anything is fetched, as media
  knows a video site's. Both are asked ahead of media, whose `canOpen` reads a
  URL's first bytes, which neither service lets a page read and which would fail
  the open. Only the ways a link opens a file count: `view`, `watch` and `edit`
  for Canva; `edit`, `view`, `preview`, `embed`, `present` or none for Google.
  An `/export` address is no link to a page: `canOpen` says no, and `open`
  fetches it as a document.
- A link is rewritten, never framed as given: Google's `/edit` frames with its
  whole editor, which isn't view only, and Canva refuses a frame on a plain
  `/view`. The rewrite keeps what opens the file, Canva's share token and
  Google's `resourcekey`, which some link-shared files need. So `openFramedPage`
  takes two addresses. The frame loads the embed page; the bar shows and links
  the address `open` was given, as an embed page alone in a tab is a bare one.
- Given a `format`, no `canOpen` is asked, so `open` checks for itself and
  refuses, `unsupported`, what it has no page for: a Blob or bytes, `canva` for
  an address that isn't a design's, `google-slides` for a Docs link.
- They open what the reader can already open. A link to nothing shows the
  service's own error page in the frame, and a Canva design the reader can't see
  its permission page, with the bar's link still there. The controls are the
  service's: the chrome has no search, thumbnails, print or download for them,
  and `setTheme` has nothing to do.
- `?embed` is the address Canva's own oEmbed endpoint gives, which a browser
  can't read (no CORS), so the rule rewrites it itself. We found no Google
  documentation promising `/preview`, so it is behaviour, not a contract.
- Tests cover the rules, not the services: Cloudflare challenges a headless
  browser on Canva's pages, which refuses the frame, so `npm run examples` can't
  open one. A reader it challenges sees the same, with the bar's link. A host
  with a strict Content Security Policy lets in both services' frames; the guide
  says which.

## Thumbnails in Node

An extension document is browser code, so Node gets a thumbnail function for
media and the web page document, outside `UDocNode` — no engine is involved:

- media: a frame for a file or a stream, a URL ffmpeg reads directly, by
  ffmpeg's `thumbnail` filter over the first seconds, which passes over a
  black first frame; for audio its cover art, else its waveform
  (`showwavespic`); for YouTube and Vimeo, the `thumbnail_url` their oEmbed
  endpoints give.
- web page: the page's `og:image`, read as a chat app's link preview reads it,
  with no browser.

ffmpeg is the host's: an option naming it, `ffmpeg` on the `PATH` by default,
and an `unsupported` rejection without one. It isn't bundled: `ffmpeg-static`
is GPL and a binary per platform, where [Node Hosts](node-hosts.md) ships one
artifact for all. The CLI gains `udoc thumbnail`.

## Not decided

- The "Powered by docMentis" decal: the engine paints it into the canvas, which
  an extension document hides — drawn over the container instead, or none.
- Media: encrypted (DRM) streams, which want the Shaka element and key
  systems; and over a YouTube video, our controls or YouTube's own — YouTube's
  developer policies limit what may be laid over its player. Video.js's skin
  drives it now, YouTube's own controls hidden, as `youtube-video` does by
  default.
- A deck's online video: PowerPoint links it from outside the package, where
  `ShapeMedia.data` is unset, so the engine would report the link's URL for
  `MediaPlayer` to play it.
- Whether a thumbnail in Node is metered, and udoc-server: an upload kept as
  its original with no checkpoint, range requests on `original`, which Safari
  plays a video only with, and a thumbnail route.
- Private Canva and Google files, which the built-in documents leave to a host.
  A frame relies on the reader's own login: Canva's page recognizes a signed-in
  session in the frame in Chrome, no private file has been tried on either
  service, and Safari and Firefox restrict third-party cookies. A host can
  export one instead and `open` the Blob — for Google the Picker with the
  `drive.file` scope, then `files.export`, capped at 10 MB; for Canva the Connect
  API, which needs a server for its confidential OAuth client. But an engine
  document opens editable in the editor, which has no read-only option, so that
  isn't view only there.
- Canva and Google beyond public links in Chrome, all untried: Safari and
  Firefox; a share token's link to a design the reader can see; Canva's `/edit`
  links; and a `resourcekey` on a file that needs one. Neither rule knows Canva's
  short links, or Google's published `/d/e/…/pub` links and `/u/N/` addresses, so
  those go to the engine and fail; and a link's position, a sheet's `#gid=` or a
  slide's `#slide=`, isn't carried to the page.
- Thumbnails in Node for Canva and Google. Canva's oEmbed gives a
  `thumbnail_url`; Google's is unexplored.

## Status

**Built:** the seam in udoc-ui, which the viewer and the editor re-export —
`ExtensionDocument` with its `docType`, `formats`, `canOpen` and `open`,
registered by `extensionDocuments` or `registerExtensionDocument`;
`ExtensionDocumentViewer` with `sourceFormat`, `close` and `setTheme`; the
choice of which opens a source; `head()` over a source read once; the `<div>`
and the chrome that hides around it; and the license gate on every open. The
built-in media document — files, HLS, DASH, YouTube and Vimeo on Video.js
version 10. The web page document, built in for `format: "url"`, and
`webpageDocument` for a host's rule. The Canva and Google documents.

**Not built:** thumbnails in Node.
