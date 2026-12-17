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

## Work on it together

In a client that shows MCP Apps, such as Claude Desktop, the document opens
beside the conversation as soon as the agent opens or creates it. You don't have
to set anything up.

- **Follow the edits.** The view goes to each change as the agent makes it. If
  you scroll or click in the view, it stays where you are. To catch up, click
  **Go to the last edit**.
- **Point at things.** Select text, cells or a shape in the view, and the agent
  knows what you mean by "this": "Make this shorter", for example.
- **Bring the view back.** In a long conversation, ask the agent to show you the
  document again. You can name a page, a slide or a sheet. If you've closed the
  panel beside the conversation, Claude Desktop puts the view in the
  conversation instead. Use the button at the top of it to open it larger.

You can edit the document there too, while the agent works on it:

1. In the view's toolbar, switch from **View** to **Edit**, or to **Review** to
   have your changes tracked.
2. Make your changes. The agent is told that you've edited the document, and
   works on it with your changes in it. Undo takes back only your own edits.
3. Click **Save**, or press Ctrl+S, or Cmd+S on a Mac. The file then has your
   edits and the agent's. A new document has no file yet, so ask the agent to
   save it, and say where.

To get a copy instead, and leave the file as it is, click **Download**.

Nothing is written to the file until you or the agent saves it. If something
else has changed the file since it was opened, **Save** doesn't write over it
until you click **Replace the file**.

### Come back to it later

You can close the client without saving. When you go back to the conversation,
the view opens the document as you left it, with your edits and the agent's, and
you can save it then, or ask the agent to.

Unsaved edits are kept on your computer for up to a year, except in two cases:

- **Files with a password.** Save these before you close the client.
- **Updates.** A new version of the server may not open what an earlier one kept,
  so save anything that matters before you update.

### What the view needs

To let you edit, the view has to reach the server on your computer. Claude
Desktop allows that. In a client that doesn't, such as one in a Chrome tab, the
view follows the agent's edits and you can't make your own there.

If your client doesn't allow the document engine to run, the view shows each
page as a picture.

### In your browser

Claude Code in a terminal, and other clients that don't show MCP Apps, can't put
the document beside the conversation. Ask to see it there, and the agent gives
you a link. Open the link in your browser to follow the edits, make your own and
save them, as above. What you select there, the agent can look up when you say
"this". Ask to see another page, and the tab you have open goes to it.

The link works only on the computer the server runs on, and only until the
document is closed. Whoever opens it there can read, edit and save that
document.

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
`describe_tools`, `read_document`, `read_guide` and `show_document`. If your
client asks before each tool call, you can allow those and still be asked about
`edit_document`, `save_document` and the rest.
:::

The server keeps a copy of each document it has open, in a folder only you can
read: `~/Library/Application Support/docMentis` on a Mac,
`%LOCALAPPDATA%\docMentis` on Windows, and `~/.local/state/docMentis` on Linux.
The copy goes once the document is closed, or the client is and the file has
every edit. Otherwise it stays for you to come back to. To clear what's there,
close your client and delete the folder.

Documents are never uploaded to docMentis. What the agent reads of one, its text
and its pictures, goes to the AI model your client uses. So do the page you're on
in the view and what you select there.

## Engine activation {#license-key}

Free mode needs no license key, but it does need an internet connection. Each
time the MCP server opens a document, the engine activates automatically with a
free permit from `https://www.docmentis.com` and reports usage. No document
content is sent.

With a commercial license, set the license key and its licensed domain using the
environment variables below.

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

The license covers the server. The view runs in your client, where it opens
documents in free mode, so it needs to reach `https://www.docmentis.com` too.
With usage reporting stopped, the view shows pictures the server makes instead,
and reports nothing.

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
