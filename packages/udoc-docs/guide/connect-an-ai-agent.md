---
description: Let Claude, VS Code, Codex, Cursor or any other MCP client read, edit and create Word, PowerPoint, Excel and PDF files on your computer with the docMentis MCP server.
---

# Connect an AI agent

`@docmentis/udoc-mcp` is an [MCP](https://modelcontextprotocol.io) server. With
it, an AI agent opens, reads, edits, creates and saves documents on your
computer. The agent works on the file itself, as the docMentis editor does, so
what it doesn't change stays as it was. It also sees pages, slides and cells as
pictures, to check how its work looks. You don't need Microsoft Office or
LibreOffice.

To give an agent documents in an app you're building, see
[In your own app](#in-your-own-app).

## Add the server

You need Node.js 22.18 or later. Add the server to your MCP client:

::: code-group

```sh [Claude Code]
claude mcp add --scope user docMentis -- npx -y @docmentis/udoc-mcp
```

```json [Claude Desktop]
{
    "mcpServers": {
        "docMentis": {
            "command": "npx",
            "args": ["-y", "@docmentis/udoc-mcp"]
        }
    }
}
```

```json [VS Code]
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

```sh [Codex]
codex mcp add docMentis -- npx -y @docmentis/udoc-mcp
```

```json [Cursor]
{
    "mcpServers": {
        "docMentis": {
            "type": "stdio",
            "command": "npx",
            "args": ["-y", "@docmentis/udoc-mcp"]
        }
    }
}
```

:::

- **Claude Code and Codex:** run the command in a terminal. `claude mcp list` or
  `codex mcp list` then shows the server.
- **Claude Desktop:** open **Settings**, then **Developer**, and click
  **Edit Config** to find `claude_desktop_config.json`. Quit Claude Desktop and
  start it again once you've saved the file.
- **VS Code:** save this as `.mcp.json` in your workspace's root folder. To have
  the server in every workspace, run **MCP: Add Server** from the Command
  Palette instead.
- **Cursor:** save this as `~/.cursor/mcp.json`, or as `.cursor/mcp.json` in a
  project to have the server only there.

Any other client that runs local MCP servers takes the same command, `npx`, and
arguments, `-y @docmentis/udoc-mcp`. The first start downloads the server, so it
takes longer than the next ones.

## Ask for what you want

Say which file, and what you want done with it:

- "List the dates I have to act on in ~/Documents/lease.pdf."
- "Tighten the summary in ~/Documents/report.docx, as tracked changes."
- "Make a five-slide deck from these notes and save it to my desktop."
- "Add each month's growth to ~/Documents/budget.xlsx, as formulas."

Comments and tracked changes the agent makes are signed with its client's name.

## What the agent can do

| Document   | It can                                                                                                                                     | It can't yet                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Word       | Edit text, tables, headers and footers, add pictures, apply styles, suggest edits as tracked changes, comment, and make and fill templates | Add a text box, or change footnotes or a style itself                            |
| PowerPoint | Add, move and delete slides, edit text, tables, shapes and speaker notes, add pictures, comment, and make and fill templates               | Add a chart, or change the theme, the slide master, animations or transitions    |
| Excel      | Write values and formulas, format cells, add and delete rows, columns and sheets, and comment                                              | Add or change charts, pictures, tables or conditional formats, or sort or filter |
| PDF        | Edit text, add, move, turn and delete pages, draw shapes, add pictures, notes, highlights and stamps, and fill in forms                    | Add a link or a bookmark                                                         |
| Images     | Turn, flip, crop and resize them                                                                                                           | Draw on them, or change their colors                                             |

It can also save a document as a PDF, or a page as a PNG or an SVG.

To have it add a picture, say where the picture's file is: "Put
~/Pictures/logo.png at the top of the first slide." The agent gives the server
the path, and the server reads the file.

[Supported formats](/guide/supported-formats) lists the other documents that
open, such as OpenDocument and Office 97–2003 files, and the format each saves
in. Video, audio and web content don't open here, and a project schedule opens
but the agent can't read it yet.

## Your files

The server reads and writes files as you, anywhere you can. An edit changes only
the open document until the agent saves it, and the server refuses to do these
things unless the agent says to:

- Replace a file that's already there.
- Save over a file that has changed since it was opened, for example because you
  saved it from Word in the meantime.
- Close a document with unsaved edits.

::: tip Approve reading once, and edits each time
The tools that only read tell your client so: `open_document`, `list_documents`,
`describe_tools`, `read_document` and `read_guide`. If your client asks before
each tool call, you can allow those and still be asked about `edit_document`,
`save_document` and the rest.
:::

Documents are never uploaded to docMentis. What the agent reads of one, its text
and its pictures, goes to the AI model your client uses.

## License key

You don't need a license key. Free usage requires online authorization and
anonymous usage reporting, so the server has to be able to reach
`https://www.docmentis.com`. With a commercial license, give the server its key
and the domain it was issued for as environment variables:

::: code-group

```json [Configuration file]
{
    "mcpServers": {
        "docMentis": {
            "command": "npx",
            "args": ["-y", "@docmentis/udoc-mcp"],
            "env": {
                "UDOC_LICENSE": "YOUR-LICENSE-KEY",
                "UDOC_DOMAIN": "your-licensed-domain.example"
            }
        }
    }
}
```

```sh [Claude Code]
claude mcp add --scope user \
    --env UDOC_LICENSE=YOUR-LICENSE-KEY \
    --env UDOC_DOMAIN=your-licensed-domain.example \
    --transport stdio docMentis -- npx -y @docmentis/udoc-mcp
```

:::

To stop usage reporting too, which only a commercial license allows, set
`UDOC_DISABLE_TELEMETRY` to `1`.

## In your own app

An agent you build into your app doesn't need the MCP server. The viewer, the
editor and `@docmentis/udoc-node` give it the same document tools:

- `listTools` lists the tools for the open document, each with a description and
  a JSON Schema to pass to your model.
- `callTool` runs the one the model picks.
- [`agentBriefing`](/api/Common/functions/agentBriefing) gives what the model
  should know about the document's type, for its system prompt.

In the browser they're on the
[viewer and the editor](/api/Common/classes/UDocBase#listtools), where the agent
works on the document the person has open. In Node they're on
[`UDocSession`](/api/udoc-node/interfaces/UDocSession#listtools).
