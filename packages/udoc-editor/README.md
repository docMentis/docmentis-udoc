# @docmentis/udoc-editor

**Revise documents right in your web app.**

[![npm version](https://img.shields.io/npm/v/@docmentis/udoc-editor)](https://www.npmjs.com/package/@docmentis/udoc-editor) [![npm downloads](https://img.shields.io/npm/dm/@docmentis/udoc-editor)](https://www.npmjs.com/package/@docmentis/udoc-editor) [![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue)](https://github.com/docMentis/docmentis-udoc)

Embed a high-fidelity JavaScript document editor for PDF, Word (DOCX), PowerPoint (PPTX), Excel (XLSX), their 97–2003 files, OpenDocument, Pages, Numbers, Keynote, and more. Edit, review, and collaborate on documents without leaving your application. Save changes in the original format while preserving untouched document content, or a 97–2003, OpenDocument or iWork file in its modern Office equivalent.

The Editor runs directly in the browser on the docMentis Rust/WebAssembly engine. It includes a complete document viewer, supports real-time and offline collaboration, and turns Word documents and PowerPoint presentations into data-driven templates. No dedicated document processing server is required for local viewing and editing.

**Open-source editor. Free-to-use engine. Commercial applications included.**

[Live demo](https://www.docmentis.com/demo?mode=edit) · [Product overview](https://www.docmentis.com/products/editor) · [Quick start](https://www.docmentis.com/docs/guide/quick-start) · [API reference](https://www.docmentis.com/docs/api/udoc-editor/classes/UDocEditor) · [Licensing](https://www.docmentis.com/licensing)

<!-- Absolute URLs, so the screenshots show on npm as well as on GitHub. -->
<p align="center">
  <a href="https://www.docmentis.com/demo?mode=edit"><img src="https://raw.githubusercontent.com/docMentis/docmentis-udoc/main/.github/assets/editor-word-review.jpg" width="98%" alt="The docMentis Editor on a Word report in Suggesting mode: a deleted word struck through and an inserted date underlined, each a tracked change under Robin's name, listed in the Revisions panel with accept and reject."></a>
</p>
<p align="center"><sub>A Word report revised in Suggesting mode: each edit a native tracked change, to accept or reject. Select it to open the demo.</sub></p>

## Why udoc-editor?

- **Keep users in your application.** Replace download–edit–re-upload workflows with embedded document revision and review.
- **Preserve original documents.** Make targeted changes to native files rather than converting them into a separate editor format and rebuilding them on export.
- **One editor, multiple document types.** Integrate PDF, Word, PowerPoint, Excel, and image editing through one component, with editing tools appropriate to each format.
- **Collaboration built in.** Share edits and selections in real time, continue working while disconnected, and merge changes when participants reconnect.
- **Generate documents from data.** Author reusable Word and PowerPoint templates with variables, repeats, and conditions.
- **Built for integration.** Choose editing modes, customize the UI, control the document lifecycle through typed APIs, and keep storage and sharing under your application's control.

## Quick start

Install the Editor:

```sh
npm install @docmentis/udoc-editor
```

Give the Editor a container with a height:

```html
<div id="editor" style="height: 600px"></div>
```

Create the Editor and open a document:

```ts
import { UDocEditor } from "@docmentis/udoc-editor";

const editor = await UDocEditor.create(document.getElementById("editor")!);
await editor.open("/report.docx");
```

The Editor opens in edit mode by default. Users can revise the document with the built-in tools, or switch to view mode. The `open` method accepts a URL, `File`, `Blob`, or `Uint8Array`, so you can open files from local storage, file inputs, or your own document service.

### Save changes to your application

```ts
const bytes = await editor.saveToBytes();

// Your application's own document-saving endpoint.
const response = await fetch("/api/documents/report", {
    method: "PUT",
    headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    },
    body: new Blob([new Uint8Array(bytes)]),
});

if (!response.ok) {
    throw new Error("Could not save document");
}
```

The endpoint is an example, not a service supplied by the Editor. With no arguments, `saveToBytes()` saves in the format the document was opened from. For local downloads, use `await editor.download({ filename: "report.docx" })`. Call `editor.destroy()` when the host component unmounts to release resources.

See the [quick-start guide](https://www.docmentis.com/docs/guide/quick-start) for complete setup instructions.

## Edit documents in their original formats

The Editor is designed for focused revisions of existing documents, not as a replacement for every feature of a desktop office suite. Editing capabilities depend on the document type.

| Format                               | Editing capabilities                                                                                                                                                 |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Word (DOCX)                          | Revise text, paragraph and character formatting, lists, and tables; apply paragraph styles; edit in page or pageless view; record and resolve tracked changes.       |
| PowerPoint (PPTX)                    | Modify slide content, text, shapes, images, and tables; arrange objects; organize slides and sections; change slide layouts and edit slide masters and layouts.      |
| Excel (XLSX)                         | Update cell values and formulas, format cells, and manage rows, columns, and sheets.                                                                                 |
| PDF                                  | Modify existing text and page objects, insert text boxes, shapes and images, manage pages, annotate, and fill forms.                                                 |
| Images                               | Crop, resize, rotate, and add text or graphical content, which is flattened into the image when saved.                                                               |
| Text and tabular formats             | Work with Markdown, plain text, HTML, CSV, TSV, and PSV using the tools available for each format.                                                                   |
| Office 97–2003, RTF and OpenDocument | Edit `.doc`, `.rtf`, `.odt`, `.xls`, `.ods`, `.ppt`, `.odp`, and `.odg` files with the Word, Excel, and PowerPoint tools; they save as `.docx`, `.xlsx`, or `.pptx`. |
| iWork                                | Edit Pages `.pages`, Numbers `.numbers`, and Keynote `.key` files with the Word, Excel, and PowerPoint tools; they save as `.docx`, `.xlsx`, or `.pptx`.             |

The Editor also inherits the Viewer experience: high-fidelity viewing, text search and selection, navigation, comments, and presentation capabilities. The Viewer and Editor support **80+ formats** for opening or displaying documents and extended content; not all of these formats support native editing or saving.

See [Supported formats](https://www.docmentis.com/docs/guide/supported-formats) for the full list and format-specific capabilities.

<p align="center">
  <a href="https://www.docmentis.com/demo?mode=edit"><img src="https://raw.githubusercontent.com/docMentis/docmentis-udoc/main/.github/assets/editor-pptx-text.jpg" width="98%" alt="The docMentis Editor on a PowerPoint slide about the James Webb Space Telescope: the title's text box selected for editing, with the Text tab's font, size, bold, italic, color and alignment controls."></a>
</p>
<p align="center"><sub>Editing a PowerPoint slide's text with the Text tab's formatting tools.</sub></p>

### Preserve untouched document content

For DOCX, PPTX, and XLSX, native-format saving can retain unchanged package parts while updating modified ones. This helps preserve content and features that your users did not edit.

For PDF, incremental saving can append a new revision while retaining the original bytes. Existing signature data can be preserved, but whether signatures remain valid depends on the changes and signature permissions. Any other way of saving a signed PDF leaves its signatures out, so it rejects with `signaturesWouldBreak` unless you pass `breakSignatures: true`; `saveImpact()` says beforehand which signatures would go, and which would stay but don't permit your user's changes. Other formats may require a full rewrite. Saving behavior also depends on how the document was opened and the chosen save strategy.

## View, edit, and review in the same component

Use the Editor when your application needs to move between reading and revision without replacing the viewer or reopening the document. Configure which modes the user can switch between and which mode opens first.

For a Word document review workflow, for example:

```ts
const reviewer = await UDocEditor.create(document.getElementById("editor")!, {
    initialMode: "review",
    allowedModes: ["view", "review"],
});

await reviewer.open("/report.docx");
```

In Suggesting mode, `"review"` in code, Word edits are recorded as native tracked changes. Reviewers can inspect revisions and accept or reject them through the revisions interface. The changes remain in the DOCX file for subsequent review in compatible applications. Only Word documents record tracked changes, so with these options other document types open in view mode.

Comments, PDF annotations, and form filling support document interaction and approval workflows as well. Available modes and commands depend on the format. Mode configuration controls what the editor offers, not who may change the document; enforce authorization and write permissions in your own application and storage service.

## Real-time and offline collaboration

Collaboration is part of the document engine, rather than a separate overlay on the editor. Multiple participants can work on shared document content, with live selections and changes. Participants can continue editing when disconnected and synchronize after reconnection.

<p align="center">
  <a href="https://www.docmentis.com/demo?mode=edit"><img src="https://raw.githubusercontent.com/docMentis/docmentis-udoc/main/.github/assets/editor-coediting.jpg" width="98%" alt="A Word questionnaire edited by two people in the docMentis Editor: Alex's selection of a figure, and Robin's caret at the end of a sentence just typed, marked with Robin's name."></a>
</p>
<p align="center"><sub>Two people in one Word document, each one's selection and caret shown to the other.</sub></p>

Choose the deployment that fits your application:

- **Self-hosted server:** Use [`@docmentis/udoc-server`](https://www.docmentis.com/products/server) to keep shared documents and coordinate remote editing sessions.
- **Your own peer-to-peer transport:** Exchange collaboration updates through your application's communication layer using the document engine's synchronization APIs.
- **Local collaboration:** Share a document between editor instances within the same page using the local collaboration service.

udoc-server keeps documents in the `.udoc` package format, which is in beta: a later release may not open what an earlier one kept, so retain important originals in their native formats.

### Connect to a shared document

With an existing udoc-server document, use its package and collaboration resources:

```ts
const editor = await UDocEditor.create(document.getElementById("editor")!);

// The id udoc-server answered with when the document was uploaded.
const resource = `/documents/${documentId}`;
await editor.openRemote(`${resource}/package`);
editor.joinRemoteCollaboration(`${resource}/collaboration`, "Alex");
```

The server must already hold the document: upload it with `POST /documents`, which answers with its id, and prefix the URLs with the server's base path if you set one. Participants must share a common document baseline: independently opening identical file bytes is not sufficient to establish a collaboration session.

Use the [Editor API reference](https://www.docmentis.com/docs/api/udoc-editor/classes/UDocEditor) for collaboration events, pause/resume, synchronization, and remote document-saving APIs. Your application remains responsible for access control, persistence, and any custom transport.

## Templates and document automation

Turn existing Word documents and PowerPoint decks into reusable templates rather than manually constructing each output document through code.

- Define variables for content populated from application data.
- Use repeated content, conditional sections, and choices to express generation logic.
- Edit template data and preview generated documents interactively.
- Derive data schemas from templates to support form generation and validation.
- Generate documents and presentations through the Editor or programmatic APIs.

Use cases include contracts, proposals, reports, questionnaires, pitch books, and personalized presentations. The author controls the document's design in the original format, while your application supplies the data.

<p align="center">
  <a href="https://www.docmentis.com/demo?mode=edit"><img src="https://raw.githubusercontent.com/docMentis/docmentis-udoc/main/.github/assets/editor-automation.jpg" width="98%" alt="A PowerPoint pitch book template in the docMentis Editor's Automation tab: the team slide marked as a repeat over the team, the member's name, role, email and bio as variables, with the tab's Variable, Repeat, Condition, Choice, Data, Preview and Generate tools."></a>
</p>
<p align="center"><sub>A slide template in the Automation tab: a repeat over the team, its variables marked in place.</sub></p>

[Explore document automation in the Editor demo](https://www.docmentis.com/demo?mode=edit).

## Make it your own

The UI is open source and designed to blend into your application. Configure toolbars, ribbons, panels, modes, rulers, themes, translations, and document views.

```ts
const editor = await UDocEditor.create(document.getElementById("editor")!, {
    theme: "dark",
    showRuler: false,
    showLeftPanel: false,
    wordprocessingView: "pageless",
});
```

Customize colors using CSS variables and labels using translation overrides. Use application controls and editor events to integrate document actions into the surrounding workflow.

```ts
editor.on("document:edited", () => {
    // Mark the current document as modified in your application.
});
```

See [Customize the UI](https://www.docmentis.com/docs/guide/customize-the-ui) and [Editor options](https://www.docmentis.com/docs/api/udoc-editor/interfaces/UDocEditorOptions).

## Headless processing in the browser

The same Editor can run without mounting a UI, for application-controlled document processing.

```ts
const editor = await UDocEditor.create(null);
try {
    await editor.open("/report.docx");
    const bytes = await editor.saveToBytes();
    // Use the saved document bytes in your own workflow.
} finally {
    editor.destroy();
}
```

Use the available APIs for document inspection, editing, rendering, exporting, and template generation. For backend processing, use [`@docmentis/udoc-node`](https://www.docmentis.com/products/node).

## Frameworks and deployment

Use the Editor with React, Vue, Angular, Svelte, Next.js, Nuxt, or plain JavaScript. It requires a browser supporting WebAssembly and worker-based OffscreenCanvas. Mount it on the client side in SSR applications.

[React](https://www.docmentis.com/docs/guide/react) · [Vue](https://www.docmentis.com/docs/guide/vue) · [Angular](https://www.docmentis.com/docs/guide/angular) · [Svelte](https://www.docmentis.com/docs/guide/svelte) · [Next.js](https://www.docmentis.com/docs/guide/nextjs) · [Nuxt](https://www.docmentis.com/docs/guide/nuxt) · [Plain JavaScript](https://www.docmentis.com/docs/guide/without-a-framework)

The package brings the document engine (`@docmentis/udoc-wasm`) with it, through `@docmentis/udoc-ui`. Most applications can use the default asset resolution. To self-host the engine and its supporting assets, serve the contents of `@docmentis/udoc-wasm/dist/` and configure the asset base URL:

```ts
const editor = await UDocEditor.create(document.getElementById("editor")!, {
    wasm: { baseUrl: "/udoc-wasm/" },
});
```

Client-side editing does not require uploading document content to docMentis. Your application controls document storage and sharing. Self-hosting engine assets is separate from licensing: in free mode, the engine still activates online each time a document opens, with a free permit from docMentis, and reports usage.

## Licensing

**Free, with every feature.**

The Editor package is available under your choice of MIT or Apache-2.0. It is powered by the proprietary docMentis document engine, which is free to use with every capability, including in commercial applications, subject to the free-use terms.

|                     | Free mode                     | Commercial engine license   |
| ------------------- | ----------------------------- | --------------------------- |
| Engine capabilities | All                           | Based on license tier       |
| Engine activation   | Online, at each document open | Offline, with a license key |
| docMentis branding  | Required                      | Can be removed              |
| Usage reporting     | Required                      | Can be disabled             |

Choose a commercial **Edit & Review** license for editing and tracked changes, or **Complete** to add collaboration and document automation. Commercial licensing applies to the shared engine, not individual product packages, within your agreed deployment scope.

### Configure a commercial license

```ts
const editor = await UDocEditor.create(document.getElementById("editor")!, {
    license: "YOUR-LICENSE-KEY",
    hideAttribution: true,
    disableTelemetry: true,
});
```

Branding and usage reporting remain enabled by default. Both options must be explicitly configured and are honored only with a valid commercial license. Installing a license alone does not disable usage reporting. With a commercial license, the engine activates offline; features that use the network, such as Google Fonts and remote collaboration, still need a connection.

[Compare licenses and request a quote](https://www.docmentis.com/licensing).

## Part of the docMentis ecosystem

All products share one document engine. Choose the integration interface that fits your workflow.

| Package                                                                          | Purpose                                     |
| -------------------------------------------------------------------------------- | ------------------------------------------- |
| [`@docmentis/udoc-viewer`](https://www.npmjs.com/package/@docmentis/udoc-viewer) | View, present, and interact with documents. |
| [`@docmentis/udoc-editor`](https://www.npmjs.com/package/@docmentis/udoc-editor) | Edit, review, and collaborate.              |
| [`@docmentis/udoc-node`](https://www.npmjs.com/package/@docmentis/udoc-node)     | Programmatic processing in Node.js.         |
| [`@docmentis/udoc-cli`](https://www.npmjs.com/package/@docmentis/udoc-cli)       | Command-line processing and automation.     |
| [`@docmentis/udoc-server`](https://www.npmjs.com/package/@docmentis/udoc-server) | Self-hosted document infrastructure.        |

If your users only need viewing, presenting, annotations, comments, or form filling, start with the Viewer. Use the Editor when the workflow includes native document revision, review, or co-editing.

## Documentation and support

- [Editor product page](https://www.docmentis.com/products/editor)
- [Interactive demo](https://www.docmentis.com/demo?mode=edit)
- [Documentation](https://www.docmentis.com/docs)
- [API reference](https://www.docmentis.com/docs/api/udoc-editor/classes/UDocEditor)
- [GitHub repository](https://github.com/docMentis/docmentis-udoc)
- [Report an issue or request a feature](https://github.com/docMentis/docmentis-udoc/issues)

If docMentis helps you build your application, consider starring the repository and sharing feedback about your use case.
