# Node Hosts

Four packages run the udoc engine outside a browser: **`@docmentis/udoc-node`**,
the library a customer embeds in their own Node application; **`@docmentis/udoc-cli`**,
the `udoc` command; **`@docmentis/udoc-server`**, a service that holds open
documents; and **`@docmentis/udoc-mcp`**, the MCP server an AI agent works on
documents through ([Tools MCP](tools-mcp.md)). All four run the same wasm build the
editor does, and enter it through the same door — `startSession` — so a Node host
is licensed and metered exactly like a browser one.

```
  udoc-cli   udoc-server   udoc-mcp   hosts — own their configuration, their page
       \          |          /        numbering and their transport
              udoc-node               the library — UDocNode → UDocSession
                  |
              udoc-wasm               the one engine build (wasm-bindgen glue + binary)
```

The Rust `udoc-debug` binary (`tools/docmentis-udoc-debug`) is not in this stack. It
links the facade natively, so it never passes the licensing gate: it is a developer
tool, and what VRT replay renders a past revision with.

## Why wasm, not a native addon

A native addon would be faster and could not be metered: the gate lives only at the
wasm seam (Wasm Licensing — Not here), so a native
embedder is unmetered by construction. Wasm also ships one artifact for every
platform, where an addon needs a prebuilt binary per OS and architecture. The
`--target web` glue already runs under Node — `initSync` takes a compiled module —
so there is no second wasm build.

## One document, one thread

`UDocNode` is the engine in this process: the host's identity and the compiled binary,
and the place host-scope state that outlives any one document belongs.
`UDocNode.create` compiles the binary once per process. `open` starts a `worker_threads`
worker, hands it that compiled module, and the worker instantiates it, starts a
session and opens the document in it. The returned `UDocSession` is named for what
it drives — the facade's `UDocSession`, one document's engine and editor
(Core Session) — and every call on it is a message to that worker.

Three things make the document the right unit:

- **The calls are synchronous and CPU-bound.** Composing and rasterizing a page holds
  the thread for as long as it takes. On the embedder's own thread that would stall
  its event loop — every request a server is serving — for the length of a render.
- **A trap poisons the instance.** `panic = "abort"` makes a panic a wasm trap, and
  a trap can leave a `WasmSession` borrowed for good, so the instance is finished. An
  instance per document means a document that brings the engine down takes nothing
  else with it: the trap rejects every call in flight, the session ends, its thread
  is terminated.
- **A session is already one document.** One session, one permit, one document
  (Wasm Licensing), so an
  instance per session is an instance per document anyway.

A session's `closed` promise settles, with the reason, however it ends — `close()`,
a trap, or its thread exiting on its own — which is what a host holding sessions
watches to let one go. An idle session does not keep the process alive; a call in
flight does, so a script that forgets `close()` still exits.

## Licensing from Node

A Node host has no page, so what the browser reads from `location` it declares:

| field        | from a Node host                                                                                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `domain`     | declared (`UDOC_DOMAIN` for the CLI and the servers), `"unknown"` if not. A license is checked against its domain list, so a licensed host must declare one the key covers. |
| `wrapper`    | `udoc-node`, or `udoc-cli` / `udoc-server` / `udoc-mcp` when they are the embedder. Paired with its version so the two cannot disagree.                                     |
| `distinctId` | the host's, if it has one; none otherwise, and usage attributes to the domain.                                                                                              |

Free usage spends a permit per session opened, metered by client IP because a Node
host sends no browser `Origin`. A server opens a session for every upload and again
each time it reopens a kept document, so it reaches the free cap quickly; in practice
it runs licensed. The CLI and server read the key from
`UDOC_LICENSE` rather than a flag, so it stays out of the process list.
`UDOC_DISABLE_TELEMETRY` (`1` or `true`) asks for usage not to be reported,
which the engine honors only with a license; a value that isn't `1`, `true`,
`0` or `false` stops the command rather than reporting usage it was meant to
stop. Both read these through udoc-node's internal
`engineOptionsFromEnvironment`, so they read them alike.

Because the permit endpoint is production, no test starts a session by default. The
tests exercise the judgments above the engine instead: `udoc-node` drives a document
over a stand-in thread, `udoc-server` serves stand-in documents over real HTTP. One
opt-in test, `UDOC_LIVE_ENGINE=1`, opens, exports and saves a document for real — spending a
permit unless `UDOC_LICENSE` is set.

## The server keeps documents

`udoc-server` imports a document once and keeps it; every session after that is opened
over what it kept.

**What is kept.** Its original, its branches and its versions, and more once it is
edited ([Node Branches](node-branches.md)). Its original is the upload, byte for
byte, in the format it was imported as. Each version is a checkpoint, a udoc package,
a baseline. `v0`, on `main`, the branch an import makes, is what the upload became:
the upload is opened — the one open that mints the document's ids — and saved as a
flat baseline. Each version after it saves a branch's session as that branch's next
baseline (Core Save — Checkpoint), and a later session reopens a branch's latest, ids
and all (Core Editor — Bootstrap).
A udoc package is not an upload: its ids were minted by whatever imported it and it
has no original, so the server refuses a session the engine reports opened from one.
Only the open can tell, so the refusal has already spent a permit. Each branch's edit
log is every edit made on it: a package's own `crdt` entity, which opening applies,
but kept apart from the versions, since it is written on every edit and a version once
([Node Collaboration](node-collaboration.md#the-edit-log)). And the opaque parts edits
name — an inserted picture's image, whose content the log does not carry — each part
and blob kept for the document, every branch's, written once (Core Editor Opaque
Part). A part a version doesn't hold is read from the newest in its ancestry that
does: a later one holds it only if something showed it then, and an undo can show it
again.

A `DocumentStore` keeps each by id; `DirectoryDocumentStore` gives each document a
directory in `--data-dir`, holding `original.<format>`, `versions/v0.udoc` with its
record, and `branches/main/`, written aside and renamed into place together — so a
document is kept whole or not at all, and an id already kept is never overwritten.
Each later version is `versions/v<n>.udoc`, its record written first and its package
linked into place, so a version is kept once. A branch's edit log is
`branches/<branch>/crdt_delta.loro`, replaced whole on each write; the opaque parts are
`opaque-parts/<kinds>/<partId>` and `blobs/<key>`, each deflated; and a version a log
was [cut](node-log-cut.md) at says so in its record. An id reaches the store only once
the server has checked it is one it could have minted, so no id is ever a path.

**A session is a cache over it.** A request opens its branch's session from the store
when none is open, and every request arriving meanwhile shares that open, so a branch
opens once. It opens over the store, part by part as a browser streams it — `openRemote`
with a fetch the store answers, over the branch's head — so it loads the opaque
parts an edit added, and the original too, only while a save that writes over it runs. The session an upload was imported in
is closed once the document is kept: opened from the upload's bytes, it could load none. The session stays open while requests keep coming, and closes after the
session timeout (`--session-timeout`, default 5 minutes) or — past the session pool's
size (`--session-pool`, default 32) — least recently used first, but never while a
request is using it. Either close may cut the document's log first, which that document's
requests wait for. A session that closed, or whose engine died, is opened again by
the next request. So a document outlives the process, and once its requests finish
the process holds no more sessions than the pool's size.

Two costs follow from reopening. It spends a permit like any open, so a server that
closes sessions often reaches the free cap sooner still. And it composes again: the
pages a session had composed go with it.

Every setting is a flag, and can also be a key of the same name in a TOML file given
with `--config`: the flag overrides the file, the file the default. One vocabulary
serves both, and an unknown key or a value out of range is an error naming the file
and the key, never a silent default. The license stays in the environment, so the file
can be committed or baked into an image.

| request                                                                                                                                   | answer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /documents?format=` (the bytes)                                                                                                     | `201 { id }`, the document kept · a license refusal `503` with its code · unreadable `422`, `malformed` or `unsupported` · a udoc package `422 cannotImportPackage` · too large `413` · a `format` that isn't one `400`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `GET /documents/:id/original`                                                                                                             | the upload, byte for byte — read from the store, with no session opened                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `GET /documents/:id/layout/page-count`                                                                                                    | `{ pageCount }`, in the view the document opens in — a resource of its own, because the first ask composes the whole document                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `GET /documents/:id/layout/pages/:index.:format?scale=`                                                                                   | the composed page as a PNG, at `?scale=` pixels per point, or an SVG, sized in points, which takes none · no such page `404 notFound` · a scale for an SVG `400 invalidRequest`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `GET /documents/:id/layout/pages.pdf`                                                                                                     | the document exported as a PDF of its laid-out pages: a rendering, fixed and one-way, not the faithful copy `file.pdf` saves of a PDF · a spreadsheet's sheets `?sheets=0,2` names, every one if absent, a worksheet on paper as Excel's Page Layout view lays it out · a schedule on paper, its tasks beside their Gantt, or by `?view=resource` its resources, by `?view=taskUsage` or `?view=resourceUsage` the hours of work of either, by `?view=resourceHistogram` the resources' as bars, by `?view=networkDiagram` its tasks in boxes joined by their dependencies, or by `?view=calendar` its tasks as bars over the days of each month, on the paper `?paper=` names (`letter` if absent, `tabloid`, `a4`, `a3`) · a deck's slides, or by `?view=notesPage` its notes pages · a sheet, a `paper` or a `view` that isn't one `400` |
| `GET /documents/:id/package` · `…/package/:kinds/:partId` · `…/package/blobs/:key` · `…/package/crdt`                                     | `main`'s head's description, one part — its, an opaque part an edit brought, or one in its ancestry — one blob, its edit log — read from the store, with no session opened ([Node Streaming](node-streaming.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `GET /documents/:id/collaboration`, upgraded to a WebSocket                                                                               | edit the document with every other client connected to it ([Node Collaboration](node-collaboration.md)) · a refusal takes the upgrade and closes it with a code · without the upgrade `426 upgradeRequired`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `GET /documents/:id/file.:format?strategy=`                                                                                               | a copy saved in the document's session as `format` — one of its own (`pdf`, `pptx`, …) by `strategy`, `rewrite`, `delta` or `incremental`, if absent the one keeping the most of the original it can, or `udoc` for a package, which takes none (Core Save — Copy) · a format or strategy it can't be saved by `400 invalidRequest`, or a save not built `422 unsupported` · a strategy that isn't one, or one for `udoc`, `400`                                                                                                                                                                                                                                                                                                                                                                                                            |
| `POST /documents/:id/checkpoints`                                                                                                         | `201 { version }`, `main`'s session saved as the document's next version, kept as `main`'s head, no session reopened (Core Save — Checkpoint) · versions of one document taken in turn, whichever branch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET /documents/:id/checkpoints`                                                                                                          | `{ versions }`, `main`'s, oldest first. Versions are numbered across the document, and a log cut uses one up, so they have gaps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `GET /documents/:id/versions/:version/package`, and each route under it but `crdt` and `cuts`; `…/checkpoints/:version/…` too             | one version as it was: its description, with no `baselineFrontier`, then its parts, read from it or its ancestry, with no session opened. `openRemote` on this opens it read-only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `GET /documents/:id/versions/:version/file.:format?strategy=`                                                                             | a copy of that version, as `file.:format` saves one, in a session of its own, closed after, spending a permit like any open                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `POST /documents/:id/fill` (`{ data }`)                                                                                                   | `204`, the engine's `ApplyData` run on `main`'s session — a template filled, made an instance of itself, or an instance filled again — and merged as an editor's edit, so it reaches every client editing the document, and its log, before this answers · a document neither a template nor an instance `422 notAutomated` · a body that is no `{ data }` object `400 invalidRequest` · the server's license, or its permit, not entitling it to `automation` `403 notEntitled`                                                                                                                                                                                                                                                                                                                                                            |
| `POST /documents/:id/instances` (`{ data }`) · `POST …/versions/:version/instances`                                                       | `201 { id }`, a new document: the template as it is now — every edit its clients sent — or at that version, filled with `data` in a session of its own and kept as an upload is, its `v0` the filled instance, in the template's document format, a `potx`'s a `pptx`, a `dotx`'s a `docx`; the template stays as it is · a document that is no template `422 notATemplate` · not entitled to `automation` `403 notEntitled` · two sessions, the fill's and the import's, each spending a permit                                                                                                                                                                                                                                                                                                                                            |
| `GET /documents/:id/automation` · `GET …/versions/:version/automation`                                                                    | `{ automation, bindings }`, the document's automation part — a template's role and sample data, an instance's and the data it was filled with — and what its slides or its text bind, each `null` where it has none; a version's read in a session of its own                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `GET /documents/:id/branches` · `POST …/versions/:version/branches` · `DELETE …/branches/:branch` · `POST …/branches/:branch/merge?from=` | the document's branches; one started at a version, its id minted; one forgotten, its versions kept; one merged into another ([Node Branches](node-branches.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `/documents/:id/branches/:branch/…`                                                                                                       | each of `main`'s routes above, for that branch: its package, collaboration, copies, pages and versions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `GET /documents/:id/versions`                                                                                                             | `{ versions: [{ version, branch, parent? }] }`, every branch's, oldest first                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `DELETE /documents/:id`                                                                                                                   | `204`, what was kept forgotten, every branch's collaboration ended and its session closed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

The server doesn't listen: it answers the requests and upgrades its host hands it.
`handleRequest` and `handleUpgrade` take one whose path, beneath the `basePath`
it was built with, is one of its routes — for any method, so a `405` is still its
own — and return `false` for any other, untouched, for the host to answer. So an
embedder mounts it in a Node server of their own, beside their own routes and
WebSockets; the `udoc-server` command is one more host, whose HTTP server answers
the rest with a `404`.

The count and the page images sit under `layout`: they are composed pages, which the
layout owns, not parts of the model — a word-processing document's pages exist only
once composed. Pages count from 0 here and from 1 in the CLI: `udoc-node`'s range
error says only how many pages there are, and each host words the address in its own
numbering.

Streaming and co-editing hang on the same two pieces. Streaming a branch's parts
reads the store — its head's entries — and needs no session at all.
Co-editing it is a collaboration: its pooled session, held busy while any client is connected, so
neither idled out nor evicted. A session opened on an edited document merges its log,
so the layout and the saves show the edits.

## Status

**Built:** the three packages, for opening, counting, exporting pages and saving.
`udoc-node` opens a document on its own thread — detecting its format, or as the one
the host names, and saying whether it was a package — or opens a package a server
keeps, part by part ([Node Streaming](node-streaming.md)); counts the pages of its
primary plane — composing all of them, since a page is known only once composed —
exports one to PNG or SVG, exports the document to PDF, and saves it to one of its
own formats or as a udoc package; offers each session the host's own fonts, as
bytes or by URL, and the Google font catalog, and fills every font order a
composing call places — a `file:` URL read
from disk, anything else fetched, a Google family through css2, with the fulfiller the
browser host uses (Text Font System) — composing again until
none is left, so a page it exports is never drawn in a stand-in; keeps the font files
it downloads in one cache per `UDocNode`, least recently used dropped first past a byte
limit, which every session's worker asks before the network, so a second document naming
a family downloads none of it;
runs a command on it, `execute`, an edit as an editor's is, and reads a deck's
or a Word document's automation and bindings;
`udoc page-count` prints the count, `udoc render` writes one page to a PNG or an
SVG, both of the view the document opens in, `udoc export` writes the document as a
PDF of the pages it prints on, with `--sheets` counting from 1, `--view` and
`--paper` as the server's `?sheets=`, `?view=` and `?paper=`, and `udoc save` writes it
in the format its output's extension names;
`udoc-server`, listening on loopback by default or embedded in a host's own Node
server beneath a base path, asks its host whether each request may do what it asks
([Node Authorization](node-authorization.md)); keeps each upload as its original, its branches and
their versions, a directory per document; serves the original and each package
part by part from the store ([Node Streaming](node-streaming.md)); serves counts,
pages as PNGs or SVGs, the document exported as a PDF, copies and checkpoints from a
pool of sessions over what it keeps; fills a template from data, into a new document
of its own or in place, as an edit every client editing it gets, and reads a
document's automation; and lets
clients edit a document together, keeping its edit log ([Node Collaboration](node-collaboration.md)),
through the engine's sync calls, which `udoc-node` carries. The native CLI is
`udoc-debug`, and VRT replay picks whichever of the two names a replayed revision
has.

**Not built:**

- A host font from the CLI or the server. Neither takes a font file or a Google Fonts
  setting, so each offers only the package's fonts and the Google catalog.
- Planes past the first, export to other formats.
