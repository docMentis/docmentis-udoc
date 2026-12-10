# Tools MCP

How an agent outside docMentis reaches udoc-tools: an MCP server that opens a
document and offers its tools, and an MCP App that shows the document in the
chat as the agent works on it. What the tools give is in
[Tools Inspection](tools-inspection.md), and how they answer on a live
document in [Tools Live Document](tools-live-document.md).

Status: proposed. Built so far: [udoc-ui's two fixes](#fixes-in-udoc-ui).
The MCP App's sandbox was measured in Claude Desktop, VS Code and ChatGPT on
2026-12-10, with a probe kept outside the repo;
[The hosts' sandboxes](#the-hosts-sandboxes) gives what it found.

## The package

`@docmentis/udoc-mcp` holds the server and its view:

- `src/server/` builds with tsc for Node, on udoc-node and the MCP TypeScript
  SDK v2 (`@modelcontextprotocol/server`, on zod 4 as udoc-tools is). It
  imports udoc-node, never the view.
- `src/view/` builds with Vite into one `dist/view.html`, on udoc-viewer and
  `@modelcontextprotocol/ext-apps`. It imports udoc-viewer, never udoc-node.
  `eslint.config.mjs` holds both lines, as it holds udoc-ui's.
- A `udoc-mcp` bin serves stdio, for Claude Code, Claude Desktop, Cursor and
  VS Code. The SDK's fetch-style handler is exported for an HTTP host to
  mount.

One package, because the view is nothing without its server: the host reads
it from the server's `resources/read`, never from npm, and it works only
through that server's app-only tools. Together, how the two talk stays
private, and the view a host shows is always the running server's. It splits
only if something else comes to need the view.

## The server

udoc-tools has the tools in MCP's shape already: `listTools()` gives name,
description, `inputSchema` and `outputSchema`, `readOnly` becomes
`readOnlyHint`, and `toolContent()` gives text and image blocks.
`UDocSession.listTools` and `callTool` run them in Node, in dedicated mode.
The engine needs nothing new.

### One document per connection

Each doc type has its own tools: a presentation 42, a Word document 35, a
workbook 12, a PDF 6, an image 4. 25 names, `insert_text` and `add_comment`
among them, take a different schema in each type, so the lists don't merge,
and each is some 70 KB of JSON, near 18k tokens. MCP gives a connection one
list.

So a connection holds one document. Before one is open, the list is the host
tools. Opening one adds that type's tools, and the server sends
`notifications/tools/list_changed`. No tool takes a document argument, and
the briefing and the guides name the tools the agent sees. The cost: a slide
can't be copied from one deck to another in one connection.

### Host tools

What udoc-tools leaves to its host:

- `open` a path, or `create` a document of a type, giving the type's briefing.
- `save`, `save_as`, `export` to a path, and `close`.
- `read_guide`, for the guides `listGuides` names. A tool, not MCP resources,
  as most clients don't let a model read a resource on its own.

### Briefing

`agentBriefing(docType)` needs a type, but MCP's `instructions` go out at
initialize, before any document is open. udoc-tools splits it: a briefing
with no type for `instructions`, and the type's part in what `open` and
`create` give.

### Results

- Text and image blocks go as they are.
- A `source` block has no MCP counterpart. It goes as text, or as a
  `resource_link` to its `udoc:text` URI.
- `structuredContent` would repeat a render tool's base64 image, so the render
  tools give no `outputSchema`.
- A `ToolError` is a result with `isError: true`, its message the text.

### Context and licensing

- `agentName`, which the agent's comments are signed with, comes from the
  client's `clientInfo`, and `fileName` from the path opened.
- The license comes from `UDOC_LICENSE` and `UDOC_DOMAIN` in the `env` of the
  client's MCP config, read as the CLI reads them
  ([Node Hosts](node-hosts.md#licensing-from-node)).

### Remote

udoc-server has no authentication of its own, and the connectors of claude.ai
and ChatGPT expect OAuth. So an embedder mounts the handler behind its own
gate, as shockwave mounts udoc-server behind its tenant's; there's no open
`/mcp` route. Remotely the agent's edits go into the document's edit log, and
anyone with the editor open watches them land.

## The view

An [MCP App](https://github.com/modelcontextprotocol/ext-apps) is a `ui://`
resource of HTML, `text/html;profile=mcp-app`, that a tool names in
`_meta.ui.resourceUri`. The host shows it in a sandboxed iframe beside the
tool's result, and it talks to the host and the server over `postMessage`.
A client without MCP Apps ignores `_meta.ui`.

The view is udoc-viewer, showing the document the agent works on:

- `open`, `create` and the edits name it, so the person sees what changed.
- What the person selects goes to the model through
  `ui/update-model-context`: the "this" that `get_editor_state` gives.
- Locally, the document reaches the view through app-only tools
  (`visibility: ["app"]`), and each edit as a patch since the view's version,
  so the view follows the agent as it follows a collaborator. Claude limits
  a view's tool call to 45 seconds and 100,000 characters, so a large
  document takes many calls.
- Remotely, the view streams the document from udoc-server and joins its
  collaboration ([Node Streaming](node-streaming.md),
  [Node Collaboration](node-collaboration.md)).
- The view is 3.7 MB of HTML, the viewer and its worker's code. The engine,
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

| Host           | WebAssembly | `blob:` worker    | Viewer                                   | View's origin                                                |
| -------------- | ----------- | ----------------- | ---------------------------------------- | ------------------------------------------------------------ |
| Claude Desktop | yes         | yes               | opened in 1–3 s                          | `https://{hash}.claudemcpcontent.com`                        |
| VS Code 1.149  | yes         | if `blob:` listed | opened in 4 s with `blob:`, hung without | `vscode-webview://{id}`                                      |
| ChatGPT web    | yes         | yes               | opened in 0.7–1.5 s                      | `https://mcp-endpoint-{hash}.web-sandbox.oaiusercontent.com` |
| spec default   | no          | no                | blocked                                  |                                                              |

- **Claude** put `'unsafe-eval'`, `blob:` and `data:` in `script-src`, set
  `worker-src 'self' blob:`, and added the declared domains. The view loads from a URL marked `stable-origin=true`, and every view in a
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

So where the engine can't start, the view shows pages the server renders,
PNGs through an app-only tool, which the spec's default allows: pictures,
but of the document the agent works on. That needs `create` to fail fast,
which it doesn't yet.

## Licensing the view

The browser engine checks a license against the page's hostname, and the view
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
  a view that way, but a page that embeds the viewer can. It falls back now
  to the host of the origin the frame shares with its parent. A sandbox
  without `allow-same-origin` has no domain at all, and still can't open.
- **`create` never settled when the policy blocked its worker**, seen locally
  and in VS Code without `blob:`: the worker's error rejected the first wasm
  candidate, and the next went to a worker that would never answer. A worker
  that never starts now rejects every request, and `create` rejects as
  `unsupported` in a few seconds, saying the policy must allow `blob:`
  workers.

## How it was measured

A probe server had three tools showing one view under three declarations:
none, the domains above, and the domains with `blob:`. The view tried each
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

1. The stdio server, one document per connection, with an e2e suite on a real
   MCP client and the real engine.
2. The view: the viewer, and the pages as pictures behind it.
3. The remote handler, dogfooded in shockwave.

Later: a `.mcpb` bundle for Claude Desktop, and an entry in the MCP Registry.

## Open questions

- **One document per connection or several.** Several would need each type's
  tools named apart and a document argument on each.
- **Local or remote first.**
- **A package or a command:** `@docmentis/udoc-mcp`, or `udoc mcp` in the CLI.
- **The view's origins** in a paid license's domain list.
- **Which clients act on `list_changed`**, and what the server does in one
  that doesn't.
