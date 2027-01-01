# @docmentis/udoc-mcp

**Give an AI agent your documents to work on.**

[![npm version](https://img.shields.io/npm/v/@docmentis/udoc-mcp)](https://www.npmjs.com/package/@docmentis/udoc-mcp)
[![npm downloads](https://img.shields.io/npm/dm/@docmentis/udoc-mcp)](https://www.npmjs.com/package/@docmentis/udoc-mcp)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](https://github.com/docMentis/docmentis-udoc)

An [MCP](https://modelcontextprotocol.io) server with which an AI agent opens, reads, sees, edits, creates, and saves documents on your computer: Word, PowerPoint, Excel, PDF, images, and more. It opens OpenDocument, Pages, Numbers, and Keynote files too, and saves them as Word, PowerPoint, or Excel files. It runs the same document engine as the docMentis Viewer and Editor, so the agent edits the file itself, as an editor does, and what it doesn't touch stays as it was.

- **You work on it too.** In a client that shows [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), such as Claude Desktop, the document opens beside the conversation in the docMentis Editor. Watch the agent's edits as it makes them, and make your own. In any other client, such as Claude Code, ask to see the document, and you get a link that opens it in your browser.
- **It sees what it makes.** The agent renders pages, slides, and cells as pictures, and checks how its work looks before it saves.
- **Real edits, not rewrites.** Text, tables, shapes, slides, cells and formulas, comments, tracked changes, PDF annotations and form fields, each edit a step it can undo.
- **Nothing else to install.** No Office, no LibreOffice, no Python: the engine is WebAssembly, in the package.

## Set it up

It needs Node.js 22.18 or later. Your MCP client starts it.

**Claude Code**

```sh
claude mcp add --scope user docMentis -- npx -y @docmentis/udoc-mcp
```

**Codex**

```sh
codex mcp add docMentis -- npx -y @docmentis/udoc-mcp
```

**Claude Desktop, Cursor, and others** that take an `mcpServers` list:

```json
{
    "mcpServers": {
        "docMentis": {
            "command": "npx",
            "args": ["-y", "@docmentis/udoc-mcp"]
        }
    }
}
```

**VS Code**, in `.mcp.json` in your workspace's root folder:

```json
{
    "mcpServers": {
        "docMentis": {
            "type": "stdio",
            "command": "npx",
            "args": ["-y", "@docmentis/udoc-mcp"],
            "tools": ["*"]
        }
    }
}
```

[Connect an AI agent](https://www.docmentis.com/docs/guide/connect-an-ai-agent) says where each client keeps its configuration.

Then ask for what you want done: "Tighten the summary in ~/Documents/report.docx, as tracked changes", or "Make a five-slide deck from these notes and save it to my desktop".

## The tools

| Tool              | What it does                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| `open_document`   | Opens a file and gives a handle to it, the names of the tools it has, and a briefing on working with it |
| `create_document` | Opens a new, blank Word document, PowerPoint deck, or Excel workbook                                    |
| `list_documents`  | Lists the documents open, and which have edits that aren't saved                                        |
| `describe_tools`  | Gives what some of a document's tools do and the input they take                                        |
| `read_document`   | Runs one of a document's tools that read it: its structure, its text, a search, a page as a picture     |
| `edit_document`   | Runs one of a document's tools that edit it, or undoes an edit                                          |
| `read_guide`      | Gives a guide to a kind of task, such as designing slides                                               |
| `save_document`   | Saves a document to its file, or to another                                                             |
| `export_document` | Writes a document as a PDF, or the sheets or the view of it named, or a page of it as a PNG or an SVG   |
| `close_document`  | Closes a document                                                                                       |
| `show_document`   | Shows you a document again, at a page or cells, or gives a link to it for your browser                  |

Each type of document has tools of its own, over a hundred for a Word document or a presentation. They aren't in the server's own list, which would fill an agent's context before it opened anything: the agent gets their names as it opens a document, and looks up the ones it needs.

`open_document`, `list_documents`, `describe_tools`, `read_document`, and `read_guide` change nothing, and say so to your client (`readOnlyHint`), so you can let the agent call them without asking you each time. So does `show_document`. `edit_document`, `save_document`, `export_document`, and `close_document` say that they can replace or delete something (`destructiveHint`), so that your client can ask you first.

## The view

A client that shows MCP Apps shows you the document in the docMentis Editor as the agent opens or creates it. The view goes to each edit. Scroll or click in it and it stays where you are, with a button that takes you to the last edit. What you select there is told to the agent, so you can ask it to "make this shorter".

To edit the document yourself, switch the view from View to Edit, or to Review to have your changes tracked. You and the agent can both edit at once, each of you undoes only your own edits, and the agent is told that you've made some. **Save**, Ctrl+S, or Cmd+S on a Mac writes the document to its file, your edits and the agent's. Nothing is written to your file until you or the agent saves. A new document has no file yet, so ask the agent to save it first. **Download** gives you a copy, and leaves the file as it is.

Edits you haven't saved aren't lost when the client closes. Come back to the chat later, and the view opens the document as you left it, and the agent can go on with it, or save it. [Your files](#your-files) says where those edits are kept.

For you to edit in the client, the view has to reach the server on your computer, which Claude Desktop lets it do. Where your client or its browser doesn't, as Chrome doesn't by default, the view follows the agent's edits for you to watch. Where it can't run the engine either, you see the pages as pictures.

### In your browser

A client that doesn't show MCP Apps, such as Claude Code in a terminal, gives you a link instead. Ask to see the document, and open the link in your browser: it's the same view, there to edit and save in too. Ask to see another page, and the tab you have open goes there.

The link works on the computer the server runs on, and until the document is closed. Whoever has it there can read that document, edit it, and save it to its file.

## Your files

The server reads and writes files as you, anywhere you can. It's careful with them:

- An edit is only in the open document until the agent saves it.
- It doesn't replace a file that's there already unless the agent says to overwrite it.
- It doesn't save over a file that changed since it was opened, as when you have saved it from Word meanwhile, unless the agent says to overwrite it.
- It doesn't close a document with unsaved edits unless the agent says to discard them.
- A save that fails halfway leaves the file as it was.

Documents are opened on your computer and never uploaded to docMentis. While one is open, the server keeps a copy of it, with every edit, in a folder only you can read:

| System  | Folder                                    |
| ------- | ----------------------------------------- |
| macOS   | `~/Library/Application Support/docMentis` |
| Windows | `%LOCALAPPDATA%\docMentis`                |
| Linux   | `~/.local/state/docMentis`                |

The copy is deleted when the document is closed, or when the server ends and the file has every edit. One you've seen in the view that has unsaved edits stays, for up to a year, so that you can come back to it. To clear them all, close your client and delete the folder.

Two kinds of unsaved edits aren't there later. A file opened with a password is kept in a temporary folder instead, without the password, and is deleted as the server ends, so save it before you close the client. And an update of this server may not be able to open a copy an earlier version kept, as the format it's in is still in beta, so save what matters before you update.

[The view](#the-view), in your client or your browser, gets the document from an address only your computer can reach, with a secret in it that's new each time. What the agent reads of one, its text and its pictures, goes to the model your client uses, as anything in the conversation does. So does what you select in the view, and which page you're on. The agent knows you there by the user name you're signed in to your computer with.

## Licensing

The server is open source under your choice of MIT or Apache-2.0. It uses [`@docmentis/udoc-wasm`](https://www.npmjs.com/package/@docmentis/udoc-wasm), a separately distributed proprietary document engine, which is free to use, commercially too. Free mode needs an internet connection. Each time a document opens, the engine activates automatically with a free permit from docMentis and reports usage. No document content is sent. Usage reporting covers details such as the document's type and size range, never its content or file name.

A [commercial license](https://www.docmentis.com/licensing) works offline. Set it in the server's `env` in your client's configuration:

```json
{
    "command": "npx",
    "args": ["-y", "@docmentis/udoc-mcp"],
    "env": {
        "UDOC_LICENSE": "YOUR-LICENSE-KEY",
        "UDOC_DOMAIN": "your-licensed-domain.example",
        "UDOC_DISABLE_TELEMETRY": "1"
    }
}
```

`UDOC_DISABLE_TELEMETRY`, which stops usage reporting, is optional, and honored only with a valid license.

The license covers [the view](#the-view) too, in your client and in your browser: the server gives it the license key, so it needs no permit and, with `UDOC_DISABLE_TELEMETRY`, reports nothing. With a license that doesn't include collaboration, the view shows the pages as pictures, which the server renders.

The view bundles other open-source software, whose notices are in `dist/THIRD-PARTY-NOTICES.md`.

A document that uses a font it doesn't embed and udoc doesn't include has it fetched from Google Fonts. Without it, udoc draws a substitute.

## Documentation and support

- [Connect an AI agent](https://www.docmentis.com/docs/guide/connect-an-ai-agent)
- [Supported formats](https://www.docmentis.com/docs/guide/supported-formats)
- [GitHub repository](https://github.com/docMentis/docmentis-udoc)
- [Changelog](https://github.com/docMentis/docmentis-udoc/blob/main/CHANGELOG.md)
- [Report a bug or request a feature](https://github.com/docMentis/docmentis-udoc/issues)
