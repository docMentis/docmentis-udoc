# @docmentis/udoc-mcp

**Give an AI agent your documents to work on.**

[![npm version](https://img.shields.io/npm/v/@docmentis/udoc-mcp)](https://www.npmjs.com/package/@docmentis/udoc-mcp)
[![npm downloads](https://img.shields.io/npm/dm/@docmentis/udoc-mcp)](https://www.npmjs.com/package/@docmentis/udoc-mcp)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](https://github.com/docMentis/docmentis-udoc)

An [MCP](https://modelcontextprotocol.io) server with which an AI agent opens, reads, sees, edits, creates, and saves documents on your computer: Word, PowerPoint, Excel, PDF, images, and more. It runs the same document engine as the docMentis Viewer and Editor, so the agent edits the file itself, as an editor does, and what it doesn't touch stays as it was.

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
| `export_document` | Writes a document as a PDF, or a page of it as a PNG or an SVG                                          |
| `close_document`  | Closes a document                                                                                       |

Each type of document has tools of its own, over a hundred for a Word document or a presentation. They aren't in the server's own list, which would fill an agent's context before it opened anything: the agent gets their names as it opens a document, and looks up the ones it needs.

`open_document`, `list_documents`, `describe_tools`, `read_document`, and `read_guide` change nothing, and say so to your client (`readOnlyHint`), so you can let the agent call them without asking you each time.

## Your files

The server reads and writes files as you, anywhere you can. It's careful with them:

- An edit is only in the open document until the agent saves it.
- It doesn't replace a file that's there already unless the agent says to overwrite it.
- It doesn't save over a file that changed since it was opened, as when you have saved it from Word meanwhile, unless the agent says to overwrite it.
- It doesn't close a document with unsaved edits unless the agent says to discard them.
- A save that fails halfway leaves the file as it was.

Documents are opened on your computer and never uploaded to docMentis. What the agent reads of one, its text and its pictures, goes to the model your client uses, as anything in the conversation does.

## Licensing

The server is open source under your choice of MIT or Apache-2.0. It uses [`@docmentis/udoc-wasm`](https://www.npmjs.com/package/@docmentis/udoc-wasm), a separately distributed proprietary document engine, which is free to use, commercially too. Free use needs network access to `www.docmentis.com`, which authorizes each document as it opens, and reports usage: the document's type and size range, never its content or file name.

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

A document that uses a font it doesn't embed and udoc doesn't include has it fetched from Google Fonts. Without it, udoc draws a substitute.

## Documentation and support

- [Connect an AI agent](https://www.docmentis.com/docs/guide/connect-an-ai-agent)
- [Supported formats](https://www.docmentis.com/docs/guide/supported-formats)
- [GitHub repository](https://github.com/docMentis/docmentis-udoc)
- [Changelog](https://github.com/docMentis/docmentis-udoc/blob/main/CHANGELOG.md)
- [Report a bug or request a feature](https://github.com/docMentis/docmentis-udoc/issues)
