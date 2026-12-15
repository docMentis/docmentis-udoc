# Tools MCP

How an agent outside docMentis reaches udoc-tools: an MCP server that opens a
document and offers its tools, and an MCP App that shows the document in the
chat as the agent works on it. What the tools give is in
[Tools Inspection](tools-inspection.md), and how they answer on a live
document in [Tools Live Document](tools-live-document.md).

Status: the stdio server is built, step 1 of the [order](#order), and
[udoc-ui's two fixes](#fixes-in-udoc-ui). The app and the remote handler are
proposed. The MCP App's sandbox was measured in Claude Desktop, VS Code and
ChatGPT on 2026-12-10, with a probe kept outside the repo;
[The hosts' sandboxes](#the-hosts-sandboxes) gives what it found.

## The package

`@docmentis/udoc-mcp` holds the server and its app:

- `src/server/` builds with tsc for Node, on udoc-node and the MCP TypeScript
  SDK v2 (`@modelcontextprotocol/server`, on zod 4 as udoc-tools is). It
  imports udoc-node, never the app.
- `src/app/` builds with Vite into one `dist/app.html`, on udoc-viewer and
  `@modelcontextprotocol/ext-apps`. It imports udoc-viewer, never udoc-node.
  `eslint.config.mjs` holds both lines, as it holds udoc-ui's.
- A `udoc-mcp` bin serves stdio, for Claude Code, Claude Desktop, Cursor and
  VS Code. The SDK's fetch-style handler is to be exported for an HTTP host to
  mount.

One package, because the app is nothing without its server: the host reads
it from the server's `resources/read`, never from npm, and it works only
through that server's app-only tools. Together, how the two talk stays
private, and the app a host shows is always the running server's. It splits
only if something else comes to need the app.

## The server

`UDocSession.listTools` and `callTool` run udoc-tools in Node, in dedicated
mode. The server holds the open documents (`documents.ts`) and gives them to
MCP (`server.ts`). The engine needs nothing new.

It speaks both protocols clients do: 2025-11-25, which connects with
`initialize`, and 2026-07-28, which has no handshake and no session. The SDK
picks by how the client opens.

### A fixed list of tools

The first design gave a connection one document and changed the list to that
document's tools as it opened. MCP's 2026-07-28 revision rules it out:

- `tools/list` "MUST NOT vary per-connection or as a side effect of other
  requests on the connection".
- State that spans calls "MUST be referenced by an explicit identifier the
  client passes on each request".

Nor can the list hold every type's tools. On 2026-12-15 that was:

| Doc type      | Tools | Names, descriptions and inputs | With output schemas |
| ------------- | ----- | ------------------------------ | ------------------- |
| Presentation  | 116   | 197 KB                         | 1.6 MB              |
| Word document | 119   | 291 KB                         | 2.0 MB              |
| Workbook      | 33    | 40 KB                          | 104 KB              |
| PDF           | 45    | 61 KB                          | 154 KB              |
| Image         | 15    | 12 KB                          | 32 KB               |

328 in all, 600 KB, with 91 names that take a different input in each type.
VS Code takes 128 tools in a request, and only some clients search a long list
rather than load it.

So the list is ten tools, 8 KB, the same always, and the document's tools are
reached through three of them:

- `open_document` gives a `document` handle and the names of the document's
  tools, those that read apart from those that edit.
- `describe_tools` gives the description and the input of the tools asked for.
- `read_document` and `edit_document` run one, by its name.

Two to run them, not one: `read_document` refuses a tool that edits, so a
client can let it through on its `readOnlyHint` and still ask before an edit.

The costs: a call more before a tool is first used, and the client's own
checks don't see a tool's schema. udoc-tools checks every input itself, and
the refusal says what was wrong and gives the schema. Agents guess at an input
though they're told not to: in 12 test tasks, 5 of the 10 calls that failed
were refused for it. A schema is 2 KB or less for most tools, and 9 KB at most.

Every other tool takes the handle, so several documents are open at once. A
handle is random, so one from before the server started again names nothing,
rather than another document.

### Host tools

What udoc-tools leaves to its host: `open_document`, `create_document`,
`list_documents`, `save_document`, `export_document`, `close_document`, and
`read_guide`, for the guides `listGuides` names. A tool, not MCP resources, as most clients
don't let a model read a resource on its own.

`save_document` is Save and Save As: given a `path`, the document's file is
that one from then on. `export_document` writes a PDF, or a page as a PNG or
an SVG.

`list_documents` is for an agent that has lost a handle, as when its client
compacts a long conversation. A document with a file it could open again, but
a new one not saved yet has nothing else to be found by. A remote handler
lists only the caller's own.

`create_document` opens a blank file the package ships, `assets/blank.*`, made
by `scripts/blank-files.mjs`: a Word document with the usual styles, a
widescreen deck with the usual layouts and no slides, a workbook of one sheet.

### A person's files

The agent has no one to ask "replace it?", so the server refuses, and says
what to do about it:

- a save or an export over a file that's there already, without `overwrite`;
- a save back to a file that has changed since it was opened, without
  `overwrite`;
- a close with unsaved edits, without `discard`.

Whether there are unsaved edits comes from the `version` every tool's answer
carries, against the one last saved. A file open already opens as the same
document, so an agent that lost its handle doesn't get a second copy without
its edits. A write goes to a file beside the target and takes its place.

The server reads and writes wherever the person can. MCP's roots, which would
have said where an agent may, are deprecated.

A picture comes in by its path too. A model can't write out a photo's base64,
so insert_picture, insert_objects and set_slide_background take
`picture: { path }` beside `{ data }`. A tool runs in the session's worker and
reads no files: it asks `ToolContext.readFile`, which the server gives
udoc-node with each call, and which takes a path as `open_document` does. A
host that gives none, such as a browser or a server open to others, has the
tool answer that files can't be read there.

### Briefing

`agentBriefing(docType)` needs a type, but MCP's `instructions` go out before
any document is open, and a client may cut them short (Claude Code, at 4,096
characters) or not show them. So `instructions` say only how to begin, and
`open_document` gives the whole briefing, 4 to 7 KB, then how the tools are
called here. `briefing: false` leaves it and the names out, for another
document of a type the agent has been briefed on.

`agentBriefing`'s `files` says the host opens and saves documents, so the
briefing doesn't say the agent can't.

### The name

A client shows a server, and names its tools, by what the person called it as
they set it up, which is what the setup instructions say: `docMentis`, not
`docmentis`, which reads as a misspelling of "documentis". The server gives the
same name. `udoc`, the CLI's, is easier to type, so `instructions` say it means
the server too. Otherwise an agent asked to "use udoc" may look for the command.

Claude Code puts that name before each tool's, `mcp__docMentis__read_document`,
and the briefing can only say `read_document`. Agents called the bare name, or
a document's tool under the prefix, `mcp__docMentis__find_text`, neither of
which the client has. So `instructions` and what follows the briefing say that
the tools may have longer names, and that a document's are none of them.

### The handle

A handle, `doc_1a2b3c4d5e`, looks like something the file might say: an agent
asked for a document's number gave it. So the agent is told it is for the tools
alone, and to name a document to the person by its file or its title.

### Results

- Text and image blocks go as they are.
- A `source` block has no MCP counterpart, so there are none: `toolContent`'s
  `sources: false` keeps each text in the JSON.
- No tool gives an `outputSchema` or `structuredContent`, which would repeat
  every answer, a picture's base64 included.
- A `ToolError` or a `UDocError` is a result with `isError: true`, its message
  the text.

### Context and licensing

- `agentName`, which the agent's comments are signed with, is the client's
  title or name, from the request since 2026-07-28 and from `initialize`
  before. `fileName` is the document's file's.
- The license comes from `UDOC_LICENSE` and `UDOC_DOMAIN` in the `env` of the
  client's MCP config, read as the CLI reads them
  ([Node Hosts](node-hosts.md#licensing-from-node)).
- The engine is compiled at the first open: a client starts every server it
  has, and most conversations open no document.

### Remote

udoc-server has no authentication of its own, and the connectors of claude.ai
and ChatGPT expect OAuth. So an embedder mounts the handler behind its own
gate, as shockwave mounts udoc-server behind its tenant's; there's no open
`/mcp` route. Remotely the agent's edits go into the document's edit log, and
anyone with the editor open watches them land. There a handle is a name, not a
permission: each call checks that its caller may use the document it names.

## The app

An [MCP App](https://github.com/modelcontextprotocol/ext-apps) is a `ui://`
resource of HTML, `text/html;profile=mcp-app`, that a tool names in
`_meta.ui.resourceUri`. The host shows it in a sandboxed iframe beside the
tool's result, and it talks to the host and the server over `postMessage`.
A client without MCP Apps ignores `_meta.ui`.

The app is udoc-viewer, showing the document the agent works on:

- `open_document`, `create_document` and `edit_document` name it, so the person
  sees what changed.
- What the person selects goes to the model through
  `ui/update-model-context`: the "this" that `get_editor_state` gives.
- Locally, the document reaches the app through app-only tools
  (`visibility: ["app"]`), and each edit as a patch since the app's version,
  so the app follows the agent as it follows a collaborator. Claude limits
  an app's tool call to 45 seconds and 100,000 characters, so a large
  document takes many calls.
- Remotely, the app streams the document from udoc-server and joins its
  collaboration ([Node Streaming](node-streaming.md),
  [Node Collaboration](node-collaboration.md)).
- The app is 3.7 MB of HTML, the viewer and its worker's code. The engine,
  43 MB, loads from jsDelivr.

### The hosts' sandboxes

The engine asks two things of the iframe's Content Security Policy that a
server can't: compiling WebAssembly (`'wasm-unsafe-eval'` or `'unsafe-eval'`
in `script-src`) and starting its `blob:` render worker (`worker-src`, which
falls back to `script-src`). `_meta.ui.csp` lists only domains
(`connectDomains`, `resourceDomains`, `frameDomains`, `baseUriDomains`), and
the spec's default policy, `script-src 'self' 'unsafe-inline'` with no
network, allows neither.

The hosts are looser than the spec. Measured with the published 0.9.0 viewer
opening a one-page PDF:

| Host           | WebAssembly | `blob:` worker    | Viewer                                   | App's origin                                                 |
| -------------- | ----------- | ----------------- | ---------------------------------------- | ------------------------------------------------------------ |
| Claude Desktop | yes         | yes               | opened in 1–3 s                          | `https://{hash}.claudemcpcontent.com`                        |
| VS Code 1.149  | yes         | if `blob:` listed | opened in 4 s with `blob:`, hung without | `vscode-webview://{id}`                                      |
| ChatGPT web    | yes         | yes               | opened in 0.7–1.5 s                      | `https://mcp-endpoint-{hash}.web-sandbox.oaiusercontent.com` |
| spec default   | no          | no                | blocked                                  |                                                              |

- **Claude** put `'unsafe-eval'`, `blob:` and `data:` in `script-src`, set
  `worker-src 'self' blob:`, and added the declared domains. The app loads from a URL marked `stable-origin=true`, and every app in a
  conversation got the same host. Claude's docs give a fixed `_meta.ui.domain`
  to remote servers only.
- **VS Code** applied `script-src 'self' 'unsafe-inline' 'unsafe-eval'` with
  `resourceDomains` copied in unchecked, and no `worker-src`. A worker falls
  back to `script-src`, so `blob:` in `resourceDomains` is what starts it.
- **ChatGPT** put `'wasm-unsafe-eval'`, `'unsafe-eval'` and `blob:` in
  `script-src`, set `worker-src blob:`, and allowed no network beyond what was
  declared. The standard bridge connected, so ChatGPT's own `window.openai`
  isn't needed. A custom MCP server is added on chatgpt.com, not in the
  desktop app.
- With nothing declared, each host blocked the network, and `create` rejected
  with "Failed to fetch". `localStorage` and IndexedDB worked on all three.

Not measured: claude.ai, Cursor, and Claude Desktop in a second conversation,
which would show whether a local server's host stays the same.

### The declaration

One declaration works on all three:

```json
"csp": {
  "connectDomains": ["https://cdn.jsdelivr.net", "https://www.docmentis.com"],
  "resourceDomains": ["https://cdn.jsdelivr.net", "blob:"]
}
```

jsDelivr serves the engine, `www.docmentis.com` the permit. Google Fonts
(`https://fonts.googleapis.com`, `https://fonts.gstatic.com`) go in both while
the viewer loads web fonts from there. `blob:` is for VS Code; Claude and
ChatGPT allow it already.

### The fallback

It works because no host follows the spec's default, and none documents what
it does instead. The spec's fixes are stuck: WebAssembly in
[#605](https://github.com/modelcontextprotocol/ext-apps/issues/605) and
[PR #667](https://github.com/modelcontextprotocol/ext-apps/pull/667), waiting
for review since May; workers in
[#566](https://github.com/modelcontextprotocol/ext-apps/issues/566), a
`workerDomains` field no one has answered since March; and
[#669](https://github.com/modelcontextprotocol/ext-apps/issues/669) holds CSP
changes until there's a process for breaking ones. VS Code's `blob:` holds
only while it doesn't check `resourceDomains`.

So where the engine can't start, the app shows pages the server renders,
PNGs through an app-only tool, which the spec's default allows: pictures,
but of the document the agent works on. That needs `create` to fail fast,
which it doesn't yet.

## Licensing the app

The browser engine checks a license against the page's hostname, and the app
runs on the host's sandbox origin: a different one on each host, with a hash
neither ours to choose nor to predict, except through Claude's
`_meta.ui.domain` for a remote server. Free usage worked on all three. A paid
license needs a domain list that covers origins like these, which is a
licensing decision. The server's own sessions license as any Node host's.

## Fixes in udoc-ui

The probe found two faults, which mattered outside MCP too, and both are
fixed:

- **An empty license domain in a `srcdoc` frame.** The domain was
  `location.hostname`, which is `""` in a `srcdoc` iframe, so `open` failed
  with "permit issued for '127.0.0.1', not ''". None of the three hosts loads
  an app that way, but a page that embeds the viewer can. It falls back now
  to the host of the origin the frame shares with its parent. A sandbox
  without `allow-same-origin` has no domain at all, and still can't open.
- **`create` never settled when the policy blocked its worker**, seen locally
  and in VS Code without `blob:`: the worker's error rejected the first wasm
  candidate, and the next went to a worker that would never answer. A worker
  that never starts now rejects every request, and `create` rejects as
  `unsupported` in a few seconds, saying the policy must allow `blob:`
  workers.

## How it was measured

A probe server had three tools showing one app under three declarations:
none, the domains above, and the domains with `blob:`. The app tried each
thing in turn: WebAssembly on the main thread; `blob:` classic and module
workers compiling WebAssembly with an OffscreenCanvas; a `data:` worker;
storage; fetches to jsDelivr and docmentis.com; `import()` from jsDelivr;
`UDocViewer.create`; and opening a one-page PDF. It took the policy the host
applied from `securitypolicyviolation` events' `originalPolicy`, and reported
to an app-only tool that wrote the results to disk. Locally, the SDK's
`AppBridge` in headless Chrome stood in for a host, under the spec's policy
and looser ones. A new host, or a host's new release, is measured again the
same way.

## Order

1. Built: the stdio server, with an e2e suite (`npm run e2e -- mcp`) on a real
   MCP client and the real engine, in both protocols.
2. The app: the viewer, and the pages as pictures behind it.
3. The remote handler, dogfooded in shockwave.

Later: a `.mcpb` bundle for Claude Desktop, and an entry in the MCP Registry.

## Open questions

- **The app's origins** in a paid license's domain list.
