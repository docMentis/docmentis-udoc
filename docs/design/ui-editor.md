# UI Editor

The web UI over the engine. Lives in the npm workspace under
[`packages/`](../../packages/), beside the Rust crates, as three packages:
`@docmentis/udoc-ui`, the shared core — the shell, the canvas and the worker —
and the two built on it, `@docmentis/udoc-viewer` and `@docmentis/udoc-editor`,
plus the editor's demo. udoc-ui imports neither, and the viewer never imports
the editor: edit mode is udoc-editor's alone. Framework-agnostic, no
UI-framework dependency.

## Layers

Adapted from the legacy `docmentis-udoc-viewer` architecture; the
framework primitives are ported nearly verbatim (MIT).

```
framework/   doc-agnostic primitives
  store        Redux-like: pure reducer + render/effect/action subscription
               phases + microtask batching
  selectors    derived slices with equality (re-render only on change)
  component    optional base class; factory `{ el, mount, destroy }` preferred
  dom/events   change-detecting DOM patches; listener helpers

geometry     shared document-space types (Size/Rect/Viewport/DocumentLayout)
worker/      WorkerClient (main thread; its job is to talk to the worker)
             + worker (the worker; its job is to talk to the WASM — a thin pump:
               forwards resize/scroll/zoom, ticks render_frame on rAF)
             + protocol (wire types) + wasm-loader (artifact URL candidates)
wasm/        wasm-bindgen glue contract (the Rust `WasmSession` owns the
             OffscreenCanvas + the whole compositor; see facade-wasm)
app/         app layer on the framework
  state/actions/reducer   pure, serializable state machine
  effects                 async background work (off the hot path)
  shell                   wires store + components + worker client + effects
  components/             Canvas (viewport surface + input), Toolbar
extension    the seam a package adds its own mode through
```

That is udoc-ui. udoc-viewer is its `UDocViewer` and a worker entry serving
the engine alone; udoc-editor is `UDocEditor`, its worker entry with edit
mode's requests, and edit mode itself — the extension (`edit-mode.ts`) and
what it brings: the tab strips and their commands, the ribbon controls, the
grips, the ruler, the context menu and the clipboard.

## Extension

udoc-editor reaches the shell through one object, `UIExtension`, and adds
edit mode through it; udoc-viewer hands none. What the shell lends it and asks
of it is [UI Extension](ui-extension.md).

## Rendering model: fixed canvas, dirty-rect

Unlike the previous generation's udoc-viewer (which rasterized per-page
bitmaps and cached them), the UI uses **one canvas pinned to the viewport**. The worker keeps a retained
scene and repaints only invalidated regions — every keystroke and scroll frame
is an incremental render. Scrolling is **synthetic**: wheel/touch is intercepted
and turned into a document-space viewport translate, never native DOM scroll.
Zoom is _faithful_ (`1.0` == 100%: one document inch per inch of the screen);
the Rust viewer works in device px with an explicit dpi, and the worker declares
it as `dpi × devicePixelRatio`, where `dpi` is the screen's CSS px per physical
inch — the doc type's default unless the host calibrated it so 100% shows a page
at its real size — so every TS pt ↔ CSS-px conversion goes through
`zoom × cssPxPerPt(viewDpi(state))` (`dpi / 72`). The default is 96, the CSS
inch, but 72 for a spreadsheet: Mac Excel's 100% draws a point as a screen
pixel, so a sheet at 100% matches it (`defaultDpiForDocType`, which the worker
applies at open, before the first frame).

The `WorkerClient` API captures this: `attach(canvas)` once (it transfers the
canvas to the worker), then `setViewport` / `invalidate` are cheap, latest-wins
signals; the worker repaints the pending dirty area on its own
`requestAnimationFrame` loop. State holds scroll/zoom in document space; pixels
never enter the store and never cross the worker boundary.

The engine's session holds several viewers, each a view of its own onto the
one document, and the `WorkerClient`'s own verbs drive viewer 0, the canvas
above. `addViewer(canvas)` adds another and returns its `ViewerClient`, the
same verbs aimed at it: the worker keeps each one's canvas and last view, adds
it to every session it starts under the same index, paints it in the same
frame while its host gives it an area, and posts its frames and resize acks
tagged with it; the selection report carries each one's projection. A deck's
notes pane (`NotesPane`) is one: the notes text plane, a page per slide as
wide as the pane, shown a page at a time and moved to the slide the canvas
shows. A caret there types through the canvas's hidden text input, the one
keyboard sink.

A workbook's cells are typed into through the same hidden text input. Its keys
map to Excel's in `cell-keys` (a pure table the shell runs); what is typed is
the engine's cell entry, which the grid draws over the cell and the worker's
`editCellEntry` edits, and a `commitCellEntry` selection edit saves it. The
shell tracks the entry as it last asked for it until a selection report has
read as many entry requests as it sent (`cellEntries`), so keys pressed
faster than reports land where the worker will have put them, F2's mode
switch included. The formula bar (`FormulaBar`) shows the active cell the
reports carry and edits the same entry, whole, from its own field; while it
holds the keyboard the grid draws no caret in the cell, and its bottom edge
drags it taller, its field wrapping and its Name Box kept at the top.

A workbook's sheets are edited from their tabs (`SheetTabs`): ⊕, the tab
menu (`sheetTabMenu`, opened in the canvas's context menu), a rename in the
tab (`renamingSheet`) and a drag along the strip, each one of the engine's
workbook commands on the sheet a tab names, by its id. The tabs follow from
the worker's report of them: after an edit, an undo or a merge that changed
the sheets, it posts the roster again (`planes`), with the sheet the engine's
viewer now shows — the engine keeps it to its sheet, or moves it on from one
deleted or hidden, before the edit's reply — and keeps track of the sheets it
has loaded by id, not by plane.

A deck's views are planes of viewer 0 too: Normal its slides, Notes Page its
notes pages, a page per slide on each. The store's `presentationView` names
the one shown, `currentPlane` follows it once the plane roster names its plane
(`planeOfView`), and a move to the other plane — a search match on the slides
— moves it back. The shell's plane switch lands a deck's on the page the last
one showed, where a sheet opens at its top.

A word document's two views are planes of viewer 0 as well: its pages, and its
pageless flow (`PAGELESS_PLANE`). The store's `wordprocessingView` names the
view chosen, by the host or the View menu, and each word document after opens on
its plane. It is `null` until one is chosen, and each then opens on the plane
the engine opens it on, the view it was saved in; `wordprocessingViewOf` reads
either as the view shown. A worksheet's Normal and Page Layout are two planes of
its own, its grid's and its paper's, and the store keeps the one each sheet shows
on (`sheetPlanes`, from the engine). So it keeps no sheet view for the next
workbook, and `setSheetView` acts on the sheet shown
([UI Pages and Printing](ui-pages-and-printing.md)).

The dirty-rect core is the Rust `WasmSession` (in `docmentis-udoc-facade-wasm`).
It stacks pages into one document-space coordinate system and, on scroll, **blits
the existing pixels by the (integer device-pixel) scroll delta and re-rasterizes
only the newly-exposed band** — rasterizing just the page-local sub-rects
intersecting the dirty rect (via `Engine::render_page_to_pixels`), compositing
over white, and `put_image_data`-ing them onto the OffscreenCanvas it owns (via
`web-sys`). Zoom/resize repaint the whole window. Because the canvas has no
native scrollbar, a virtual `Scrollbar` overlay (per axis) renders the position
and turns drag/track clicks into scroll actions.

## Threading: WASM owns the session, in a worker

`attach` transfers the canvas to a worker via `OffscreenCanvas`; the worker hands
it to the Rust `WasmSession`, which owns the document, the compositor, and the
canvas draws. The worker is a thin pump: it forwards resize/scroll/zoom and ticks
`render_frame()` from its own `requestAnimationFrame` loop (the host owns the
frame clock; Rust owns what/how to paint). The main thread keeps only a thin
`WorkerClient` that forwards viewport/input over `postMessage`. Tiles are
`put_image_data`'d straight onto the OffscreenCanvas inside the worker — they
never cross the boundary, so there is no per-frame pixel copy. Scroll/zoom
_state_ stays in the shell's pure reducer; Rust receives the clamped values.

- **Worker-only.** `OffscreenCanvas` 2D is broadly supported (Chrome 2018,
  Firefox 105, Safari 16.4). `WorkerClient.create` throws an `unsupported`
  `UDocError` on older runtimes rather than maintaining a second main-thread
  render path.
- **Each product has its own worker.** udoc-ui's `worker.ts` is a library,
  not an entry: a product's worker entry calls `serveEngine` with the request
  handlers it adds — none for the viewer, edit mode's (`worker/handlers.ts`)
  for the editor — and is passed to `createAs` as `startWorker`. A handler
  answers a request by type, and a `sticky` one is replayed into each new
  session as the engine's own settings are. Edit mode sends its requests
  through `EditClient`, over the client's `request` / `post`; so a viewer's
  worker carries no edit request at all.
- **The worker carries the glue.** A release bundles each worker whole, the
  wasm-bindgen glue included, into a classic script it starts from a blob
  (each product's `worker-source.ts`; udoc-ui's for a local collaboration
  service's worker), so a product runs from any origin — a CDN, a host's
  bundle — with no bundler and no module workers. Only `npm run dev` starts the
  unbundled module worker beside the product's modules.
- **WASM loading.** Only the binary, the office-compatible fonts and the
  countries a region map draws where its file carries no geography are
  located, by trying an ordered candidate list — explicit `baseUrl` →
  `import.meta.url` (via the isolated, dynamically-imported `meta-url` module,
  which names each file by its own literal, so a bundler emits it) → the CDN,
  jsDelivr's copy of exactly the `@docmentis/udoc-wasm` udoc-ui was built
  against unless `cdnUrl` says otherwise — until one `init` succeeds. This is
  the fix, inherited from `docmentis-udoc-viewer`, for "wasm not found" across
  bundlers/hosts; it also survives content-hashed asset names because the
  resolved `.wasm` URL is fetched explicitly.
- **One compiled binary per page.** The page fetches and compiles a candidate's
  binary itself, once, and posts the `WebAssembly.Module` to every worker it
  starts, each render worker and each local collaboration service's
  (`engine-module.ts`). Each worker's glue instantiates it, an engine of its
  own with its own memory, so a worker still starts clean and frees everything
  when it stops; only the fetch and the compile are shared. Without that, a
  browser whose cache can't keep the binary, such as a private window's, which
  is held in memory, downloaded it for every worker: each document the demo
  switches to, and each of Co-edit's editors. The module is kept while a worker
  holds it and for a minute after the last lets go, for a host that replaces
  one viewer with another. `preload` holds it before any worker does, and for
  the page's life.
- **Covered while it starts.** On a first visit the binary takes longer than
  any open, and the UI mounts only once a worker runs it, so `createAs` puts
  the loading overlay over the container meanwhile, in a root of its own with
  the UI's styles, and the shell takes it over as it mounts. It stays as it is
  until the next frame, for the open the host starts as `create` resolves, and
  covers the whole UI, toolbar included, until that open is over, so the first
  load keeps one shape; later opens cover the body alone. Its
  bar runs with no size: the engine's would only raise questions. Whether a
  license backs the host, which decides whether the overlay and its wordmark
  may hide, is the engine's word once an open starts its session, and a
  license given until then.
- **Serialized messages.** The worker processes one message at a time, so
  `open`/`close` can't interleave with a render (and a future async GPU render
  path can't trigger a concurrent `&mut self` borrow on the `WasmSession`).
- **Background work** (prefetch/decode adjacent pages, warm caches, CRDT sync)
  belongs inside the worker, not on the main thread; the `effects` layer holds
  only the off-hot-path main-thread concerns (e.g. the document-generation guard
  for stale async results).

## Overlays & page chrome

The canvas is Rust-painted, so interactive page chrome is **HTML floated over
it**: after every painted frame the worker streams the on-screen pages
projected to CSS px (plus the frame's zoom, authoritative scroll, and content
extent), and the `OverlayManager` reconciles registered `OverlaySource`s
against that stream — pooled elements, one compositor-friendly transform per
item.

The manager is a **registry**, not a slot: `setOverlay(id, source)` /
`removeOverlay(id)`, any number at once, stacked in registration order. The
built-in chrome registers through the same public surface under `udoc:` ids,
so a host can remove or replace a built-in exactly like its own overlay. The
boundary is what's _in_ the registry: optional chrome is; anything the UI
requires to function (selection, caret) is not. The first such layer
is the **selection overlay** (`SelectionLayer`): it holds the worker's
page-anchored selection geometry — re-sent only when the selection or
document changes — and re-projects it against the same per-frame page
stream; see Core Editor — Selection.

The registry fills two layers, one either side of the selection overlay.
Page chrome goes under it, so no control covers a selection handle. An
overlay set with `aboveSelection` goes over it: chrome that belongs over the
selected object, as the annotation bar (`udoc:annotation-bar`) and the comment
popup (`udoc:comment-popup`) do. An id lives in one layer; setting it in the
other moves it.

Edit mode's built-ins, registered by udoc-editor's extension
(`showPageControls: true` opts in; a PDF's Page tab does their work by default):

- `udoc:page-controls` — a constant-size vertical rail beside each page's
  right edge, top-aligned with the page (in the screen-fixed side padding,
  never covering content; proximity and alignment make ownership
  unambiguous). It is a column of actions — move up / move down / rotate left /
  rotate right / resize / delete — and resize opens a dialog of the page's size. It
  shows while the pointer is over its page or a key has brought the focus to one of its
  buttons. Hidden when the page is shorter on screen than the rail.
- `udoc:page-insert` — insert lives _between_ pages: an invisible strip
  filling each gap (plus above the first and below the last page) reveals a
  divider + "+" on hover. The strip above page N inserts before N — i.e.
  after N−1 — so there is no before/after question.

Spacing is split across the two layers. The page **gaps** are the layout's
(a `PageGap`, across a spread and down from one to the next) — page-fixed
(`Pt`), so they scale with zoom and the inter-page strip stays a constant
_document_ size; the host scales its in-gap chrome (divider + "+") with zoom to
match. The controls keep their own gap: a host's `pageGap` applies wherever they
aren't showing, and they show only in continuous scrolling over a single-page
layout, where no facing page sits where the rail goes. The **content padding** is the camera's
(`setContentPadding`) — each edge a `ViewLength` (`Pt` page-fixed | `Px`
screen-fixed), framing the page stack with margin the scroll can reveal; px
padding is sized for screen chrome living in the outer margin and re-resolves on
zoom/density change.

Because the gap is page-fixed, **page positions are zoom-independent**: the
content extent no longer changes with zoom, and a zoom keeps the content point
at the viewport's top fixed with no re-anchoring (the old top-edge anchoring is
gone). The camera still _derives_ its zoom in fit modes and clamps scroll, so
the per-frame report carries the authoritative scroll/zoom and the shell adopts
them — but only from frames whose echoed viewport `seq` matches the latest sent,
so a stale mid-burst frame can't yank the view back.

Page rotation and page-size commands are follow-ups: they need new engine
commands (`PortableCommand` currently has insert/delete/move only) before the
pill grows those buttons.

## Equations

An equation is written in LaTeX, in a dialog (`EquationModal`). The Text tab's
Equation opens it on a new one at the caret, or on the equation selected, as a
double-click on one and its context menu's Edit Equation do
(`udoc-editor/src/equation.ts`).

- **Each keystroke is read by the engine** (`readEquation`, a worker request
  over `mathFromLatex` and `renderMathPreview`), latest wins, so the preview is
  the document's own drawing of it, tinted to the theme as a font's preview is.
- **What doesn't read is said under the field**, in the UI's language
  (`equation-problem.ts` words the engine's `MathLatexProblem`). OK then puts the
  caret where the problem is.
- **OK is one `insertMath` edit**, which replaces the equation selected whole,
  and none at all where the LaTeX is as it was opened: LaTeX says less than the
  equation may hold.
- **A double-click opens it after the engine has answered** that the selection
  is an equation. A third press in the meantime selects the paragraph, so it
  calls the opening off (`pressed`).
- **`$x^2$` typed or pasted becomes one** once its second `$` is in. Typing or a
  plain paste holding a `$`, where the text takes an equation, sends a
  `convertTypedMath` edit right after its `insertText`, both posted before
  either answers, so no key typed after comes between (`app/typed-math.ts`).
  The engine tells an equation's `$`s from a price's, and its edit is a step
  of its own, so an undo right after gives back what was typed.

## Links

A link is set in a dialog (`LinkModal`) of its text and address. The Text
tab's Link and Ctrl/Cmd+K open it, as a Word document's and a deck's context
menu's Link and Edit Link do (`udoc-editor/src/link.ts`).

- **It opens on `text.link`**, the link the selection properties fold over the
  selection, as they fold its other character properties, and on
  `text.linkText`, the text selected or the link's a caret is in, which the doc
  type fills in as it does `text.equation`.
- **OK and Remove Link are one `setLink` edit**, with the link, or `null` to
  take it off. It is a character format: a caret acts on the link it is in,
  so Edit Link at a caret re-targets all of the link. The engine lays a Word
  document's link style with the link and takes it off with it.
- **Text changed in the dialog goes with the edit** as its `text`, which
  replaces what the link is set on. At a caret in no link it goes in there,
  and with none typed the address does, as in Google Docs. Text left as it
  showed isn't sent, so the text keeps its formatting.
- **The address is completed as Word and Google Docs complete one**
  (`link-address.ts`): `https://` before a bare host, `mailto:` before an email
  address. Anything else is refused, under the field. An address left as it
  showed keeps the link's target, so a link to a bookmark or a slide keeps it.
- **A right-click on text off the range selected places the caret there**, as a
  click does, so the menu's Edit Link, Open Link, Copy Link and Remove Link act
  on the link clicked. Open Link follows it as a click does, through the shell
  (`followTextLink`).

## Styling

Each package ships its own CSS as a single string, injected into one `<style>`
on mount: udoc-ui's ([`app/styles.ts`](../../packages/udoc-ui/src/app/styles.ts),
exporting `uiStyles`), with an extension's `styles` laid after it — udoc-editor's
([`styles.ts`](../../packages/udoc-editor/src/styles.ts)) for edit mode's own
chrome. The CSS is **authored directly in TS** via a `css` identity tag — no
`.css` source, no codegen, no build step beyond `tsc`. (The tag only marks the
backticks so an IDE's CSS highlighting/Prettier lights up; it has no runtime
effect.)

udoc-ui's stylesheet was **seeded once** from the previous generation's
udoc-viewer `styles.css` (renamed `udoc-viewer` → `udoc-ui`) to share its look
and feel, and is owned here since — **never synced** in either direction. There
are no separate override sheets — everything that used to be layered on top (the
virtual-scroll thumbnail panel, in-flow panel docking, the developer and
per-page-settings dialogs) is folded into the one file in cascade order.

## Status

The worker is wired: `createAs` spawns the worker (via
`WorkerClient.create`), which hands the canvas to the Rust `WasmSession` (built
from `@docmentis/udoc-wasm`). It renders real documents with the dirty-rect /
scroll-blit model above, plus virtual scrollbars. Verified end-to-end in headless
Chrome (open → 2-page layout, then driving real scroll + zoom with no worker
exceptions). Each package's class — `UDocViewer` and `UDocEditor`, both
extending udoc-ui's `UDocBase` — is its entire public surface; `WorkerClient`
and the worker are internal.
