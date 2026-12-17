# Tools MCP Kept Documents

What the [MCP server](tools-mcp.md) on a person's computer keeps of their
documents past its own process: each with its edits, saved or not, for a chat
they come back to.

Status: built. `npm run e2e -- mcp-app` ends the server and starts it again
under a view, and `-- mcp-link` checks what it leaves behind.

## Why

A chat keeps its views and the agent's handles. A client ends its server with
the app, or starts another, and then neither names anything. The view never
writes the file by itself ([Tools MCP App](tools-mcp-app.md#the-editor)), so
what the person did there, and what the agent did for them, has to last until
someone saves it.

Every edit is in the document's udoc package already: udoc-server writes its
log after each merge ([Tools MCP](tools-mcp.md#on-udoc-server)). So the package
is what's kept.

## Where

A folder only its user can read, where a system keeps a program's state:
`~/Library/Application Support/docMentis/udoc-mcp` on a Mac,
`%LOCALAPPDATA%\docMentis\udoc-mcp` on Windows, and
`~/.local/state/docMentis/udoc-mcp`, or the one `XDG_STATE_HOME` names,
elsewhere.

- `packages/<id>/` is the document server's store.
- `documents/<handle>.json` is a record of each document
  (`kept-documents.ts`): its package, its file as it was when it was last read
  or saved, the state of the document that file holds, and the number of its
  latest view. A small file each, as several copies of the server write at once.

## What's kept, and how long

Only a document the person has been shown, in a view or by a link. One the agent
alone has worked on goes with the process, as it always did.

- **Its package goes** as soon as it's closed, saved or discarded, and as the
  process ends where its file has everything that's in it. The record stays, so
  an old view still opens the file.
- **With edits its file lacks, it stays**, for a year from when it was last
  open, shown or saved.
- **Where that isn't sure, it stays too.** The file has everything where the
  document's version is the one last saved, and the log hasn't been written since
  the agent's session last took it in. An editor that joins sends a patch with
  nothing in it, so a write alone says little: the server takes in what came
  before it decides, for up to 1.5 seconds as it ends.

What a killed process leaves is cleared by the next to keep a document.
Deleting the folder is safe while no client runs, and loses only edits that were
never saved.

## Opened again

A document opens under the handle it had, the first time a view or the agent
names it (`whereabouts.ts`): from its package as it was left, or from its file
where there's no package. One without edits of its own whose file has changed
since opens from the file.

- **The agent is told.** What it read before may have moved. Its first edit is
  refused, once, with `reopened`, or its first read says so.
- **`open_document` finds it by its file.** Where the file is as it was, that
  gives the document with its unsaved edits, and says to ask the person whether
  they want them before it saves. Where the file has changed, it opens afresh,
  and the answer names the document left beside it.
- **`list_documents` gives `others`**: up to 20 the person was shown that are
  kept and not open here.
- **A view goes on.** One whose server goes while it's open has the document
  opened again, joins it, and merges what the person typed meanwhile. A tab
  can't: its address went with the server.
- **An engine that crashes** under the agent's session is the same case.

A save is under the same refusals as ever, against the file as it was when it
was last read ([A person's files](tools-mcp.md#a-persons-files)). So a file
that something else changed meanwhile isn't written over unasked.

## Open in one copy

A client may run [several copies](tools-mcp-app.md#a-client-with-several-copies-of-the-server)
of the server, and each could open the same package. Two sessions would then
write one log, each over the other's. So a copy claims a document first: it
notes the claim, then asks the others whether one has it open or claims it, and
goes on only if none does. Of two that claim at once, at least one gives way and
asks again, after a wait of no fixed length. Whichever has it then answers for
it, the agent's calls as well as the views'.

In a client that shows no apps, an agent works on a document of its own: its
`open_document` isn't answered by another copy that has the file open.

## What isn't kept

- **A file that takes a password.** Its package opens without one, so it's in a
  temporary directory, deleted as the process ends, its unsaved edits with it. A
  file opened again would need the password, which is never written down.
- **A package an update can't open.** The udoc format is in beta, and a later
  release may not open what an earlier one kept. The package is left where it is,
  the view says that it didn't open, and `open_document` opens the file beside it
  and has the agent tell the person.
- **The last moment.** A process killed outright may lose an edit on its way.
