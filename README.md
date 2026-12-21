# docMentis udoc

**Any document, right in your application.**

Build document viewing, rich interaction, editing, collaboration, and automation into your applications with docMentis. Work with PDF, Word, PowerPoint, Excel, their 97–2003 files, OpenDocument, Pages, Numbers, Keynote, and 80+ formats in all, powered by a single high-fidelity document engine built in Rust and WebAssembly.

Embed a ready-to-use document viewer or editor that runs directly in the browser, with no dedicated document processing server required. Use the same engine in Node.js, command-line workflows, and optional self-hosted document services, or give it to an AI agent through the MCP server.

**Open-source packages. Free-to-use engine. Commercial applications included.**

[Website](https://www.docmentis.com/) · [Viewer Demo](https://www.docmentis.com/demo?mode=view) · [Editor Demo](https://www.docmentis.com/demo?mode=edit) · [Documentation](https://www.docmentis.com/docs) · [Licensing](https://www.docmentis.com/licensing)

[![Viewer on npm](https://img.shields.io/npm/v/@docmentis/udoc-viewer?label=viewer)](https://www.npmjs.com/package/@docmentis/udoc-viewer)
[![Editor on npm](https://img.shields.io/npm/v/@docmentis/udoc-editor?label=editor)](https://www.npmjs.com/package/@docmentis/udoc-editor)
[![Package licenses: MIT or Apache-2.0](https://img.shields.io/badge/packages-MIT%20OR%20Apache--2.0-blue)](#licensing)

<p align="center">
  <a href="https://www.docmentis.com/demo?mode=view"><img src=".github/assets/viewer.jpg" width="49%" alt="The docMentis Viewer showing a NASA fact sheet PDF on Hubble's mission operations."></a>
  <a href="https://www.docmentis.com/demo?mode=edit"><img src=".github/assets/editor.jpg" width="49%" alt="The docMentis Editor co-editing a Word report, with a collaborator's live selection marked with their name."></a>
</p>
<p align="center"><sub>The Viewer on a PDF and the Editor co-editing a Word document, both in the browser. Select either to open its demo.</sub></p>

## Why docMentis?

- **One engine, many formats.** View PDF, Office documents, 97–2003 binary files included, OpenDocument files, and Pages, Numbers and Keynote files without converting them to HTML or PDF first. The engine implements its own document model, layout, and rendering rather than wrapping PDF.js, LibreOffice, or a collection of format-specific libraries.
- **More than a viewer.** Give users rich document interaction, including search, precise text selection, comments, PDF annotations, form filling, and full PowerPoint presentation capabilities.
- **Native-format revision.** Edit supported documents and save changes in their original formats while preserving untouched content, rather than rebuilding the entire document.
- **Collaboration built in.** Co-edit in real time, work offline, and merge changes on reconnection. Connect peers directly or use your own document server.
- **Client-side document processing.** Rendering and editing run in the browser. Your application controls document storage and sharing. Add server infrastructure only when your workflow needs it.
- **Built for integration.** Use customizable JavaScript and TypeScript components with any framework, or work directly through headless APIs. The same engine also powers Node.js and CLI workflows.
- **Ready for AI agents.** An agent reads, edits, and checks documents with tools built for it, in your own application or through an MCP server in clients such as Claude and VS Code.

## Choose a package

| Package                                          | What it does                                                                  | Resources                                                                                                                    |
| ------------------------------------------------ | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [`@docmentis/udoc-viewer`](packages/udoc-viewer) | Embed a universal document viewer with rich interaction and presentation.     | [Product](https://www.docmentis.com/products/viewer) · [npm](https://www.npmjs.com/package/@docmentis/udoc-viewer)           |
| [`@docmentis/udoc-editor`](packages/udoc-editor) | Revise documents, review changes, collaborate, and build dynamic templates.   | [Product](https://www.docmentis.com/products/editor) · [npm](https://www.npmjs.com/package/@docmentis/udoc-editor)           |
| [`@docmentis/udoc-node`](packages/udoc-node)     | Render, convert, and process documents programmatically in Node.js.           | [Product](https://www.docmentis.com/products/node) · [npm](https://www.npmjs.com/package/@docmentis/udoc-node)               |
| [`@docmentis/udoc-cli`](packages/udoc-cli)       | Automate document processing in terminals, scripts, and CI pipelines.         | [Product](https://www.docmentis.com/products/cli) · [npm](https://www.npmjs.com/package/@docmentis/udoc-cli)                 |
| [`@docmentis/udoc-server`](packages/udoc-server) | Self-host document streaming, storage, collaboration, and version management. | [Product](https://www.docmentis.com/products/server) · [npm](https://www.npmjs.com/package/@docmentis/udoc-server)           |
| [`@docmentis/udoc-mcp`](packages/udoc-mcp)       | Let AI agents read, edit, and create documents on your computer, over MCP.    | [Guide](https://www.docmentis.com/docs/guide/connect-an-ai-agent) · [npm](https://www.npmjs.com/package/@docmentis/udoc-mcp) |

Two foundational packages support the product family:

- [`@docmentis/udoc-ui`](packages/udoc-ui) — shared open-source UI components used by the Viewer and Editor.
- [`@docmentis/udoc-wasm`](https://www.npmjs.com/package/@docmentis/udoc-wasm) — the separately distributed proprietary document engine.

## Quick start

### Embed a document viewer

```sh
npm install @docmentis/udoc-viewer
```

Give the Viewer a container with a defined height:

```html
<div id="udoc" style="height: 100vh"></div>
```

```ts
import { UDocViewer } from "@docmentis/udoc-viewer";

const viewer = await UDocViewer.create(document.getElementById("udoc")!);
await viewer.open("/report.pdf");
```

The Viewer accepts URLs, `File` and `Blob` objects, and `Uint8Array` document bytes. Use a document URL that your application can access. Call `viewer.destroy()` when the component is no longer needed.

[Try the Viewer](https://www.docmentis.com/demo?mode=view) · [Browser integration guide](https://www.docmentis.com/docs/guide/quick-start)

### Embed a document editor

```sh
npm install @docmentis/udoc-editor
```

With the same container setup:

```ts
import { UDocEditor } from "@docmentis/udoc-editor";

const editor = await UDocEditor.create(document.getElementById("udoc")!);
await editor.open("/report.docx");
```

Call `editor.destroy()` when the component is no longer needed. No separate installation of Microsoft Office or a document rendering server is required for these browser integrations.

[Try the Editor](https://www.docmentis.com/demo?mode=edit) · [Explore the Editor](https://www.docmentis.com/products/editor)

### Process documents in Node.js

```sh
npm install @docmentis/udoc-node
```

Convert a Word document to PDF and render a preview of its first page:

```ts
import { readFile, writeFile } from "node:fs/promises";
import { UDocNode } from "@docmentis/udoc-node";

const udoc = await UDocNode.create();
const doc = await udoc.open(await readFile("report.docx"));

try {
    await writeFile("report.pdf", await doc.exportToBytes("pdf"));
    const png = await doc.exportPageToBytes(0, { png: { scale: 2 } });
    await writeFile("page-1.png", png);
} finally {
    await doc.close();
}
```

[Explore Node](https://www.docmentis.com/products/node)

### Process documents from the command line

```sh
npm install -g @docmentis/udoc-cli

# Count pages
udoc page-count report.docx

# Convert to PDF
udoc export report.docx --out report.pdf

# Render the first page as a PNG
udoc render report.docx --page 1 --scale 2 --out page-1.png
```

[Explore CLI](https://www.docmentis.com/products/cli)

### Run your own document server

```sh
npm install -g @docmentis/udoc-server
udoc-server --port 8080 --data-dir ./udoc-data
```

Use the Server when you need centralized document storage, streaming, remote collaboration, or version management. It can run standalone or be integrated into your Node.js application. The Server does not authenticate users itself, so add authentication and access control for your deployment before exposing it to users.

[Explore Server](https://www.docmentis.com/products/server)

### Give an AI agent your documents

Add the Model Context Protocol (MCP) server to Claude Code:

```sh
claude mcp add --scope user docMentis -- npx -y @docmentis/udoc-mcp
```

Then ask for what you want, such as "Tighten the summary in ~/Documents/report.docx, as tracked changes". The agent opens, edits, and saves the files on your computer. Claude Desktop, VS Code, Codex, Cursor, and other MCP clients work too.

To build an agent into your own application, use `listTools` and `callTool` in the Viewer, the Editor, or Node.

[Set up the MCP server](https://www.docmentis.com/docs/guide/connect-an-ai-agent)

## Supported formats

The Viewer supports 80+ formats and content types, combining native document processing with media and web extensions.

| Category               | Formats                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| PDF                    | PDF                                                                                            |
| Word                   | DOCX, DOCM, DOTX, DOTM, RTF                                                                    |
| PowerPoint             | PPTX, PPTM, POTX, POTM, PPSX, PPSM                                                             |
| Excel and tabular data | XLSX, XLSM, XLTX, XLTM, CSV, TSV, PSV                                                          |
| Office 97–2003         | DOC, DOT, PPT, POT, PPS, XLS, XLT                                                              |
| OpenDocument           | ODT, ODS, ODP, ODG, their templates OTT, OTS, OTP, OTG, and flat FODT, FODS, FODP, FODG        |
| iWork                  | Pages, Numbers and Keynote files, their templates and Keynote themes                           |
| Text and email         | Plain text, Markdown, HTML, EML                                                                |
| Project schedules      | Microsoft Project MPP and XML, Primavera P6 XER and XML                                        |
| Images and graphics    | JPEG, PNG, GIF, BMP, TIFF, WebP, SVG, EMF, WMF                                                 |
| Video and audio        | MP4, M4V, MOV, WebM, MP3, M4A, AAC, WAV, Ogg, Opus, FLAC, HLS and DASH streams, YouTube, Vimeo |
| Web and extensions     | Web pages, Canva, Google Docs, Sheets and Slides, and your own document types                  |

Media and web integrations extend the interactive Viewer and are not native document formats supported by every runtime. Editing, saving, and export capabilities vary by format. Office 97–2003, RTF, OpenDocument and iWork files open and can be edited, and save in the matching modern Office format: a `.doc`, `.rtf`, `.odt` or `.pages` as `.docx`, an `.xls`, `.ods` or `.numbers` as `.xlsx`, and a `.ppt`, `.odp`, `.odg` or `.key` as `.pptx`. Project schedules open view only.

See the [supported formats matrix](https://www.docmentis.com/docs/guide/supported-formats) for details and limitations.

## Capabilities

### View, present, and interact

- High-fidelity PDF, Word, PowerPoint, Excel, OpenDocument, Pages, Numbers, and Keynote viewing, Office 97–2003 files included, with thumbnails, outlines, layers, search, text selection, and copying.
- Word layout, spreadsheet formula recalculation, charts, and conditional formatting.
- PowerPoint slideshow playback, transitions and animations including Morph, speaker notes, and presenter view.
- Printing, downloading, PDF export, and configurable watermarks.
- Video and audio playback, HLS and DASH streams included, and YouTube, Vimeo, Canva, Google, and web page embeds beside your documents.

### Annotate, comment, and review

- Threaded comments anchored to document content across PDF and modern Office formats.
- PDF markup, drawing, stamps, notes, and interactive form filling.
- Native Word tracked changes with acceptance and rejection controls.

### Edit and collaborate

- Native-format editing of supported PDF, Word, PowerPoint, Excel, and image documents.
- Editing of Office 97–2003, RTF, OpenDocument, and iWork files, saved in the matching modern Office format.
- Format-specific editing tools for text, pages, shapes, cells, tables, and images.
- Real-time co-editing with live selections, plus offline editing and merging on reconnection.
- Peer-to-peer collaboration or remote collaboration through the optional Server.

The Editor is designed for embedded document revision and review workflows. It is not intended to reproduce every authoring capability of Microsoft Office.

### Templates and automation

- Create dynamic DOCX and PPTX templates with variables, repeating content, conditional logic, and choices.
- Preview template data interactively or generate documents through APIs.
- Derive schemas from templates to support structured input and validation.

### Programmatic processing and document services

- Open and inspect documents, render pages as PNG or SVG, and convert documents to PDF.
- Work with the document engine through APIs in the browser or Node.js, or automate tasks through the CLI.
- Give AI agents tools to read, edit, and render documents, through the MCP server or in your own application.
- Self-host document streaming, remote collaboration, storage, checkpoints, versions, branches, and merging.

## Architecture

The product packages provide different interfaces to the same document engine. Choose only the packages your workflow needs.

| Layer        | Components                                |
| ------------ | ----------------------------------------- |
| Interactive  | Viewer · Editor                           |
| Programmatic | Node · CLI · Server · MCP server          |
| Foundation   | Shared Rust / WebAssembly document engine |

The Viewer and Editor render documents on the user's device. Node and CLI provide independent programmatic processing, the MCP server runs on the computer of the person using the agent, and Server provides optional document infrastructure. Browser-based rendering and editing do not depend on udoc-server.

The `.udoc` package format and the Server's version history built on it are currently in beta. Retain important originals in their native formats; cross-version compatibility of persisted `.udoc` packages is not yet guaranteed. See [format documentation](https://www.docmentis.com/docs/guide/supported-formats#the-udoc-format) for details.

<!-- The packages' READMEs, on npm too, link here by this section's earlier name. -->

<a id="open-source-packages-shared-runtime"></a>

## Licensing

**Free, with every feature — commercial applications included.**

The source code in this repository is available under your choice of [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE). The packages use the separately distributed proprietary document engine, governed by the docMentis WASM Runtime License. The open-source package licenses do not change the engine's license.

Every engine capability is available in free mode, subject to the runtime license terms. Free mode needs an internet connection. Each time a document opens, the engine activates automatically with a free permit from docMentis and reports usage. No document content is sent. No license key is required. The Viewer and Editor display docMentis branding.

Commercial engine licenses are available for customers who need offline operation, branding removal, or the ability to disable usage reporting. Licensing is based on engine capabilities rather than individual packages, within the agreed deployment scope.

|                              | Free mode                     | Commercial engine license   |
| ---------------------------- | ----------------------------- | --------------------------- |
| Engine capabilities          | Every feature                 | Based on selected tier      |
| Engine activation            | Online, at each document open | Offline, with a license key |
| Branding (Viewer and Editor) | Required                      | Can be removed              |
| Usage reporting              | Required                      | Can be disabled             |

Usage reporting is enabled by default, including with a commercial license. It must be explicitly disabled through configuration, and that option is effective only with a valid commercial license.

The four cumulative commercial tiers are:

| Tier          | Capabilities                                     |
| ------------- | ------------------------------------------------ |
| View          | Viewing, presentation, rendering, and conversion |
| Interact      | Adds annotations, comments, and form filling     |
| Edit & Review | Adds editing and tracked changes                 |
| Complete      | Adds collaboration and document automation       |

[Compare licenses](https://www.docmentis.com/licensing) · [Contact licensing](mailto:licensing@docmentis.com)

## Documentation and examples

- [Quick start](https://www.docmentis.com/docs/guide/quick-start) — integrate the Viewer or Editor and configure the engine.
- [Developer documentation and API reference](https://www.docmentis.com/docs) — guides and references for the product family.
- [Supported formats](https://www.docmentis.com/docs/guide/supported-formats) — viewing, editing, and export support by format.
- [Connect an AI agent](https://www.docmentis.com/docs/guide/connect-an-ai-agent) — set up the MCP server in Claude, VS Code, Codex, Cursor, and other clients.
- [Examples](examples) — sample applications using React, Next.js, Vue, Nuxt, Svelte, Angular, and plain JavaScript.
- [Changelog](CHANGELOG.md) — release history and changes.

## Development and contributing

This repository contains the open-source product packages, shared UI, examples, and developer documentation.

```sh
npm install
npm run build
npm run dev
npm test
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines, [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations, and [SECURITY.md](SECURITY.md) for security reporting.

Have a question, found a bug, or need a capability? [Open an issue](https://github.com/docMentis/docmentis-udoc/issues).

If docMentis is useful in your application, consider starring the repository.
