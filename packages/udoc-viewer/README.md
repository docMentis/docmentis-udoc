# @docmentis/udoc-viewer

**Universal document viewer for your web app.**

[![npm version](https://img.shields.io/npm/v/@docmentis/udoc-viewer)](https://www.npmjs.com/package/@docmentis/udoc-viewer) [![npm downloads](https://img.shields.io/npm/dm/@docmentis/udoc-viewer)](https://www.npmjs.com/package/@docmentis/udoc-viewer) [![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue)](https://github.com/docMentis/docmentis-udoc)

Embed a high-fidelity JavaScript document viewer for PDF, Word (DOCX), PowerPoint (PPTX), Excel (XLSX), their 97–2003 files, OpenDocument, Pages, Numbers, Keynote, email, images, video, and more, with support for **80+ formats**. Give users rich document interaction, not just a preview: search and select text, annotate, comment, fill forms, and present slides without leaving your application.

The Viewer runs directly in the browser, powered by the docMentis Rust/WebAssembly document engine. No dedicated document processing server, Microsoft Office, or LibreOffice installation is required.

**Open-source viewer. Free-to-use engine. Commercial applications included.**

[Live demo](https://www.docmentis.com/demo?mode=view) · [Product overview](https://www.docmentis.com/products/viewer) · [Documentation](https://www.docmentis.com/docs/guide/quick-start) · [API reference](https://www.docmentis.com/docs/api/udoc-viewer/classes/UDocViewer) · [Licensing](https://www.docmentis.com/licensing)

<!-- Absolute URLs, so the screenshots show on npm as well as on GitHub. Each pair's widths keep their heights equal. -->
<p align="center">
  <a href="https://www.docmentis.com/demo?mode=view"><img src="https://raw.githubusercontent.com/docMentis/docmentis-udoc/main/.github/assets/viewer-pdf-comments.jpg" width="98%" alt="The docMentis Viewer on NASA's Hubble fact sheet PDF: a highlighted passage tied by a dashed line to its thread in the Comments panel, where Robin asks what the Operations Support Room does and Alex replies."></a>
</p>
<p align="center">
  <a href="https://www.docmentis.com/demo?mode=view"><img src="https://raw.githubusercontent.com/docMentis/docmentis-udoc/main/.github/assets/viewer-word.jpg" width="41.7%" alt="The docMentis Viewer showing a Word report on NASA's Artemis program across a page break, the next page opening on a table of missions and a photo of the Orion spacecraft."></a>
  <a href="https://www.docmentis.com/demo?mode=view"><img src="https://raw.githubusercontent.com/docMentis/docmentis-udoc/main/.github/assets/viewer-presenter.jpg" width="56.3%" alt="The docMentis presenter view of a PowerPoint pitch book: the current slide, the next slide, the speaker notes and a timer."></a>
</p>
<p align="center"><sub>A PDF annotated and commented on, a Word report in page view, and the presenter view of a PowerPoint deck, all in the browser. Select any to open the demo.</sub></p>

## Why udoc-viewer?

- **One viewer for many formats.** Integrate a single component instead of maintaining separate PDF, Office, image, and media viewers.
- **High-fidelity rendering.** A purpose-built document model, layout and rendering engine handles PDF, Office formats old and new, OpenDocument, and Apple's iWork without wrapping PDF.js, PDFium, or LibreOffice.
- **Rich interaction out of the box.** Give users a complete reading, annotation, commenting, form-filling, and presentation experience, rather than building document UI from scratch.
- **PowerPoint presentation, not just slide previews.** Play slide transitions and animations, including Morph, and use a separate presenter view.
- **Client-side document processing.** Document processing runs in the browser in a web worker. Your application decides where files are stored and shared.
- **Built to fit your application.** Framework-independent, customizable UI, typed APIs, events, overlays, and a headless mode for processing without a visual component.

## Quick start

Install the package:

```sh
npm install @docmentis/udoc-viewer
```

Add a container with an explicit height to your page:

```html
<div id="viewer" style="height: 600px"></div>
```

In your browser application's JavaScript or TypeScript entry point:

```js
import { UDocViewer } from "@docmentis/udoc-viewer";

const viewer = await UDocViewer.create(document.getElementById("viewer"));
await viewer.open("/report.pdf");
```

Serve `report.pdf` from your application, or use your own document URL. The same API opens Word, PowerPoint, Excel and other supported documents. The Viewer includes the toolbar, navigation panels and document interaction tools; no separate UI implementation is needed.

`open()` accepts a URL, a browser `File` or `Blob`, or a `Uint8Array`. Cross-origin URLs must allow access from your application. Opening an unsupported or invalid document rejects with a `UDocError`.

When removing the viewer from your application, release its resources:

```js
viewer.destroy();
```

No commercial license key is needed to get started. Free mode needs an internet connection. Each time a document opens, the engine activates automatically with a free permit from docMentis and reports usage. No document content is sent. The Viewer displays docMentis branding.

**Upgrading from 0.7?** Version 0.8 introduces a new engine architecture and API. See the [migration guide](https://www.docmentis.com/docs/guide/migrate-from-0-7) before upgrading an existing integration.

## Supported formats

| Category                 | Examples                                                                             | Highlights                                                                                                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PDF                      | `.pdf`                                                                               | Page layout, annotations, interactive forms, layers and outlines                                                                                                                                                    |
| Word                     | `.docx`, `.docm`, `.dotx`, `.dotm`, `.rtf`                                           | Paginated and pageless views, document structure, comments and revision display                                                                                                                                     |
| PowerPoint               | `.pptx`, `.pptm`, `.potx`, `.potm`, `.ppsx`, `.ppsm`                                 | Charts, drawing effects, speaker notes and animated slide shows                                                                                                                                                     |
| Excel                    | `.xlsx`, `.xlsm`, `.xltx`, `.xltm`                                                   | Worksheets, chartsheets, recalculated formulas and conditional formatting                                                                                                                                           |
| Office 97–2003           | `.doc`, `.dot`, `.ppt`, `.pot`, `.pps`, `.xls`, `.xlt`                               | Word, PowerPoint and Excel binary files, read natively, with no conversion step                                                                                                                                     |
| OpenDocument             | `.odt`, `.ods`, `.odp`, `.odg`, their templates and flat XML files                   | Text documents, spreadsheets, presentations and drawings, laid out as Office lays them out                                                                                                                          |
| iWork                    | `.pages`, `.numbers`, `.key`, their templates and Keynote themes                     | Pages documents, Numbers spreadsheets, a sheet to each table, and Keynote presentations, laid out as Office lays them out                                                                                           |
| Text and email           | `.txt`, `.md`, `.html`, `.eml`                                                       | Text documents, rich content and email previews                                                                                                                                                                     |
| Delimited data           | `.csv`, `.tsv`, `.psv`                                                               | Spreadsheet-style viewing                                                                                                                                                                                           |
| Project schedules        | `.mpp`, `.xer`, `.xml`                                                               | A task table beside a Gantt chart, with baselines and critical paths, a resource table, the hours of work over time of the tasks and the resources, in numbers or as a histogram, a network diagram, and a calendar |
| Images and graphics      | JPEG, PNG, GIF, BMP, TIFF, WebP, SVG, EMF, WMF                                       | Raster and vector graphics                                                                                                                                                                                          |
| Media and web extensions | Audio, video, HLS and DASH streams, YouTube, Vimeo, Google Docs, Canva and web pages | Integrated media and embedded web experiences                                                                                                                                                                       |

Native document formats are processed by the docMentis engine. Media and web integrations use the Viewer's extension mechanism; they do not necessarily support the same document APIs or export capabilities. You can also integrate your own document types and viewers.

Password-protected PDFs, Word, PowerPoint and Excel files, 97–2003 ones too, OpenDocument files, and Pages, Numbers and Keynote files are supported. Office 97–2003, RTF, OpenDocument and iWork files save in the matching modern Office format. Microsoft Project and Primavera P6 schedules open view only.

See the [complete supported-format matrix](https://www.docmentis.com/docs/guide/supported-formats) and [extension API guide](https://www.docmentis.com/docs/guide/extension-documents) for details.

## Features

### View and interact

- Single-page and facing-page layouts, continuous or page-by-page reading, zoom, rotation and fullscreen where applicable.
- Page and slide thumbnails, document outlines, PDF layers and internal links.
- Accurate text selection and copying, with search results linked to their locations in the document.
- Print and download from the toolbar, and PDF export through the API, for supported document types.
- Responsive UI, light and dark themes, keyboard shortcuts, and localization.

### Annotate, comment and fill forms

- PDF highlights, underlines, strikeouts, freehand ink, shapes, stamps, notes and text boxes.
- Threaded comments and replies in PDF, DOCX, PPTX and XLSX, attached to the relevant document content.
- Interactive PDF form filling.
- View native Word tracked changes with All Markup, Simple Markup, No Markup or Original display.
- Save supported annotation, comment and form changes into the document, or integrate annotation events with your own persistence layer.

### Present documents

- Present PDF pages and PowerPoint slides from within your application.
- PowerPoint transitions and animations, including Morph.
- Speaker notes and notes-page layouts.
- Presenter view with current and upcoming slides, notes and a timer, including second-screen presentation.

Capabilities vary by format. For content editing, accepting or rejecting revisions, and collaborative editing, see [udoc-editor](https://www.docmentis.com/products/editor).

## Make it your own

Configure the viewer to match your application and the workflow you are building. For example, start with thumbnails visible and disable printing, downloading and annotations:

```js
const viewer = await UDocViewer.create(document.getElementById("viewer"), {
    theme: "dark",
    activePanel: "thumbnail",
    showRightPanel: false,
    showPrintButton: false,
    showDownloadButton: false,
    enableAnnotation: false,
});

await viewer.open("/report.pdf");
```

You can also customize colors using CSS variables, override UI translations, configure the initial view, register fonts, control links, add page overlays, and apply text or image watermarks to supported documents.

UI restrictions are not access control or DRM: only deliver documents to users who are authorized to receive them.

Explore the [UI customization guide](https://www.docmentis.com/docs/guide/customize-the-ui), [watermark guide](https://www.docmentis.com/docs/guide/watermarks), and [configuration options](https://www.docmentis.com/docs/api/Common/interfaces/UDocOptions).

## Work with documents through code

The Viewer is also a programmable document component. Use its APIs and events to connect document interactions to your own application logic.

```js
viewer.on("currentPage:changed", ({ page }) => {
    // 1, unless a presentation numbers its slides from another number.
    const first = viewer.firstSlideNumber;
    console.log(`Page ${first + page} of ${first + viewer.pageCount - 1}`);
});

const matches = await viewer.search("invoice");
console.log(matches);
```

Page indexes are zero-based in the 0.8 API. Search results include locations in the document, useful for connecting citations and search experiences to the original content.

Save supported changes, such as PDF annotations and form values, to bytes for your own storage workflow:

```js
const bytes = await viewer.saveToBytes();
// Persist the bytes using your application's storage API.
```

PDF incremental saves preserve the original revision's bytes; signature validation after a modification depends on the signature and permitted changes. A save that would leave a signed PDF without its signatures rejects with `signaturesWouldBreak` unless you pass `breakSignatures: true`; `saveImpact()` says beforehand which would go, and which would stay but don't permit the changes.

### Headless mode

Use the same engine in the browser without creating a visible viewer. For example, render the first page of a document into a canvas:

```js
import { UDocViewer } from "@docmentis/udoc-viewer";

const headless = await UDocViewer.create(null);
try {
    await headless.open("/report.pdf");
    const image = await headless.renderPage(0);
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")?.drawImage(image, 0, 0);
    document.body.append(canvas);
} finally {
    headless.destroy();
}
```

Use headless mode for custom document UI, page thumbnails, previews and supported export or search operations. For server-side processing, use `@docmentis/udoc-node` instead.

## Frameworks and deployment

The Viewer is framework-independent. Create it after the host element mounts and destroy it when that element is removed. In server-rendered frameworks, initialize it on the client.

Integration guides: [React](https://www.docmentis.com/docs/guide/react) · [Vue](https://www.docmentis.com/docs/guide/vue) · [Angular](https://www.docmentis.com/docs/guide/angular) · [Svelte](https://www.docmentis.com/docs/guide/svelte) · [Next.js](https://www.docmentis.com/docs/guide/nextjs) · [Nuxt](https://www.docmentis.com/docs/guide/nuxt)

**Browser requirements:** Chrome and Edge 91+, Firefox 105+, and Safari/iOS 16.4+. The engine uses WebAssembly, web workers and `OffscreenCanvas`.

### Self-host the engine assets

The viewer brings `@docmentis/udoc-wasm` as a dependency, through `@docmentis/udoc-ui`. Supported bundlers can deploy the engine files alongside your application; otherwise, the viewer can retrieve version-matched assets from jsDelivr.

For controlled deployments, serve the contents of `node_modules/@docmentis/udoc-wasm/dist/` yourself and configure the asset location:

```js
const viewer = await UDocViewer.create(document.getElementById("viewer"), {
    wasm: { baseUrl: "/udoc-wasm/" },
    enableGoogleFonts: false,
});
```

Register required fonts for environments that cannot access external font services. If you use a Content Security Policy, account for the worker's `blob:` URL (`worker-src blob:`) and WebAssembly execution requirements. See the [quick-start deployment guidance](https://www.docmentis.com/docs/guide/quick-start) and [migration guide](https://www.docmentis.com/docs/guide/migrate-from-0-7).

Self-hosting the engine assets does not remove free mode's engine activation or usage reporting. For disconnected operation, use a valid commercial license and make all required assets and document inputs available locally.

## Licensing

**Free, with every feature.** Use the Viewer in production and commercial applications at no cost, subject to the engine's free-use terms.

The Viewer package is open source under MIT or Apache-2.0. Its underlying docMentis document engine is proprietary and separately licensed.

|                     | Free mode                     | Commercial engine license   |
| ------------------- | ----------------------------- | --------------------------- |
| Viewer capabilities | All                           | Based on licensed tier      |
| Engine activation   | Online, at each document open | Offline, with a license key |
| docMentis branding  | Required                      | Can be removed              |
| Usage reporting     | Required                      | Can be disabled             |

Commercial licenses are based on engine capabilities and deployment scope, not individual packages. Choose **View** for viewing, rendering and presentation, or **Interact** for annotation, commenting and form filling. Higher cumulative tiers support editing, review, collaboration and automation through other docMentis products.

Configure a commercial license when creating the viewer:

```js
const viewer = await UDocViewer.create(document.getElementById("viewer"), {
    license: "YOUR-LICENSE-KEY",
    hideAttribution: true,
    disableTelemetry: true,
});
```

Both branding and usage reporting are enabled by default. The `hideAttribution` and `disableTelemetry` options must be set explicitly and are honored only with a valid commercial license. Installing a license alone does not disable usage reporting.

See [Licensing](https://www.docmentis.com/licensing) for terms and the full commercial capability comparison, or contact [licensing@docmentis.com](mailto:licensing@docmentis.com) for pricing.

## Part of the docMentis ecosystem

All five products share the same document engine:

| Package                                                                          | Use it for                                                                  |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| **`@docmentis/udoc-viewer`**                                                     | Embedded viewing, rich interaction and presentation                         |
| [`@docmentis/udoc-editor`](https://www.npmjs.com/package/@docmentis/udoc-editor) | Native-format editing, review and collaboration                             |
| [`@docmentis/udoc-node`](https://www.npmjs.com/package/@docmentis/udoc-node)     | Programmatic document processing in Node.js                                 |
| [`@docmentis/udoc-cli`](https://www.npmjs.com/package/@docmentis/udoc-cli)       | Command-line processing and automation                                      |
| [`@docmentis/udoc-server`](https://www.npmjs.com/package/@docmentis/udoc-server) | Optional self-hosted document streaming, storage and collaboration services |

Need editing? The Editor builds on the same viewer experience and shared API. Need server-side document processing or storage? Add the relevant product without making backend rendering a requirement for the Viewer.

## Documentation and support

- [Try the live demo](https://www.docmentis.com/demo?mode=view)
- [Quick start](https://www.docmentis.com/docs/guide/quick-start)
- [API reference](https://www.docmentis.com/docs/api/udoc-viewer/classes/UDocViewer)
- [GitHub repository and examples](https://github.com/docMentis/docmentis-udoc)
- [Changelog](https://github.com/docMentis/docmentis-udoc/blob/main/CHANGELOG.md)
- [Report a bug or request a feature](https://github.com/docMentis/docmentis-udoc/issues)

If udoc-viewer is useful in your application, consider starring the [GitHub repository](https://github.com/docMentis/docmentis-udoc).

---

[docMentis](https://www.docmentis.com/) — Any document, right in your application.
