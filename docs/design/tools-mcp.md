# Tools MCP

How an agent outside docMentis reaches udoc-tools: an MCP server that opens a
document and offers its tools. The app it shows the document to the person in
is [Tools MCP App](tools-mcp-app.md), the link it gives them where a client
shows no apps, [Tools MCP Link](tools-mcp-link.md), and what outlasts the
server, [Tools MCP Kept Documents](tools-mcp-kept-documents.md). What the tools give is in
[Tools Inspection](tools-inspection.md), and how they answer on a live
document in [Tools Live Document](tools-live-document.md).

Status: the stdio server, its app and its link are built, on a udoc-server of
their own, so the person edits beside the agent: steps 1 to 5 of the
[order](#order). The
[remote](#remote) handler is proposed.

## The package

`@docmentis/udoc-mcp` holds the server and its app:

- `src/server/` builds with tsc for Node, on udoc-node, udoc-server and the MCP
  TypeScript SDK v2 (`@modelcontextprotocol/server`, on zod 4 as udoc-tools is).
  It never imports the app.
- `src/app/` builds with esbuild into one `dist/app.html`, on udoc-editor and
  `@modelcontextprotocol/ext-apps`. It never imports a Node package.
  `eslint.config.mjs` holds both lines, as it holds udoc-ui's.
- `src/protocol.ts` is what the two say to each other.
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
MCP (`server.ts`). Each is kept in [a udoc-server](#on-udoc-server) of its own
(`document-server.ts`).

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

So the list is eleven tools, 10 KB, the same whatever has been called, and the
document's tools are reached through three of them. A client that shows MCP
Apps is listed the app's own tools besides, and gets a view from
`show_document` where another gets a link
([Tools MCP App](tools-mcp-app.md#one-view-of-a-document)).

- `open_document` gives a `document` handle and the names of the document's
  tools, those that read apart from those that edit.
- `describe_tools` gives the description and the input of the tools asked for.
- `read_document` and `edit_document` run one, by its name.

Two to run them, not one: `read_document` refuses a tool that edits, so a
client can let it through on its `readOnlyHint` and still ask before an edit.
`edit_document` has `destructiveHint`, as it can replace and delete content: a
client may not ask for a tool that says it only adds.

The costs: a call more before a tool is first used, and the client's own
checks don't see a tool's schema. udoc-tools checks every input itself, and
the refusal says what was wrong and gives the schema. Agents guess at an input
though they're told not to: in 12 test tasks, 5 of the 10 calls that failed
were refused for it. A schema is 2 KB or less for most tools, and 9 KB at most.

Every other tool takes the handle, so several documents are open at once. A
handle is random, so one from before the server started again names that
document, where it's [kept](tools-mcp-kept-documents.md), or nothing, and never
another.

### Host tools

What udoc-tools leaves to its host: `open_document`, `create_document`,
`list_documents`, `show_document`, `save_document`, `export_document`,
`close_document`, and `read_guide`, for the guides `listGuides` names. A tool, not MCP resources, as most clients
don't let a model read a resource on its own.

`save_document` is Save and Save As: given a `path`, the document's file is
that one from then on. `export_document` writes a PDF, or a page as a PNG or
an SVG.

`list_documents` is for an agent that has lost a handle, as when its client
compacts a long conversation. A document with a file it could open again, but
a new one not saved yet has nothing else to be found by. Those kept from before
are listed apart, as `others`. A remote handler lists only the caller's own.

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
- The engine is compiled at the first open, and udoc-server made then: a client
  starts every server it has, and most conversations open no document. Usage is
  reported as `udoc-mcp`'s, which it tells udoc-server through
  `@docmentis/udoc-server/internal`.

## On udoc-server

Every document is kept by a udoc-server as its udoc package, and whoever works
on it opens that package, never the file: the agent in a udoc-node session, the
person in udoc-editor. Both open it with `openRemote`, which loads each part as
it's needed ([Node Streaming](node-streaming.md)), and both join one
collaboration ([Node Collaboration](node-collaboration.md)). The same holds on
the person's computer, which is built, and on a host's server, which isn't:

```
agent ─── MCP tools ───▶ MCP server: the agent's own udoc-node session
                                │  the package's parts, and edits both ways, in-process
                                ▼
file ──── import ─────▶ udoc-server ───▶ store: the package, the edit log, the file
                                ▲
                                │  the same, over HTTP and a WebSocket
person ── udoc-editor, in the chat or in their browser
```

One history is why it's the package. An import mints the document's ids, and an
edit names what it changes by them, so two copies can only merge edits if both
come from the one import. An opened file is an import of its own. And a session
over the store loads by itself what another's edit brought, such as a picture.

|                  | On the person's computer                              | Remote                                |
| ---------------- | ----------------------------------------------------- | ------------------------------------- |
| Documents        | their files, opened and saved by path                 | the host's, by id                     |
| udoc-server      | the MCP server's own, on loopback                     | the host's                            |
| Store            | [a folder of the user's](tools-mcp-kept-documents.md) | the host's                            |
| Who may reach it | whoever has the URL, which holds a secret             | the host's `authorize`                |
| Saving           | to the file, asked for by the agent or person         | none: every edit is kept as it's made |

### The agent is a collaborator

The MCP server runs no editor: udoc-editor is a browser's UI. The agent works
in a udoc-node session of its own, and that session is kept level with the
collaboration:

- **Before a read**, it takes in what people have edited. The answer says, once,
  that they have. So does a save, a list, an export or a close.
- **Before an edit, it doesn't.** An edit names places by what the agent last
  read, such as a paragraph and offsets in it. With the person's edits taken in
  first, the same offsets could be other words. So it's made on the document as
  the agent read it, and the two merge, as any two editors' do.
- **After an edit**, it sends its own on.

A save from the view, or the person opening the file from its card in a chat,
takes their edits in with no read to say so. The agent's next edit is then
refused once, with `person_edited`, for it to read again.

It could have worked in the session udoc-server keeps for the document
instead, with one copy fewer. It doesn't, because:

- Undo would be shared. Every agent on the document would undo the others'
  edits, and udoc-server closes a session left idle, its undo with it.
- People would wait on the agent. A session does one thing at a time, and the
  first `find_text` took 6.4 s on a 172-page PDF, in which no edit would be
  passed on.

Until the person is shown the document, the agent's session sends nothing on.
From then on it sends each edit, for the view and for the package that's kept.

What it costs, against opening the file itself:

- An import and then an open, where there was one open: half a second more for
  most files, and 2 s for an 11 MB PDF. In free use, each is authorized.
- A document being viewed has three copies open, 30 to 150 MB each in the files
  measured: the agent's, udoc-server's and the view's.
- What reads the whole document loads it a part at a time. The `find_text`
  above took 1.4 s on the file.

### In udoc-server's own process

It has calls for its own process (`in-process.ts`), each the same as a route or
an editor's connection. They're internal, on the server `createUDocServerAs`
builds and not the one `createUDocServer` does: only udoc-mcp needs them so far,
and making them public later breaks no one.

- `import(bytes, { format, delimiter, password })` imports a file, and answers
  the document's id.
- `open(id, branch)` opens a session on its package, with the parts read
  straight from the store.
- `sync(session, id, { branch, receive })` brings that session level with the
  collaboration, in both directions: edits, and who has what selected. That is
  what each client sent, never the server's own session's, as the server is no
  peer; and who went quiet is dropped. With `receive: false` it only sends the
  session's edits on. It answers whether others' edits came in. What it's given is sent on and logged, as the edits of
  `fill` are.
- `delete(id)` forgets a document, ending its collaboration.

### On the person's computer

- **Reached only for a view.** The udoc-server runs in the MCP server's process
  and keeps each document from when it's opened to when it's closed, or longer,
  where it has [edits that aren't saved](tools-mcp-kept-documents.md). It listens
  only once a document is shown, the agent asks for a link, or one kept from
  before is opened again.
- **Loopback, behind a secret.** It listens on `127.0.0.1` alone. Any page in
  the person's browser can reach that, so the URL begins with a secret made
  afresh each time. The path holds it because udoc-ui can add no header to its
  requests. The app's page comes from the client's origin, so this server
  answers CORS, which udoc-server doesn't do itself.
- **The engine too.** It serves the installed `@docmentis/udoc-wasm`, so the view
  downloads nothing, and runs the engine the server does. A view that can't
  reach it loads the engine from jsDelivr.
- **Only what has tools to edit it.** Any other document is one to look at.

### Saving and unsaved changes

The agent's session is what's saved, brought level first, under the refusals
in [A person's files](#a-persons-files), and only when the agent or the person
asks. A save from the view answers with which edits it saved, as a version
vector. The view saves again while it holds edits past those, still on their
way.

Whether there are unsaved edits counts the person's: it comes from the
document's version after a sync. An editor copies a part into the collaboration
before it's edited, and a text where someone clicks in it. That's no edit, and
the engine leaves it out of the version. A view is told which edits the file
holds each time that changes, so its Save button is right whoever saved.

**A file with a password** is saved another way. Its package holds the document
without the password, and a session over it can't write to the original. So the
server keeps the file's bytes and its password while it's open, and saves by
opening those again, merging in every edit since the import, and saving that.
The ids an import mints are the same each time, so the edits fit. Word,
PowerPoint, Excel, OpenDocument, Pages, Numbers and Keynote files keep their
password. The engine can't save over a PDF that needs one.

**A udoc package** can't be imported, as udoc-server takes it for a document
already imported. So a `.udoc` file is saved as its own format in a session of
its own, and that is imported.

A crash of the agent's engine loses nothing of a document the person has been
shown: the next call on it opens it again, from the package. One they haven't
been shown loses what isn't saved.

### Remote

udoc-server has no authentication of its own, and the connectors of claude.ai
and ChatGPT expect OAuth. So an embedder mounts the MCP handler behind its own
gate, beside its udoc-server; there's no open `/mcp` route.

The host says which documents a caller has, and `open_document` takes one's id.
There are no paths: no `save_document`, and no picture read from a file. A
handle is a name, not a permission, so each call checks that its caller may use
the document. The view's URL carries a token for that one document, good for a
short time, which the host's `authorize` checks
([Node Authorization](node-authorization.md)).

## Order

1. Built: the stdio server, with an e2e suite (`npm run e2e -- mcp`) on a real
   MCP client and the real engine, in both protocols.
2. Built: the app, the viewer and the pages as pictures behind it, with a suite
   of its own (`npm run e2e -- mcp-app`).
3. Built: the calls in udoc-server's own process.
4. Built: the stdio server on them, with the
   [editor](tools-mcp-app.md#the-editor) as its app.
5. Built: [the link](tools-mcp-link.md), for a client that shows no apps, with a
   suite of its own (`npm run e2e -- mcp-link`).
6. The remote handler.

Later: a `.mcpb` bundle for Claude Desktop, and an entry in the MCP Registry.
