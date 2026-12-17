# Tools MCP App

The document an agent works on, shown to the person in the chat: an
[MCP App](https://github.com/modelcontextprotocol/ext-apps) that
[`@docmentis/udoc-mcp`](tools-mcp.md) serves. It is udoc-editor, joined to the
document the agent edits.

Status: built, for the stdio server. `npm run e2e -- mcp-app` runs it in
headless Chrome, in an iframe under the policy Claude gives an app and under
the spec's default, with the SDK's `AppBridge`, a real MCP client and the real
server. It works in Claude Desktop and in ChatGPT's desktop app, tried on
2026-12-16. ChatGPT took what's said below of
[its permission](#reaching-a-local-server) and
[its several copies of the server](#a-client-with-several-copies-of-the-server).
The sandboxes of Claude Desktop, VS Code and ChatGPT were measured on
2026-12-10, with a probe kept outside the repo.

An MCP App is a `ui://` resource of HTML, `text/html;profile=mcp-app`, that a
tool names in `_meta.ui.resourceUri`. The client shows it in a sandboxed iframe
beside the tool's result, and it talks to the client and the server over
`postMessage`.

## One view of a document

`open_document`, `create_document` and `show_document` name the app.
`edit_document` doesn't: Claude mounts the app again for each call of a tool
that names it, so a deck made in forty edits would be forty viewers. The view
that opened with the document follows the edits instead.

`show_document` brings the view back once the conversation has moved on from
it, at a page, or a sheet and its cells, where the agent wants the person to
look. That mounts the app again too, so a document's view is its latest: the
server numbers the views, gives each its number in the result's
`_meta["docmentis/view"]`, which no model reads, and tells an older one it's
`superseded`. That one puts its viewer away, says "Shown again below." and asks
the client to take it down (`ui/notifications/request-teardown`). A client may
ignore that, and Claude's documentation doesn't say what it does.

An agent that isn't told the person sees the document shows it twice. Asked to
open one again, Claude called `open_document`, which says little of a document
already open, then `show_document`, and the person had two views. So the result
of each call that shows a document says that it does, and not to show it again
for the same request.

Claude opens the panel beside the conversation by itself only until the person
closes it. After that a view stays in the conversation, where its call is,
until they open one with its button for more room, or reload
([display modes](https://claude.com/docs/connectors/building/mcp-apps/display-modes)).
The result tells the agent that too, for it to say where to look.

A client that doesn't show apps is listed neither the app's own tools nor the
resource, and its `show_document` gives [a link](tools-mcp-link.md) instead. It
says whether it does with the extension `io.modelcontextprotocol/ui`, in each
request since 2026-07-28 and once, in `initialize`, before. So the list answers
the request, as the protocol asks, never what was called before.

## Following the agent

The app calls five tools that only an app is given (`visibility: ["app"]`),
which answer in `structuredContent`; `src/protocol.ts` is their types.

- `view_document` says where to join the document, for [the editor](#the-editor).
  `packed`, for a view that can't, it gives the document's udoc package, a
  checkpoint. Not its file: a patch only goes on a copy that shares the
  document's history. Nor a flat package, which doesn't say which edits it
  holds, so the view would ask for those again and show them twice. The app
  opens it under no name, as one named `.csv` or `.txt` is read as that.
- `view_changes` waits until something has changed since the state the view has,
  or 25 seconds, and gives the edits its version vector lacks as a patch, the
  content of the pictures they put in, the document's name, where the last edit
  was, and which edits the file holds. An editor that's joined gets the same
  edits over its own connection, and merges the patch all the same: it's how the
  app knows they're in before it goes to them.
- `view_save` saves the document to its file.
- `view_page` gives a page as a picture.
- `view_bytes` gives the rest of what one answer couldn't carry.

Claude limits an app's call to 45 seconds, hence the 25, and to 100,000
characters, so bytes go 72,000 to a call. Four calls at once bring a 172-page
PDF in about three seconds.

The view goes to each edit. An edit moves no one's selection, so where it was
comes from the tool's own input and answer (`place.ts`): a slide by the id in
its path, cells by their sheet and range, a page by the number the answer gives
after the edit. Once the person scrolls, clicks or types in it, the view stays
where they are, and offers "Go to the last edit".

Once the document is closed, the view keeps showing it, and says so. One that
missed the last edits shows the file as it was saved.

## In a chat come back to

A chat keeps its views, and a client ends its server with the app, or starts
another. Mounted again, a view gives the handle of a document that no server has
open. The server [keeps the document](tools-mcp-kept-documents.md), its unsaved
edits too, and opens it again under that handle, so the view and the agent go on
where they were. An older view of it is superseded, as ever.

As it first opens, a view asks with `reopen`, and a document that was closed
opens again too, from its file. Where that's open already as another document,
the view is told the handle to go on with: one document is open from a file, so
two views of it edit the same. Where it can't be opened, the view says why: the
file is gone, it takes a password, or the document was never saved to one.

A view whose server goes while it shows the document asks for it again, without
`reopen`, so that one the agent closed stays closed. The editor joins it afresh
and sends what the person did meanwhile, which fits only the package it was on:
opened from its file, the document is another, and the view shows that.

## The editor

The app is udoc-editor, joined to the document's collaboration at
[the server's udoc-server](tools-mcp.md#on-udoc-server). It's meant to be the
same for a server on the person's computer and a remote one.

- **Opening.** `view_document` gives the document's URLs at udoc-server. The app
  opens it with `openRemote`, then calls `joinRemoteCollaboration`. Edits go
  both ways over that WebSocket.
- **Modes.** It opens in view mode and goes to each of the agent's edits. The
  person switches to edit or review. Once they've clicked or typed, it stays
  where they are and offers the last edit.
- **Saving.** Only when the person asks: a button, and Cmd+S or Ctrl+S. The view
  never writes the file by itself, as it's theirs to replace, and needn't: every
  edit is [kept](tools-mcp-kept-documents.md) as it's made. A save takes in
  what's still being typed into a cell. A new document has no file, so the app
  tells the person to ask in the chat to have it saved. Where something else has
  changed the file, it says so, and the button becomes "Replace the file".
- **Downloading.** A button beside Save, and the item in the editor's menu, give a
  copy, with the edits of both, and leave the file alone. A sandbox lets no page
  download, so the editor's `onDownload` gives the copy to the client
  (`ui/download-file`), which asks the person first. ChatGPT takes one of up to
  8 MB. In a client without that, neither is there.
- **Closing.** The view then opens the file as it was saved, to read.
- **Slides go by id.** The person may have put in slides the agent hasn't read
  of, so the number it would go to is looked up in the editor's own copy.

Where the page can't reach udoc-server, the app follows the agent on a copy
(`view_document` with `packed`), for the person to watch and not edit; and where
it can't run the engine, it shows the pictures. Editing isn't carried over the
app's tools, which would be a second way to collaborate, to build and to keep
right.

### Reaching a local server

The page needs HTTP and a WebSocket to `127.0.0.1`, from the client's origin.
Measured on 2026-12-15 with a test server on a port declared in
`connectDomains`:

| Client                        | Result                                                        |
| ----------------------------- | ------------------------------------------------------------- |
| Claude Desktop, on Chrome 156 | all worked: HTTP, a preflight, a `blob:` worker, a WebSocket  |
| Chrome 159                    | blocked: Local Network Access, unless the frame is allowed it |
| ChatGPT's desktop app         | held until the person allows it, as below; then all worked    |
| VS Code, claude.ai            | not measured                                                  |

10 MB took 73 ms in Claude Desktop. A remote server isn't on the local network,
so only `connectDomains` stands in its way, though that hasn't been tried
against one.

ChatGPT's desktop app lets a page reach this computer only where it asks to,
with OpenAI's own `_meta["openai/ui"].permissions.loopbackNetwork`
([OpenAI's extensions](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md)),
which it has had since December 2026. So the page's resource asks, and names the
address in `connectDomains` as well.

That lets ChatGPT ask the person, not the page in. The browser holds the page's
first request while the question is open, and closes the question when the
request ends. On 2026-12-16 the app gave up after 5 seconds, so the question was
gone before it was answered, and only pictures showed. Now the request stays
open for as long as they take (`reach.ts`). After 3 seconds the app follows the
agent in pictures, with a line that says what to allow, and the editor takes
their place once it's allowed. Refused, it goes on as where the page can't reach
udoc-server. A request held for a minute loses its connection, so the app makes
it once more where the permission is there.

### A client with several copies of the server

ChatGPT's desktop app runs several from one entry in its configuration. On
2026-12-16 its log showed one for the model's calls, one for the calls of the
app's page, and one more for each time it read the page, ended at once. Only the
first has the document, so the view was told it was `gone`. It also kept a page
it had read before there was a document, so that page's policy named an address
where nothing listened any more, and the editor was refused the right one. Both
are answered in `copies.ts`:

- **Notes.** A copy that shows a document leaves a note in the system's
  temporary directory, in a directory only its user can read: where it listens,
  and a secret. A call about a document that isn't here, or about bytes that
  aren't, is made on the copy that has it, over loopback, as a
  [link](tools-mcp-link.md)'s page makes its calls. The app knows nothing of it.
  A copy takes its note back as it ends. One that was killed leaves it, and the
  next to look deletes it. The agent's calls go the same way, for a document
  opened again by a view, so that the two are
  [on one document](tools-mcp-kept-documents.md#open-in-one-copy).
- **Ports known ahead.** A copy that shows a document listens at the first free
  port of ten, 47831 to 47840, and the page names all ten in `connectDomains`,
  whichever copy it was read from and whenever. With all ten taken, it listens at
  any, which only a page read after that names. The port was never what kept
  others out: the secret in the path is.

## A file's card in ChatGPT

ChatGPT shows a file an answer links to as a card, and opens it in a preview of
its own. A plugin's tool may open it instead: one whose
`_meta["openai/ui"].entrypoints` lists the file's extension. `view_file` does,
for office documents and PDFs, and ChatGPT says in each call's
`_meta["openai/resource"]` which file it is. `plugins/docmentis/` is the plugin,
as only a plugin's server is asked.

Read from ChatGPT's code on 2026-12-16: the choice of what opens a file is on
the card of a Codex task. In an ordinary chat the card always opens ChatGPT's
preview. So the agent is told to name the file it saved and not to link it, as
the view is there to open.

## What the person points at

Where they are and what they've selected go to the model through
`ui/update-model-context`, 0.4 seconds after they're still: what
`get_editor_state` says of the editor it shares, read in the app's viewer. So
"make this shorter" reaches the agent with the ids and the offsets its tools
take ([Tools Selection](tools-selection.md)).

They say that in the chat's own text box, so the view gives up the keyboard when
they click there, and takes it neither for an edit nor for a document that
opens as they type. Focusing a field in an iframe takes the keyboard from the
page around it, so udoc-ui's hidden text field, which holds it while something
is selected, focuses itself only while its own frame has it.

## The first picture, and the fallback

Starting the engine takes a few seconds, so the server renders the first page
and the app shows it at once. The editor takes its place.

Where the engine can't start, the pictures stay: each page as a PNG, rendered
as it scrolls into view and again after an edit, and a workbook as a picture of
each sheet. They go in as `data:` URLs, the one kind the spec's default policy
allows.

That policy allows no engine, and no client follows it, but none documents what
it does instead. The spec's fixes are stuck: WebAssembly in
[#605](https://github.com/modelcontextprotocol/ext-apps/issues/605) and
[PR #667](https://github.com/modelcontextprotocol/ext-apps/pull/667), waiting
for review since May; workers in
[#566](https://github.com/modelcontextprotocol/ext-apps/issues/566), a
`workerDomains` field no one has answered since March; and
[#669](https://github.com/modelcontextprotocol/ext-apps/issues/669) holds CSP
changes until there's a process for breaking ones. VS Code's `blob:` holds only
while it doesn't check `resourceDomains`.

## The page

`scripts/build-app.mjs` bundles `src/app/` with esbuild into one
`dist/app.html`, 3.5 MB: the editor and its worker's code, without the media
player, and without the service that editors in one page collaborate through.
The notices of the other packages in it go in `dist/THIRD-PARTY-NOTICES.md`.
The engine, 43 MB, loads from the server on the person's computer, or where
that can't be reached, from jsDelivr. A view keeps to the one it began with: the
two may be different builds.

It asks to be shown `fullscreen`, which in Claude is the panel beside the
conversation. In the conversation it's 560 pixels tall, with a button for more
room. It takes the client's theme, colors and fonts.

## The declaration

One declaration works on all three clients measured:

```json
"csp": {
  "connectDomains": ["https://cdn.jsdelivr.net", "https://www.docmentis.com"],
  "resourceDomains": ["https://cdn.jsdelivr.net", "blob:"]
}
```

The server on the person's computer adds the addresses
[any copy of it may listen at](#a-client-with-several-copies-of-the-server) to
`connectDomains`, over HTTP and as a WebSocket. jsDelivr serves the engine where that can't be
reached, `www.docmentis.com` the permit. Google Fonts
(`https://fonts.googleapis.com`, `https://fonts.gstatic.com`) go in both, as
the viewer loads web fonts from there. `blob:` is for VS Code; Claude and
ChatGPT allow it already.

## The clients' sandboxes

The engine asks two things of the iframe's Content Security Policy that a
server can't: compiling WebAssembly (`'wasm-unsafe-eval'` or `'unsafe-eval'`
in `script-src`) and starting its `blob:` render worker (`worker-src`, which
falls back to `script-src`). `_meta.ui.csp` lists only domains
(`connectDomains`, `resourceDomains`, `frameDomains`, `baseUriDomains`), and
the spec's default policy, `script-src 'self' 'unsafe-inline'` with no
network, allows neither.

The clients are looser than the spec. Measured with the published 0.9.0 viewer
opening a one-page PDF:

| Client         | WebAssembly | `blob:` worker    | Viewer                                   | App's origin                                                 |
| -------------- | ----------- | ----------------- | ---------------------------------------- | ------------------------------------------------------------ |
| Claude Desktop | yes         | yes               | opened in 1–3 s                          | `https://{hash}.claudemcpcontent.com`                        |
| VS Code 1.149  | yes         | if `blob:` listed | opened in 4 s with `blob:`, hung without | `vscode-webview://{id}`                                      |
| ChatGPT web    | yes         | yes               | opened in 0.7–1.5 s                      | `https://mcp-endpoint-{hash}.web-sandbox.oaiusercontent.com` |
| spec default   | no          | no                | blocked                                  |                                                              |

- **Claude** put `'unsafe-eval'`, `blob:` and `data:` in `script-src`, set
  `worker-src 'self' blob:`, and added the declared domains. The app loads
  from a URL marked `stable-origin=true`, and every app in a conversation got
  the same origin. Claude's docs give a fixed `_meta.ui.domain` to remote
  servers only.
- **VS Code** applied `script-src 'self' 'unsafe-inline' 'unsafe-eval'` with
  `resourceDomains` copied in unchecked, and no `worker-src`. A worker falls
  back to `script-src`, so `blob:` in `resourceDomains` is what starts it.
- **ChatGPT** put `'wasm-unsafe-eval'`, `'unsafe-eval'` and `blob:` in
  `script-src`, set `worker-src blob:`, and allowed no network beyond what was
  declared. The standard bridge connected, so ChatGPT's own `window.openai`
  isn't needed. A custom MCP server is added on chatgpt.com, not in the
  desktop app.
- With nothing declared, each client blocked the network, and `create` rejected
  with "Failed to fetch". `localStorage` and IndexedDB worked on all three.

Not measured: claude.ai, Cursor, and Claude Desktop in a second conversation,
which would show whether a local server's origin stays the same.

## Licensing

The browser engine checks a license against the page's hostname, and the app
runs on the client's sandbox origin: a different one on each client, with a
hash neither ours to choose nor to predict, except through Claude's
`_meta.ui.domain` for a remote server. No license names such an origin.

The page is the server's, though, wherever it's shown, so it runs on the
server's license: `view_document` answers with the key, the server's domain and
whether usage is unreported (`ViewLicense`), and the app starts its engine with
those. The domain goes to `createFor`, in udoc-editor's internal entry, which no
embedder has in the public one: there, it's always the page's hostname. The
engine can't know where it runs. It checks the domain it's told against the
license's, and takes `localhost`, `127.*`, `[::1]` and `unknown` under any, the
last being what a server says that isn't told its `UDOC_DOMAIN`. So a licensed
person has all that a free one has, needs no permit, and has nothing reported
where that's turned off. With no license, opening a document in the app is authorized and
reported as any free use is, under the sandbox's hostname.

The key passes through the client, which has it already: it's in the `env` of
the client's own config. No model is given it, as `view_document` is the app's
alone. A [tab](tools-mcp-link.md) gets it the same way, from the server itself.

Following the agent, and editing beside it, take the license's `collaboration`
feature on the server. Without it the view is pictures.

## Fixes in udoc-ui

The probe found two faults, which mattered outside MCP too, and both are
fixed:

- **An empty license domain in a `srcdoc` frame.** The domain was
  `location.hostname`, which is `""` in a `srcdoc` iframe, so `open` failed
  with "permit issued for '127.0.0.1', not ''". None of the three clients loads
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
`UDocViewer.create`; and opening a one-page PDF. It took the policy the client
applied from `securitypolicyviolation` events' `originalPolicy`, and reported
to an app-only tool that wrote the results to disk. Locally, the SDK's
`AppBridge` in headless Chrome stood in for a client, under the spec's
policy and looser ones. A new client, or a client's new release, is measured
again the same way.

## Open questions

- **The wait on `view_changes`** holds a call open for 25 seconds at a time,
  which a remote server with many views may want to replace.
