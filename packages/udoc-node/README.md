# @docmentis/udoc-node

**Process documents in Node.js.**

[![npm version](https://img.shields.io/npm/v/@docmentis/udoc-node)](https://www.npmjs.com/package/@docmentis/udoc-node) [![npm downloads](https://img.shields.io/npm/dm/@docmentis/udoc-node)](https://www.npmjs.com/package/@docmentis/udoc-node) [![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](https://github.com/docMentis/docmentis-udoc)

Render document pages, convert Word and PowerPoint files to PDF, edit native documents, and generate documents from data-driven templates — directly in your Node.js application.

Work with PDF, Word (DOCX), PowerPoint (PPTX), Excel (XLSX), their 97–2003 files, OpenDocument, Pages, Numbers, Keynote, email, images, and more, 60+ document formats in all, through the same high-fidelity Rust/WebAssembly document engine that powers the docMentis Viewer and Editor. No browser, headless Chromium, Microsoft Office, or LibreOffice installation is required for native document processing.

**Open-source package. Free-to-use engine. Commercial applications included.**

[Product overview](https://www.docmentis.com/products/node) · [API reference](https://www.docmentis.com/docs/api/udoc-node) · [Supported formats](https://www.docmentis.com/docs/guide/supported-formats) · [GitHub](https://github.com/docMentis/docmentis-udoc) · [Licensing](https://www.docmentis.com/licensing)

## Why udoc-node?

- **One engine, many formats.** Use a single API for native PDF, Office, OpenDocument, iWork, text, email, and image processing instead of integrating a different conversion library for every format.
- **Consistent rendering across your application.** The browser Viewer and your Node.js services share the same layout and rendering engine. With equivalent fonts and settings, backend previews and browser views can use the same document interpretation.
- **More than conversion.** Modify supported documents through typed commands, then save them in their native formats.
- **Preserve untouched content.** Use delta saving for Office documents and incremental saving for PDF when the original file is available.
- **Designed for asynchronous services.** Each open document has its own worker-thread session, keeping document composition and rendering off the caller's event loop.
- **Document automation and collaboration.** Generate Word documents and PowerPoint presentations from structured data, or synchronize document changes with other peers using the shared engine.

## Quick start

Install the package:

```bash
npm install @docmentis/udoc-node
```

Create `convert.mjs` alongside a sample `report.docx`:

```js
import { readFile, writeFile } from "node:fs/promises";
import { UDocNode } from "@docmentis/udoc-node";

const udoc = await UDocNode.create();
const session = await udoc.open(await readFile("report.docx"));

try {
    const pdf = await session.exportToBytes("pdf");
    await writeFile("report.pdf", pdf);
} finally {
    await session.close();
}
```

```bash
node convert.mjs
```

That's it. The engine detects the source format from the supplied bytes. Plain text, Markdown, CSV, TSV, PSV and email files have no signature to detect, so name their format: `udoc.open(bytes, { format: "csv" })`. Name a Pages or Numbers template's or a Keynote theme's too (`"template"`, `"nmbtemplate"`, `"kth"`), or it opens as the app's document. Free mode needs an internet connection. Each time a document opens, the engine activates automatically with a free permit from docMentis and reports usage. No document content is sent.

## Requirements

- Node.js 22.18 or later.
- An ES module: load it with `import`, or with `await import()` from CommonJS.
- No native add-ons, browser or office suite: the engine is WebAssembly, in the `@docmentis/udoc-wasm` dependency, and each session runs on a `worker_threads` worker.
- In free mode, network access to `www.docmentis.com` each time a document opens. Network access to Google Fonts, unless you turn it off. With a commercial license and local fonts, processing runs offline.

## What can you build?

| Use case                 | What udoc-node provides                                                           |
| ------------------------ | --------------------------------------------------------------------------------- |
| Document conversion      | Export any supported document to PDF                                              |
| Thumbnails and previews  | Render individual pages as PNG or SVG                                             |
| Document inspection      | Identify source formats and count pages                                           |
| Native document revision | Execute document commands and save changes in the original format where supported |
| Document generation      | Populate DOCX and PPTX templates from structured data                             |
| Watermarked exports      | Overlay text, graphics, or images on rendered output                              |
| Batch processing         | Process files in background jobs and automated pipelines                          |
| Collaborative workflows  | Exchange document updates and work with documents managed by udoc-server          |

## Supported formats

The Node package processes the native document formats supported by the shared engine, including:

| Family                | Examples                                                           |
| --------------------- | ------------------------------------------------------------------ |
| PDF                   | `.pdf`                                                             |
| Word                  | `.docx`, `.docm`, `.dotx`, `.dotm`, `.rtf`                         |
| PowerPoint            | `.pptx`, `.pptm`, `.potx`, `.potm`, `.ppsx`, `.ppsm`               |
| Excel                 | `.xlsx`, `.xlsm`, `.xltx`, `.xltm`                                 |
| Office 97–2003        | `.doc`, `.dot`, `.ppt`, `.pot`, `.pps`, `.xls`, `.xlt`             |
| OpenDocument          | `.odt`, `.ods`, `.odp`, `.odg`, their templates and flat XML files |
| iWork                 | `.pages`, `.numbers`, `.key`, their templates and Keynote themes   |
| Text and tabular data | `.txt`, `.md`, `.html`, `.csv`, `.tsv`, `.psv`                     |
| Email                 | `.eml`                                                             |
| Project schedules     | `.mpp`, `.xer`, `.xml`                                             |
| Images and graphics   | JPEG, PNG, GIF, BMP, TIFF, WebP, SVG, EMF, WMF                     |

These are 60+ document formats. The docMentis ecosystem supports 80+, adding browser-side media and web extensions, which are not native Node processing formats. Editing, native saving and export capabilities vary by format. An Excel 97–2003 `.xls`, an OpenDocument spreadsheet `.ods` or a Numbers spreadsheet `.numbers` opens and saves as `.xlsx`, a PowerPoint 97–2003 `.ppt`, an OpenDocument presentation `.odp` or drawing `.odg` or a Keynote presentation `.key` as `.pptx`, and a Word 97–2003 `.doc`, an RTF file, an OpenDocument text `.odt` or a Pages document `.pages` as `.docx`. A Microsoft Project or Primavera P6 schedule opens view only, and saves as a udoc package, or unedited as its own file.

See [Supported formats](https://www.docmentis.com/docs/guide/supported-formats) and the [Node API reference](https://www.docmentis.com/docs/api/udoc-node) for details.

## Render document pages

Create thumbnails, full-size previews or vector output without rasterizing an entire document. Page indices are zero-based.

The following snippets use the `udoc`, `session`, and filesystem imports from the quick start; run them before closing the session, or open a new session as appropriate.

```js
const png = await session.exportPageToBytes(0, {
    png: { scale: 2 },
});
await writeFile("preview.png", png);

const svg = await session.exportPageToBytes(0, "svg");
await writeFile("preview.svg", svg);
```

PNG scale is measured in pixels per document point: scale 1 corresponds to 72 DPI, and scale 2 to 144 DPI. When a document requires pagination, the engine lays out pages through the requested page rather than composing every subsequent page first.

To get the total page count:

```js
console.log(await session.pageCount());
```

Counting pages may require laying out the whole document. Reuse the session to avoid repeating work.

Both calls use the view the document shows in, at first the one it opens in: a workbook's is the sheet it was saved on, a worksheet's grid being one page, and a Markdown, HTML, text or email file's is one page as tall as its text. To see another, show it first:

```js
await session.goToSheet(1); // the second sheet of a workbook
await session.setSheetView("pageLayout"); // the pages that sheet prints on
```

`setPresentationView("notesPage")`, `setWordprocessingView("pages")` and `setProjectLayout("pageLayout")` do the same for the other document types. `setProjectView("resource")` shows a project schedule's resources in place of its tasks, and `setProjectView("taskUsage")` and `setProjectView("resourceUsage")` show the tasks or the resources with their hours of work over time. `setProjectView("resourceHistogram")` shows the resources' hours as bars, against what each can do, `setProjectView("networkDiagram")` shows the tasks in boxes joined by their dependencies, and `setProjectView("calendar")` shows them as bars over the days of each month. None of them changes what a PDF export holds.

## Export to PDF or save in the original format

Exporting and saving are different operations:

```js
// Render the document into a PDF.
await writeFile("report.pdf", await session.exportToBytes("pdf"));

// Save the document in its original format (DOCX in this example).
await writeFile("revised.docx", await session.saveToBytes());
```

PDF export produces a fixed-layout rendering of the document's pages, and every supported document type exports. A workbook prints every sheet, each worksheet on paper as Excel's Page Layout view lays it out, or the sheets the call names by their zero-based indices: `exportToBytes("pdf", { sheets: [0, 2] })`. A project schedule prints its task table beside its Gantt chart on landscape pages, with the whole timescale fitted to one page wide. The paper is US Letter unless the call names another, as `exportToBytes("pdf", { paper: "a4" })` does. With `{ view: "resource" }` it prints the schedule's resources instead, with `{ view: "taskUsage" }` the tasks and the resources on each beside their hours of work over time, with `{ view: "resourceUsage" }` the resources and their tasks beside theirs, with `{ view: "resourceHistogram" }` the resources beside bars of their hours, with `{ view: "networkDiagram" }` the tasks in boxes joined by their dependencies, and with `{ view: "calendar" }` the tasks as bars over the days of each month. A presentation exports its slides, or with `{ view: "notesPage" }` a page for each slide with its notes under it. Native saving retains the editable document structure.

Use `saveToBytes` with a [SaveOptions](https://www.docmentis.com/docs/api/udoc-node/interfaces/SaveOptions) object to explicitly select a compatible output format or saving strategy:

```js
const revised = await session.saveToBytes({
    format: "docx",
    strategy: "delta",
});
await writeFile("revised.docx", revised);
```

| Strategy      | What it writes                                                        | Default for                                                                                          |
| ------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `delta`       | The original Office file, with only the changed parts written over it | Word, PowerPoint and Excel files                                                                     |
| `incremental` | The original PDF's bytes unchanged, with the changes appended         | PDF                                                                                                  |
| `rewrite`     | The whole document, afresh                                            | Text, Markdown, HTML, CSV, TSV, PSV and images; a save to another format; a session with no original |

The delta example assumes a session opened from original DOCX bytes. By default, the engine selects an appropriate strategy for the source format and available original content. PDF incremental saving retains the original signed bytes, but does not guarantee signature validity after arbitrary edits.

The other strategies leave a signed PDF's signatures out. Such a save rejects with a `UDocError` whose `code` is `"signaturesWouldBreak"`, unless you pass `breakSignatures: true`. `saveImpact` takes the same `format` and `strategy` and says beforehand what would go, for you to ask about first:

```js
const { brokenSignatures } = await session.saveImpact({ strategy: "rewrite" });
if (brokenSignatures.length === 0 || (await confirmed(brokenSignatures))) {
    await writeFile("copy.pdf", await session.saveToBytes({ strategy: "rewrite", breakSignatures: true }));
}
```

An incremental save keeps the signatures, but one of them may not permit what was changed, such as a page after a certification that permits only filling in the form. A PDF reader then says so. `saveImpact` lists those as `violatedSignatures`; such a save isn't refused.

Native saving is not an arbitrary cross-format converter: it saves only to formats of the document's own type. A Word document saves as DOCX, DOTX, plain text, Markdown or HTML, for example, but becomes a PDF only by export.

`saveToPackage()` saves the document as an internal `.udoc` package, which `udoc.open` reopens. A reopened package holds no original file, so it saves by `rewrite`. The `.udoc` format is in beta, so keep documents in their own format.

## Edit documents

`execute` runs the same typed commands the docMentis Editor issues, each one undo step. This accepts every tracked change in a Word document and saves it as DOCX:

```js
const draft = await udoc.open(await readFile("contract.docx"));
try {
    await draft.execute({
        wordprocessing: { acceptAllRevisions: { shownOnly: false } },
    });
    await writeFile("contract-final.docx", await draft.saveToBytes());
} finally {
    await draft.close();
}
```

Commands that target one paragraph, shape or form field name it by an id the engine assigns when it loads the document, and udoc-node has no call that lists those ids. From Node, run the commands that act on the whole document, such as accepting or rejecting every tracked change, turning change tracking on or off, and the template commands below. See [UDocSession](https://www.docmentis.com/docs/api/udoc-node/interfaces/UDocSession) for the available operations.

## Generate documents from templates

Author reusable DOCX or PPTX templates in the [docMentis Editor](https://www.docmentis.com/products/editor), then populate their bindings in Node.js. Template definitions can include variables, repeated content, conditions and choices.

```js
const template = await udoc.open(await readFile("proposal-template.docx"));
try {
    const bindings = await template.bindings();
    console.dir(bindings, { depth: null });

    // Match the keys and structure defined in your template.
    const data = {
        customer: "Example Company",
        project: "Annual review",
    };

    await template.execute({ automation: { applyData: { data } } });

    await writeFile("proposal.docx", await template.saveToBytes());
    await writeFile("proposal.pdf", await template.exportToBytes("pdf"));
} finally {
    await template.close();
}
```

Inspect the binding report to build data-entry forms or check incoming data against the template's schema.

A document whose text already holds tags such as `{{customer}}` becomes a template with `execute({ automation: "makeTemplate" })`, the command the Editor's Template button runs. `applyData` fills only a template: a plain document is left unchanged. A template kept as `.dotx` or `.potx` saves in that format unless you name another, as in `saveToBytes({ format: "docx" })`.

## Passwords, fonts and watermarks

**Protected documents.** A PDF, or a Word, PowerPoint or Excel file, protected by a password opens waiting for it. Check `session.needsPassword` and call `await session.authenticate(password)` with an authorized password before processing. Authentication returns a boolean; handle failure before proceeding. A Word, PowerPoint or Excel file opened with no format has no `docType` or `sourceFormat` until it is unlocked, and saves in its own format protected by the same password. A Word 97–2003, PowerPoint 97–2003 or Excel 97–2003 file, an OpenDocument file, or a Pages, Numbers or Keynote file, protected by a password opens waiting for it too, and saves as `.docx`, `.pptx` or `.xlsx` protected by the same password. A Pages or Numbers file opened with no format has no `docType` or `sourceFormat` until it is unlocked.

**Custom fonts.** Supply brand fonts or other licensed fonts to the engine so they are available to all of its sessions:

```js
const udoc = await UDocNode.create({
    fonts: [await readFile("brand.ttf")],
    enableGoogleFonts: false,
});
```

Google Fonts lookup is enabled by default. You can configure a font endpoint, restrict the catalog, or turn lookup off. Downloaded fonts can be cached across sessions. See [UDocNodeOptions](https://www.docmentis.com/docs/api/udoc-node/interfaces/UDocNodeOptions).

**Watermarks.** Use `session.setWatermarks(...)` to apply text, graphic or image overlays to rendered pages and exports:

```js
await session.setWatermarks([
    {
        content: {
            text: {
                fontFamily: "Arial",
                bold: true,
                italic: false,
                size: 72,
                color: { colorSpace: "srgb", components: [0.5, 0.5, 0.5] },
                text: "CONFIDENTIAL",
            },
        },
        opacity: 0.2,
        target: "all",
        placement: { at: { anchor: "center", offsetX: 0, offsetY: 0, rotation: -45 } },
    },
]);
await writeFile("watermarked.pdf", await session.exportToBytes("pdf"));
```

These overlays are separate from the native document and are not persisted by `saveToBytes`. See the [watermarks guide](https://www.docmentis.com/docs/guide/watermarks).

## Sessions and concurrency

Create a `UDocNode` instance for your application's host identity and reuse it across requests. Engine compilation is shared within the process, while each open document receives a separate asynchronous session.

- Close each session in `finally` to release its document and worker thread.
- Bound the number of simultaneous sessions to match your application's memory and CPU budget.
- Handle document, authorization and entitlement errors at the request or job boundary. Every failure is a `UDocError` with a `code`.

Each session's engine runs on its own thread. If the engine fails on one document, only that session closes, rejecting with a `crashed` error.

Node is a library, not a hosted conversion API. Your application supplies bytes, decides where results are stored, and controls how jobs are scheduled. No separate docMentis document server is required for local processing. Documents are processed in your process and are not uploaded to docMentis: the activation request and usage report carry no document content or file names.

## Work with udoc-server and collaborative documents

Use the optional [udoc-server](https://www.docmentis.com/products/server) when your application needs shared document storage, remote document access or collaboration.

```js
// The id udoc-server answered with when the document was uploaded.
const remote = await udoc.openRemote(`https://documents.example.com/documents/${documentId}/package`);
try {
    const preview = await remote.exportPageToBytes(0, { png: { scale: 1 } });
    await writeFile("remote-preview.png", preview);
} finally {
    await remote.close();
}
```

Upload a document with `POST /documents`, which answers with its id, and prefix the URL with the server's base path if you set one. Remote packages load document parts on demand. A remote session holds no original file, so `saveToBytes` rewrites the document; `requestRemoteCopy` asks the server for a copy that keeps its original.

Your application is responsible for appropriate authentication and authorization; to send credentials with each part request, pass your own `fetch` in [OpenRemoteOptions](https://www.docmentis.com/docs/api/udoc-node/interfaces/OpenRemoteOptions). For collaboration integrations, the session API provides snapshots, version vectors, incremental patches and merge operations for peers sharing a compatible document baseline. Node is not itself a collaboration transport service.

Keep native source files as your durable document records. The internal `.udoc` package format is in beta and still changing: a later release may not open a package saved today, so don't treat it as an archival format.

## Licensing

**Free, with every feature.**

The Node package is available under your choice of MIT or Apache-2.0. It uses the proprietary docMentis document engine, whose free-use offering includes commercial applications subject to its runtime terms.

|                     | Free mode                     | Commercial engine license   |
| ------------------- | ----------------------------- | --------------------------- |
| Engine activation   | Online, at each document open | Offline, with a license key |
| Usage reporting     | Required                      | Can be disabled             |
| Engine capabilities | Every feature                 | Based on licensed tier      |
| Open-source package | Yes                           | Yes                         |

The Node package has no docMentis branding requirement. Commercial engine licensing is based on capabilities, not the package you install, and can cover multiple docMentis products within the agreed deployment scope.

| Commercial tier | Relevant capabilities                                      |
| --------------- | ---------------------------------------------------------- |
| View            | Rendering, previews and supported PDF conversion           |
| Interact        | Adds annotation, comments and form filling where supported |
| Edit & Review   | Adds native document editing and review                    |
| Complete        | Adds collaboration and document automation                 |

Configure a valid commercial license for the engine to activate offline:

```js
const udoc = await UDocNode.create({
    license: process.env.UDOC_LICENSE,
    domain: "your-licensed-domain.example",
    disableTelemetry: true,
    enableGoogleFonts: false,
});
```

Set `UDOC_LICENSE` in your application's environment to a valid key and replace the example domain with your licensed domain. **Usage reporting is enabled by default, even with a commercial license.** The `disableTelemetry` option must be set explicitly and is honored only with a valid license. With a license, the engine verifies the key locally; your application's own network requests, remote documents and font fetching are separate concerns. Supply required fonts locally for disconnected processing.

See [Licensing](https://www.docmentis.com/licensing) for commercial license details and pricing inquiries.

## Part of the docMentis ecosystem

Use Node independently, or combine it with other open-source packages powered by the same document engine:

| Package                                                                        | Use it to                                                                   |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| [@docmentis/udoc-viewer](https://www.npmjs.com/package/@docmentis/udoc-viewer) | Embed high-fidelity viewing, presentation and rich interaction in a web app |
| [@docmentis/udoc-editor](https://www.npmjs.com/package/@docmentis/udoc-editor) | Revise, review, collaborate and author document templates in the browser    |
| [@docmentis/udoc-node](https://www.npmjs.com/package/@docmentis/udoc-node)     | Process documents programmatically in Node.js                               |
| [@docmentis/udoc-cli](https://www.npmjs.com/package/@docmentis/udoc-cli)       | Automate document processing from the command line                          |
| [@docmentis/udoc-server](https://www.npmjs.com/package/@docmentis/udoc-server) | Self-host document infrastructure for streaming, storage and collaboration  |

The Viewer and Editor run directly in the browser. Node adds backend processing when your application needs it; it is not required for browser rendering or editing.

## Documentation and support

- [Node product overview](https://www.docmentis.com/products/node)
- [Node API reference](https://www.docmentis.com/docs/api/udoc-node)
- [Supported formats](https://www.docmentis.com/docs/guide/supported-formats)
- [Changelog](https://github.com/docMentis/docmentis-udoc/blob/main/CHANGELOG.md)
- [Report an issue or request a feature](https://github.com/docMentis/docmentis-udoc/issues)

If docMentis is useful in your application, consider starring the [GitHub repository](https://github.com/docMentis/docmentis-udoc).
