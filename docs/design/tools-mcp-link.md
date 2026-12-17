# Tools MCP Link

The document an agent works on, shown to the person in their own browser, for a
client that shows no MCP Apps, such as Claude Code in a terminal. There,
`show_document` gives a link for the agent to pass on.

Status: built, for the stdio server. `npm run e2e -- mcp-link` opens links in
headless Chrome, with a real MCP client and the real server.

## The same page

A link opens the page the [app](tools-mcp-app.md) is, `dist/app.html`: the
editor, joined to the document's collaboration, with the same Save and Download,
the same following of the agent's edits and the same end when the document is closed.
The server marks the page it serves with `data-tab`, and the page picks its
host by that (`src/app/host.ts`):

|                     | In a client (`client-host.ts`) | In a tab (`tab-host.ts`)                   |
| ------------------- | ------------------------------ | ------------------------------------------ |
| Asks the server by  | the client's `tools/call`      | `POST /<secret>/<call>`                    |
| Theme               | the client's                   | the system's                               |
| What's pointed at   | goes to the model as context   | the agent reads it with `get_editor_state` |
| Views of a document | one, the latest                | as many tabs as the person opens           |
| Print, full screen  | off: the sandbox blocks them   | on                                         |

The calls are one list, `view-calls.ts`, which `app.ts` registers as the app's
tools and `links.ts` answers over HTTP. A tab loads the page from the server
itself, so no policy of a client's and no Local Network Access stand in the
way. What the license or the document's type keeps to looking at stays so.

## What the agent does

- `show_document` is listed to every client. To one that shows no apps it has
  another description, and answers `{ url }` and what to say of it. Where the
  server can't listen, it's refused with `no_view`.
- The briefing ends by saying the person doesn't see the document, and that
  this is how they can.
- Called again with a `page`, or a `sheet` and its `cells`, it gives the same
  link, and the tabs that have the document open go there, once, even one the
  person is working in. They asked to see it.
- The person is a collaborator in `get_editor_state`, under their user name on
  the computer, with what they've selected, the text of a PDF included
  ([Tools Selection](tools-selection.md)). A tab can't tell the model anything
  by itself, so the agent is told to call it when they say "this".

A tab that's closed has no time to withdraw its presence, so the person stays
listed until the engine's 30 seconds are up
([Node Collaboration](node-collaboration.md)).

## The address

`http://127.0.0.1:<port>/<secret>`. Whoever has it can read that document, edit
it and save it to its file, so:

- **Each document has its own secret**, 128 random bits, made when the link is
  first asked for. It isn't the secret udoc-server's own URLs hold, though the
  page of an open document is told that one, to join it.
- **It ends with the document**, and with the server, though the document and its
  edits are [kept](tools-mcp-kept-documents.md): asked for again, it has another
  link. The old one answers `404`, with a page that says to ask. A tab that's open may go on asking for a minute, to
  show the file as it was saved.
- **It stays on the computer.** The server listens on loopback alone, so the
  link is no use to an agent run on another machine than the person's browser,
  over SSH for one.
- **Another site's page can't use it**, even knowing it: a call must be
  `application/json`, which another origin has to ask to send, and it's told
  nothing. The page sends no referrer, so a link followed out of the document
  doesn't carry the secret.

It's in the conversation, as everything the agent is given is, so whoever can
read the conversation has it for as long as the document is open. It only works
on that computer.

## After the document is closed

The page goes on with the engine it started with, this server's. The release on
jsDelivr may be another build, and the parts of a page not yet looked at are
still to load.

## Open questions

- **A remote server's link.** It would need the host's sign-in in place of a
  secret in the path ([Tools MCP](tools-mcp.md#remote)).
- **Opening the browser by itself.** The server could open the link. It leaves
  that to the person, as the agent may be working where no one is looking.
