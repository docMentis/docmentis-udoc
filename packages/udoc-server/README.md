# @docmentis/udoc-server

**Self-hosted document services and collaboration for your application.**

Host documents on your own infrastructure, access document content and rendered pages over HTTP, and support collaborative editing in applications built with docMentis.

[![npm version](https://img.shields.io/npm/v/@docmentis/udoc-server)](https://www.npmjs.com/package/@docmentis/udoc-server)
[![license](https://img.shields.io/npm/l/@docmentis/udoc-server)](https://github.com/docMentis/docmentis-udoc#open-source-packages-shared-runtime)

**[Docs](https://www.docmentis.com/docs)** · **[API Reference](https://www.docmentis.com/docs/api/udoc-server)** · **[Changelog](https://github.com/docMentis/docmentis-udoc/blob/main/CHANGELOG.md)** · **[Report Issue](https://github.com/docMentis/docmentis-udoc/issues)**

---

## What it provides

- **Document hosting.** Store and retrieve documents through a document service you operate.
- **Document APIs.** Access pages, previews, and saved documents from your application.
- **Remote document access.** Connect browser-based editors and Node.js integrations to documents held by the service.
- **Collaborative editing.** Synchronize changes between participants working on a shared document.

## Quick start

```sh
npm install -g @docmentis/udoc-server
udoc-server --port 8080 --data-dir ./udoc-data
```

```sh
curl --data-binary @report.pdf http://127.0.0.1:8080/documents
```

The service listens on loopback by default and does not provide end-user authentication. **Add authentication, authorization, and appropriate deployment controls before exposing it to users or the public internet.** See the package documentation for configuration, embedding it into an existing Node.js server, and collaboration endpoints.

## Kept documents and upgrades

The server keeps each document's original as uploaded, and its versions and branches as `.udoc` files and edit logs. **The `.udoc` format is in beta and still changing**, so a later release of the server may not open the versions and branches an earlier one kept. Until the format is stable:

- Don't build features that need a document's versions or branches to last, such as an archive of past versions, an audit trail, or a review kept in a branch for later.
- Keep what must last in the document's own format: `GET /documents/:id/file.docx`, or the document's own extension, saves it as it is now.
- Before upgrading the server, save the documents you need that way, and import them into a new data directory after.

## Part of the udoc ecosystem

The server works with [`@docmentis/udoc-editor`](https://www.npmjs.com/package/@docmentis/udoc-editor) for remote collaborative editing and builds on [`@docmentis/udoc-node`](https://www.npmjs.com/package/@docmentis/udoc-node).

## Licensing

The server's source code is open source under **MIT OR Apache-2.0**. It uses the proprietary, separately licensed [`@docmentis/udoc-wasm`](https://www.npmjs.com/package/@docmentis/udoc-wasm) engine. Free runtime use requires online authorization and anonymous usage reporting; commercial licensing is available for offline use. The `udoc-server` command reads a commercial license from `UDOC_LICENSE` and `UDOC_DOMAIN`, and with one, `UDOC_DISABLE_TELEMETRY=1` stops usage reporting.

[Source and documentation](https://github.com/docMentis/docmentis-udoc)
