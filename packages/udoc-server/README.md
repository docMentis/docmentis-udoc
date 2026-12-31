# @docmentis/udoc-server

**Self-hosted document infrastructure.**

[![npm version](https://img.shields.io/npm/v/@docmentis/udoc-server)](https://www.npmjs.com/package/@docmentis/udoc-server) [![npm downloads](https://img.shields.io/npm/dm/@docmentis/udoc-server)](https://www.npmjs.com/package/@docmentis/udoc-server) [![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue)](https://github.com/docMentis/docmentis-udoc)

Add document streaming, persistent storage, real-time collaboration, versioning, branching, and merging to your application. Keep documents on your own infrastructure, serve previews and PDFs over HTTP, and generate documents from data-driven templates.

Powered by the same high-fidelity Rust/WebAssembly document engine as the docMentis Viewer, Editor, Node.js package, and CLI. Run the Server as a standalone service or integrate it into an existing Node.js application.

**Open-source server. Free-to-use engine. Commercial applications included.**

[Product overview](https://www.docmentis.com/products/server) · [API reference](https://www.docmentis.com/docs/api/udoc-server) · [Supported formats](https://www.docmentis.com/docs/guide/supported-formats) · [Licensing](https://www.docmentis.com/licensing) · [GitHub](https://github.com/docMentis/docmentis-udoc)

## Why udoc-server?

- **Stream documents, not just rendered pages.** Clients load the document parts they need, while the Viewer and Editor continue rendering locally in the browser.
- **Persistent collaboration.** Synchronize document changes and user selections across connected editors, and reconcile edits made while disconnected.
- **Version and branch documents.** Checkpoint a shared document, create alternative revisions, and integrate changes from one branch into another.
- **Keep native files.** Retain the uploaded original and retrieve the current document in its supported native format, including collaborative edits.
- **Document processing over HTTP.** Generate previews, export PDFs, and populate templates without writing a separate document processing service.
- **Deploy on your terms.** Choose standalone or embedded deployment and integrate storage and access control with your application.

The Server is optional. Local document viewing and editing with the Viewer and Editor do not require a document processing server.

## How it fits

```text
 Browser                                  Your infrastructure
 +----------------------+                 +-------------------------------+
 | Viewer or Editor     |   HTTP: parts   | udoc-server (optional)        |
 |                      | <-------------- | package: document parts,      |
 | The engine lays out  |                 | read from the store           |
 | and renders every    |                 |                               |
 | page here.           |   WebSocket:    | collaboration: live edits     |
 |                      | <-------------> | and presence, kept as         |
 +----------------------+ edits, presence | edit logs                     |
                                          |                               |
 Your backend or scripts                  | pages, copies, templates:     |
 +----------------------+                 | engine sessions on the server |
 | Pages, PDF, copies,  |       HTTP      |                               |
 | template data        | --------------> | DocumentStore: originals,     |
 +----------------------+                 | versions, branches, edit logs |
                                          +-------------------------------+
```

The Viewer and Editor lay out and render every page themselves: the Server sends them the document's parts and carries their collaboration. Its own page rendering, PDF export, copies, and template filling are for your backend and scripts, and viewing never depends on them.

## Quick start

Install and start the service:

```bash
npm install -g @docmentis/udoc-server
udoc-server --port 8080 --data-dir ./udoc-data
```

It listens on `127.0.0.1` and keeps documents in `./udoc-data`. In another terminal, import a Word document. The server answers `{"id":"…"}`; this reads the id with [jq](https://jqlang.org/):

```bash
SERVER=http://localhost:8080
ID=$(curl -sS --fail-with-body --data-binary @report.docx "$SERVER/documents" | jq -r .id)
```

Use the document ID in the following requests:

```bash
curl --fail --output preview.png \
  "$SERVER/documents/$ID/layout/pages/0.png?scale=2"
curl --fail --output report.pdf \
  "$SERVER/documents/$ID/layout/pages.pdf"
curl --fail "$SERVER/documents/$ID/layout/page-count"
```

This is a local development example, not a secured production deployment. Do not expose the service to untrusted clients without application-level authorization and appropriate network protections.

## Requirements

- Node.js 22.18 or later. There are no native add-ons: the engine is WebAssembly, and each open document runs on a worker thread of its own.
- In free mode, network access to `www.docmentis.com`. The engine activates online for each session the server opens, such as for an import, a document reopened after its session closed, a merge, a template instance, or a copy of a past version.
- Network access to Google Fonts for a font a document uses but doesn't embed, unless an embedded server turns it off (see [Licensing](#licensing)).

## Stream documents to the browser

Install the Editor in your web application:

```bash
npm install @docmentis/udoc-editor
```

```html
<div id="editor" style="height: 600px"></div>
```

```javascript
import { UDocEditor } from "@docmentis/udoc-editor";

const editor = await UDocEditor.create(document.getElementById("editor"));
const id = "YOUR_DOCUMENT_ID";
// Assume your application exposes the Server routes at the same origin.
const resource = `${window.location.origin}/documents/${id}`;
await editor.openRemote(`${resource}/package`);
```

Rather than transfer the entire source file up front, a remote document session requests document data as needed: the engine fetches each part the first time it needs it, and the Server reads it from its store without opening a session of its own. The engine in the browser still performs layout and rendering. The Viewer can also open remote packages, with the same `openRemote`.

- A branch's package is `…/documents/:id/branches/:branch/package`.
- One version as it was saved is `…/documents/:id/checkpoints/:version/package`, which the Viewer and Editor open read-only.
- `GET …/documents/:id/file.docx` gives the document in its native format, with every edit in it (see [Render and retrieve documents over HTTP](#render-and-retrieve-documents-over-http)).

## Real-time and offline collaboration

After opening a shared document, connect the Editor to its collaboration resource:

```javascript
editor.joinRemoteCollaboration(`${resource}/collaboration`, "Alex");
```

Multiple editors connected to the same document or branch exchange edits and presence information over WebSockets: each one's selection, name, and pointer. The Server merges each edit into the document's session on the server, sends it to the other editors, and keeps it in the branch's edit log, so the document holds every edit when it is reopened later or after a server restart.

The underlying conflict-free replicated data type (CRDT) model supports synchronization of concurrent changes, including changes accumulated while a client is disconnected: when an editor rejoins, each side sends the edits the other lacks. Concurrent changes combine by the CRDT's rules, so where two people set the same value, the later write is kept. A lost server connection is retried automatically, after 1 second, then at growing intervals of up to 30 seconds. `pauseCollaboration()` and `resumeCollaboration()` leave and rejoin on purpose.

The Server is one way to collaborate. The Editor can also share a document between editors in the same page through a local collaboration service, or between peers over your own transport with the engine's synchronization APIs; see the [Editor's collaboration options](https://github.com/docMentis/docmentis-udoc/tree/main/packages/udoc-editor#real-time-and-offline-collaboration).

This makes it possible to build collaborative review portals, proposal authoring tools, document approval workflows, and multi-user editing experiences without maintaining a separate document synchronization implementation.

Your application remains responsible for user identity and access policies. A collaborator's display name is not authentication: the Server asks your [`authorize`](#authorize-requests) whether a connection may join, and lets every one in without it.

## Versions, branches, and merging

Importing creates version `0` on the `main` branch. A checkpoint saves a branch's current state as the document's next version. Versions are numbered across the whole document, so a branch's numbers can have gaps. A branch can start at any saved version, and the Server mints its id. Collaborators can edit branches independently, through each branch's own package and collaboration resources, and integrate their changes when ready.

```text
main      v0 ---- v1 ---- (more edits) -----------> merged state
                   \                                    ^
branch              +---- review edits ---- merge ------+
```

Useful endpoints (paths shown relative to the server's base path):

| Method | Path                                                 | Purpose                                                                    |
| ------ | ---------------------------------------------------- | -------------------------------------------------------------------------- |
| POST   | `/documents/:id/checkpoints`                         | Checkpoint the current main branch: `{"version": n}`                       |
| POST   | `/documents/:id/branches/:branch/versions`           | Checkpoint a branch                                                        |
| GET    | `/documents/:id/versions`                            | List versions across branches: `{"versions": [{version, branch, parent}]}` |
| GET    | `/documents/:id/branches`                            | List branches: `{"branches": [{branch, base}]}`                            |
| POST   | `/documents/:id/versions/:version/branches`          | Create a branch from a version: `{"branch": id}`                           |
| POST   | `/documents/:id/branches/:branch/merge?from=:source` | Merge a source branch into a target branch                                 |
| DELETE | `/documents/:id/branches/:branch`                    | Delete a branch and its edit log; its versions stay                        |

For example, checkpoint `main`, start a branch at that version, and later merge the branch's changes back into `main`:

```bash
VERSION=$(curl -sS --fail-with-body -X POST "$SERVER/documents/$ID/checkpoints" | jq -r .version)
BRANCH=$(curl -sS --fail-with-body -X POST \
  "$SERVER/documents/$ID/versions/$VERSION/branches" | jq -r .branch)

# Editors open and join the branch at
#   $SERVER/documents/$ID/branches/$BRANCH/package and …/collaboration

curl -sS --fail-with-body -X POST \
  "$SERVER/documents/$ID/branches/main/merge?from=$BRANCH"
```

Branch-specific package and collaboration resources live under `/documents/:id/branches/:branch/`, beside the branch's pages, copies, and template routes. The unqualified document routes refer to `main`.

A merge brings the target branch the source's edits it lacks, as an editor's edits arrive: its connected editors receive them, and its edit log keeps them. It creates no version, so checkpoint afterwards to keep the merged state as one. It takes every edit the source holds, comments and content changes alike, and a comment lands where the content it's on has moved to. Merging the same branch again brings only what is new, except where its edits had to be moved past a compacted edit log, when a second merge is refused with `409 cannotMergeAgain`.

Merging document edits is distinct from approving their business meaning: a merge doesn't decide whose change is right. Build review and approval rules in your application as needed.

## Render and retrieve documents over HTTP

| Method | Path                                         | Purpose                                            |
| ------ | -------------------------------------------- | -------------------------------------------------- |
| POST   | `/documents`                                 | Import a source document: `{"id": …}`              |
| GET    | `/documents/:id/original`                    | The uploaded file, byte for byte                   |
| GET    | `/documents/:id/package`                     | The package `openRemote` streams                   |
| GET    | `/documents/:id/layout/page-count`           | The page count: `{"pageCount": n}`                 |
| GET    | `/documents/:id/layout/pages/0.png?scale=2`  | Render the first page as PNG                       |
| GET    | `/documents/:id/layout/pages/0.svg`          | Render the first page as SVG                       |
| GET    | `/documents/:id/layout/pages.pdf`            | Export the printed pages to PDF                    |
| GET    | `/documents/:id/file.docx`                   | Save a compatible native-format copy               |
| GET    | `/documents/:id/versions/:version/file.docx` | Save a copy of one version                         |
| DELETE | `/documents/:id`                             | Delete the document, its versions and its branches |

Page indexes in the HTTP rendering routes are zero-based. A PNG's `?scale=` is output pixels per point (`1` is 72 DPI); an SVG is sized in points and takes none. The page count and page images are of the view the document opens in: a workbook's is the sheet it was saved on, a worksheet's grid being one page, a project schedule's is its task table, and a Markdown, HTML, text or email file's is one page as tall as its text.

`pages.pdf` holds the pages the document prints on. A workbook prints every sheet, or those `?sheets=` names by zero-based index, as `?sheets=0,2`. A project schedule prints its task table beside its Gantt chart, on landscape US Letter or the paper `?paper=` names: `letter`, `tabloid`, `a4` or `a3`. With `?view=resource`, it prints its resources in place of its tasks; with `?view=taskUsage`, its tasks and the resources on each beside their hours of work over time; with `?view=resourceUsage`, its resources and their tasks beside theirs; with `?view=resourceHistogram`, its resources beside bars of their hours, against what each can do; with `?view=networkDiagram`, its tasks in boxes joined by their dependencies; and with `?view=calendar`, its tasks as bars over the days of each month. A presentation prints its slides, or with `?view=notesPage` a page for each slide with its notes under it.

Choose the native output format appropriate to the source document; the native save route is not an arbitrary format converter. `file.:format` saves in a format of the document's own type: a Word document as `.docx`, `.md`, `.html` or another Word format, a deck in a PowerPoint format, a workbook as `.xlsx` or `.csv`, a PDF as `.pdf`, and a schedule as its own file, by its format's name (`file.mpp`, `file.mspdi`, `file.xer` or `file.pmxml`). `file.pdf` of a Word document is refused with `400`; `layout/pages.pdf` exports it instead. `?strategy=rewrite`, `delta` or `incremental` chooses how much of the original file the copy keeps, by default as much as it can, and `file.udoc` gives the internal package. A copy of a signed PDF keeps its signatures by default; one that would lose them, such as by `?strategy=rewrite`, is refused with `409 signaturesWouldBreak` unless the request adds `?breakSignatures=true`.

For a Word document with collaborative edits, retrieve the current native file:

```bash
curl --fail --output revised.docx "$SERVER/documents/$ID/file.docx"
```

Importing detects the format from the file's bytes. Send `?format=csv` (or `tsv`, `psv`, `txt`, `md`, `eml`) for a format that has no signature, and `?format=template`, `nmbtemplate` or `kth` for a Pages or Numbers template or a Keynote theme, which otherwise imports as the app's document. Send a password-protected document's password, percent-encoded, in an `X-UDoc-Password` header; the password isn't kept. A failure answers JSON, `{"error": code, "message": …}`, with an HTTP status. See the [Server API reference](https://www.docmentis.com/docs/api/udoc-server) for the embedding API.

## Generate documents from templates

Author reusable Word or PowerPoint templates in the Editor and use the Server to apply structured data. Templates can contain variables, repeated content, conditions, and choices. `GET /documents/:id/automation` returns a template's sample data and the schema its bindings make, for building a form or checking data.

For a template containing a `customer` binding, imported as `$TEMPLATE`, create a new document from data and download it:

```bash
NEW=$(curl -sS --fail-with-body -X POST \
  -H 'Content-Type: application/json' \
  --data '{"data":{"customer":"Example Company"}}' \
  "$SERVER/documents/$TEMPLATE/instances" | jq -r .id)
curl --fail --output proposal.docx "$SERVER/documents/$NEW/file.docx"
```

The instance is a new document with a history of its own, in the template's document format: a `.dotx` template makes a `.docx`, a `.potx` a `.pptx`. The template stays as it is. Data the template doesn't bind isn't refused, so check it against the schema `GET /documents/:id/automation` returns. `POST /documents/:id/versions/:version/instances` fills a saved version of the template instead.

Use `POST /documents/:id/fill` with the same data structure to populate an existing shared template in place, rather than create a separate instance. The template becomes an instance of itself, filling it again replaces the data, and the change reaches every connected editor. This changes the existing document; use a new instance when the template must remain reusable. `instances` refuses a document that isn't a template, and `fill` one that is neither a template nor an instance, with `422`.

Typical uses include proposals, contracts, presentations, personalized reports, and other document-generation workflows.

## Integrate with your Node.js application

The Server can also be used as a library:

```bash
npm install @docmentis/udoc-server
```

```javascript
import { createServer } from "node:http";
import { createUDocServer, DirectoryDocumentStore } from "@docmentis/udoc-server";

const udoc = createUDocServer({
    store: new DirectoryDocumentStore("./udoc-data"),
});

const server = createServer((req, res) => {
    if (!udoc.handleRequest(req, res)) {
        res.writeHead(404).end();
    }
});

server.on("upgrade", (req, socket, head) => {
    if (!udoc.handleUpgrade(req, socket, head)) socket.destroy();
});

server.listen(8080, "127.0.0.1");

process.once("SIGTERM", async () => {
    server.close();
    await udoc.close();
});
```

This minimal loopback-only example illustrates the HTTP and WebSocket integration points. `handleRequest` and `handleUpgrade` return `false`, leaving the request untouched, for a path that isn't one of the Server's routes, so they sit beside your own. In a real application, pass [`authorize`](#authorize-requests) too. Call `await udoc.close()` during graceful shutdown to finish collaboration persistence and release document sessions, and close the host HTTP server separately.

| Option                                                                   | Default   | Purpose                                                                           |
| ------------------------------------------------------------------------ | --------- | --------------------------------------------------------------------------------- |
| `store`                                                                  | required  | Where documents are kept: a `DirectoryDocumentStore`, or your own `DocumentStore` |
| `authorize`                                                              |           | Whether a request may do what it asks (see [below](#authorize-requests))          |
| `basePath`                                                               | `""`      | The path the routes sit beneath: `"/udoc"` serves `/udoc/documents/…`             |
| `maxUploadBytes`                                                         | 256 MiB   | The largest document accepted; a larger one is refused with `413`                 |
| `sessionTimeoutMs`                                                       | 5 minutes | How long a document's session stays open with no request for it                   |
| `sessionPool`                                                            | 32        | How many sessions stay open once their requests finish                            |
| `cutMinSavedBytes`                                                       | 128 KiB   | The smallest saving worth compacting an edit log for                              |
| `license`, `domain`, `disableTelemetry`, `enableGoogleFonts`, `fonts`, … |           | The engine's options, as `UDocNode.create` takes them                             |

### Authorize requests

The Server keeps no users. Before it does anything a request asks, HTTP or WebSocket, it asks your `authorize` whether the request may:

```javascript
const udoc = createUDocServer({
    store: new DirectoryDocumentStore("./udoc-data"),
    async authorize(access, request) {
        const user = await userOf(request); // your session cookie, say
        if (!user) return { effect: "deny", code: "unauthenticated" };
        switch (access.action) {
            case "read":
                return (await mayRead(user, access.document))
                    ? { effect: "allow" }
                    : { effect: "deny", code: "notFound" };
            case "edit":
                return (await mayEdit(user, access.document))
                    ? { effect: "allow" }
                    : { effect: "deny", code: "forbidden" };
            default:
                return { effect: "deny", code: "forbidden" };
        }
    },
});
```

| `access.action` | Asks to                                                                                            | Names                                                          |
| --------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `create`        | Keep a new document, or start a branch of `document`                                               | `document`, for a branch                                       |
| `read`          | Read a branch as it is now, a version as it was, or the document's original, branches and versions | `document`, and `branch` or `version`, or neither for the last |
| `edit`          | Change a branch, save a version of it, or join its collaboration                                   | `document`, `branch`                                           |
| `delete`        | Delete the document, or a branch of it                                                             | `document`, and `branch` for a branch                          |

- A request that does two things asks twice: a merge reads its source and edits its target, and filling a template into a new document reads the one and creates the other.
- `branch` is `"main"` where the path doesn't name one. Reading a branch gives its edit history, what was deleted included; reading a version doesn't.
- A denial answers `401`, `403` or `404` by its `code`, and closes a collaboration with `4004`, `4005` or `4000`, after which the Editor doesn't rejoin.
- Any other answer, and an `authorize` that throws, is logged and refused with `500`. A key the Server doesn't know is refused too, so a limit a later release adds is never ignored by an earlier one.
- It is asked on every request, and opening a document makes many, so keep it quick. A collaboration is asked for once, when a client joins, so access you take away lasts until the client's connection ends.
- The Viewer and the Editor send your cookies to a Server on the page's own origin, and have no option to send a header. Browsers let any site open a WebSocket to yours, so make a session cookie `SameSite`, or check `request.headers.origin`.

### Run the standalone service

The standalone service takes no `authorize`, and knows no users: it allows whatever reaches it, except a write from a web page of another origin. Any page open in a browser that reaches the service could otherwise upload to it, or join a document whose id it knows. An upload, an edit or a join whose `Origin` isn't the service's own is refused, with `403` or the close code `4005`, and logged; a client that isn't a browser sends no `Origin`.

Its own origin is the one the request's `Host` header names. Behind a proxy that changes that header, as nginx does by default, have the proxy pass it on (`proxy_set_header Host $http_host;`) or give `--origin`.

The standalone executable accepts command-line configuration and a TOML configuration file, whose keys are the flags' names:

| Flag                    | TOML key          | Default       | Purpose                                                                      |
| ----------------------- | ----------------- | ------------- | ---------------------------------------------------------------------------- |
| `-p`, `--port <n>`      | `port`            | `8080`        | The port to listen on                                                        |
| `--host <address>`      | `host`            | `127.0.0.1`   | The address to bind                                                          |
| `--origin <origin>`     | `origin`          | `Host`'s      | The origin browsers reach the service at, such as `https://docs.example.com` |
| `--data-dir <path>`     | `data-dir`        | `./udoc-data` | Where documents are kept; in a TOML file, relative to the file               |
| `--session-timeout <s>` | `session-timeout` | `300`         | Seconds a document's session stays open with no request                      |
| `--session-pool <n>`    | `session-pool`    | `32`          | How many sessions stay open once their requests finish                       |
| `--config <path>`       |                   |               | The TOML file; a flag given as well overrides its key                        |

```toml
host = "127.0.0.1"
port = 8080
data-dir = "udoc-data"
session-timeout = 300
session-pool = 32
```

Run it with `udoc-server --config udoc-server.toml`. The package includes this file, with comments, as `config.example.toml`. An unknown key is an error, never a silent default. The license comes from the environment, never the file, and the upload limit, base path, and fonts are set only when embedding. See `udoc-server --help` and the [Server API reference](https://www.docmentis.com/docs/api/udoc-server) for the configuration appropriate to your installed release.

## Storage, deployment, and upgrades

The built-in `DirectoryDocumentStore` stores documents in a directory, one per document, each written whole or not at all. The `DocumentStore` interface allows an embedding application to implement its own persistence backend. Stored document state includes the original upload, checkpoint packages, branches and edit logs, and the images and other parts edits added.

The Server opens an engine session over a document's branch when a request needs one, and keeps it while requests continue. It closes the session after the session timeout, or when the pool is full, least recently used first, but never while a request uses it or an editor is connected; the next request reopens it from the store. When an idle session closes, the Server may compact the branch's edit log: it saves a version at that point and drops the earlier history from the log, which the kept versions still hold, so later opens use less memory.

For deployment, configure upload limits, session pooling and idle timeouts as appropriate. Authorize each request by document with [`authorize`](#authorize-requests), use TLS for remote clients, and plan storage capacity, backups and resource limits. The Server has no authentication or tenant isolation of its own. Do not assume that a shared filesystem alone provides a coordinated multi-instance deployment: each process holds its own sessions and collaborations.

**Important:** The internal `.udoc` package format is still in beta. Saved checkpoint packages and branches may not be compatible with newer releases. Pin versions, test upgrades against copies of your data, and preserve important document states in their native formats with `file.docx` or the document's own format. Do not use internal packages as the sole long-term archival representation of your documents.

## Supported formats

The Server processes the 60+ native document formats of the shared document engine: PDF; Word, PowerPoint, and Excel documents, their 97–2003 binary files included; RTF; OpenDocument text documents, spreadsheets, presentations, and drawings; Pages documents, Numbers spreadsheets, and Keynote presentations; compatible text and tabular formats; email; images; and Microsoft Project and Primavera P6 schedules, which open view only. Office 97–2003, RTF, OpenDocument, and iWork files save in the matching modern Office format. Support for opening, rendering, editing and saving differs by format.

Browser-only video, audio, web and custom viewer extensions are not server-side document formats. See the [supported formats guide](https://www.docmentis.com/docs/guide/supported-formats) for details.

## Licensing

The Server package is open source under your choice of MIT or Apache-2.0. It uses [`@docmentis/udoc-wasm`](https://www.npmjs.com/package/@docmentis/udoc-wasm), a proprietary, free-to-use document engine.

Every available engine capability can be used for free in production and commercial applications, subject to the free-use terms. Free mode needs an internet connection. Each time a document opens, the engine activates automatically with a free permit from docMentis and reports usage. No document content is sent. The Server itself has no docMentis branding requirement.

|                     | Free mode                                 | Commercial engine license        |
| ------------------- | ----------------------------------------- | -------------------------------- |
| Engine capabilities | Every feature                             | Based on selected tier           |
| Engine activation   | Online, for each session the Server opens | Offline, with a license key      |
| Usage reporting     | Required                                  | On by default; can be turned off |
| License scope       | Free-use terms                            | Agreed deployment scope          |

Commercial licensing applies to capabilities, not individual packages. The Complete tier includes real-time collaboration, versioning, branching, merging, and document automation. A single commercial engine license can cover multiple docMentis products within its agreed scope.

### Configure a commercial license

For the standalone service, set the license in the environment:

```bash
export UDOC_LICENSE='YOUR-LICENSE-KEY'
export UDOC_DOMAIN='your-licensed-domain.example'
export UDOC_DISABLE_TELEMETRY=1  # optional: stop usage reporting

udoc-server --port 8080 --data-dir ./udoc-data
```

When embedding, pass it as options:

```javascript
const udoc = createUDocServer({
    store: new DirectoryDocumentStore("./udoc-data"),
    license: process.env.UDOC_LICENSE,
    domain: "your-licensed-domain.example",
    disableTelemetry: true, // optional: stop usage reporting
});
```

Usage reporting is enabled by default, including with a commercial license. It stops only when configured to: `UDOC_DISABLE_TELEMETRY=1` (or `true`) for the standalone service, `disableTelemetry: true` when embedding. Either is honored only with a valid license, and ignored in free mode.

Offline license validation does not remove networking needed for remote collaboration, font retrieval, or other application services. With a license, the Server needs no connection to docMentis: a usage report that can't be sent doesn't fail a request. A font a document uses but doesn't embed is fetched from Google Fonts, and drawn in a substitute without network access. An embedded server can turn that off with `enableGoogleFonts: false` and supply its own fonts with `fonts`; the standalone service has no such setting. Browsers still reach your Server for streaming and collaboration, as for any web service.

[Compare licenses](https://www.docmentis.com/licensing) · [Contact licensing](mailto:licensing@docmentis.com)

## Part of the docMentis ecosystem

| Package                                                                        | Purpose                                   |
| ------------------------------------------------------------------------------ | ----------------------------------------- |
| [@docmentis/udoc-viewer](https://www.npmjs.com/package/@docmentis/udoc-viewer) | View, present and interact with documents |
| [@docmentis/udoc-editor](https://www.npmjs.com/package/@docmentis/udoc-editor) | Edit, review and collaborate              |
| [@docmentis/udoc-node](https://www.npmjs.com/package/@docmentis/udoc-node)     | Process documents through Node.js APIs    |
| [@docmentis/udoc-cli](https://www.npmjs.com/package/@docmentis/udoc-cli)       | Automate document processing in scripts   |
| **@docmentis/udoc-server**                                                     | Stream, store and synchronize documents   |

Use Node for programmatic processing of individual documents; use Server when applications need shared document state and remote access.

## Documentation and support

- [Server product overview](https://www.docmentis.com/products/server)
- [Server API reference](https://www.docmentis.com/docs/api/udoc-server)
- [Editor API reference](https://www.docmentis.com/docs/api/udoc-editor)
- [Documentation](https://www.docmentis.com/docs)
- [Changelog](https://github.com/docMentis/docmentis-udoc/blob/main/CHANGELOG.md)
- [Report an issue](https://github.com/docMentis/docmentis-udoc/issues)

If docMentis is useful to your project, consider starring the [repository](https://github.com/docMentis/docmentis-udoc).
