# @docmentis/udoc-cli

**Process documents from the command line.**

[![npm version](https://img.shields.io/npm/v/@docmentis/udoc-cli)](https://www.npmjs.com/package/@docmentis/udoc-cli)
[![npm downloads](https://img.shields.io/npm/dm/@docmentis/udoc-cli)](https://www.npmjs.com/package/@docmentis/udoc-cli)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](https://github.com/docMentis/docmentis-udoc)

Convert Office documents to PDF, render pages as PNG or SVG, convert between compatible file formats, and inspect document page counts with a single command-line tool. Work with PDF, Word (DOCX), PowerPoint (PPTX), Excel (XLSX), their 97–2003 files, OpenDocument, Pages, Numbers, Keynote, email, images, and more, 60+ document formats in all, in your terminal, shell scripts, and CI pipelines.

The `udoc` command uses the same high-fidelity Rust/WebAssembly document engine as the docMentis Viewer, Editor, and Node.js package. It runs on its own: no browser, no udoc-server, and no separate document rendering service.

**Open-source CLI. Free-to-use engine. Commercial workflows included.**

[Product overview](https://www.docmentis.com/products/cli) · [Documentation](https://www.docmentis.com/docs) · [Supported formats](https://www.docmentis.com/docs/guide/supported-formats) · [Licensing](https://www.docmentis.com/licensing) · [Changelog](https://github.com/docMentis/docmentis-udoc/blob/main/CHANGELOG.md)

## Quick start

Install the CLI with npm in a supported Node.js environment:

```sh
npm install -g @docmentis/udoc-cli
```

Convert a Word document to PDF:

```sh
udoc export report.docx --out report.pdf
```

Render the first page as a high-resolution PNG:

```sh
udoc render report.docx --page 1 --scale 2 --out page-1.png
```

Count the pages in a presentation:

```sh
udoc page-count slides.pptx
```

For the complete command and option reference:

```sh
udoc --help
```

## Requirements

- Node.js 22.18 or later.
- Nothing else to install. The engine is WebAssembly, in the `@docmentis/udoc-wasm` dependency: no native binaries, browser, or office suite.
- In free mode, network access to `www.docmentis.com` each time a document opens. A commercial license key is verified locally; see [Licensing](#licensing).
- Network access to Google Fonts for a document that uses a font it doesn't embed and udoc doesn't include. Without it, udoc draws a substitute font, so the output can differ.

## Why udoc-cli?

- **One tool, many document formats.** Use the same commands for PDFs, Office documents old and new, OpenDocument files, Pages, Numbers and Keynote files, text, tabular data, and images instead of maintaining a separate conversion tool for each format.
- **High-fidelity output.** Use the same document layout and rendering engine that powers the interactive docMentis products.
- **Easy to automate.** Compose commands with ordinary shell scripts, scheduled jobs, build pipelines, and existing automation tools.
- **Flexible output.** Generate PDF documents, raster previews, vector images, and supported native or related document formats.
- **Run on your own infrastructure.** Documents are read and written on your machine, never uploaded to a hosted conversion service. With a commercial license, the engine also activates offline.

## Commands at a glance

| Command      | Purpose                                         | Example                                              |
| ------------ | ----------------------------------------------- | ---------------------------------------------------- |
| `export`     | Export a document as a PDF                      | `udoc export report.docx --out report.pdf`           |
| `render`     | Render a page as PNG or SVG                     | `udoc render slides.pptx --page 3 --out slide-3.svg` |
| `save`       | Save in a supported native or compatible format | `udoc save data.csv --out data.xlsx`                 |
| `page-count` | Print the document's page count                 | `udoc page-count report.docx`                        |

Each command reads one document and writes at most one file.

| Option               | For                                                 | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-o`, `--out <file>` | `export`, `render`, `save`                          | Where to write. Its extension names the format. Required for `export` and `save`; `render` writes `<input-name>_page_<n>.png` without it. An existing file is overwritten.                                                                                                                                                                                                                                                                                                                                                                                                             |
| `-p`, `--page <n>`   | `render`                                            | The page to render, counting from 1. Default 1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `-s`, `--scale <s>`  | `render`, to a PNG                                  | Output pixels per point: 1 is 72 DPI, 2 is 144 DPI. Default 1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `--sheets <n,…>`     | A workbook, with `export`                           | The sheets to print, counting from 1, as `1,3`. Default every sheet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `--view <view>`      | A presentation or a project schedule, with `export` | What prints. Of a presentation, `normal`, its slides, or `notes-page`, each slide with its notes under it; default `normal`. Of a schedule, `task`, its tasks beside their Gantt chart, `resource`, its resources, `task-usage`, the tasks and the resources on each beside their hours of work over time, `resource-usage`, the resources and their tasks beside theirs, `resource-histogram`, the resources beside bars of theirs, `network-diagram`, the tasks in boxes joined by their dependencies, or `calendar`, the tasks as bars over the days of each month; default `task`. |
| `--paper <size>`     | A project schedule, with `export`                   | The paper it prints on: `letter`, `tabloid`, `a4` or `a3`. Default `letter`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `--password <p>`     | Every command                                       | The password of a protected Word, PowerPoint, Excel, OpenDocument, Pages, Numbers or Keynote file, or a protected PDF's user or owner password.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `--delimiter <c>`    | A `.csv`, in or out                                 | The character a CSV's fields are split by: the input's, which is otherwise detected, and for `save` to a `.csv`, the one written.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `--break-signatures` | `save`, to a PDF                                    | Save a signed PDF even where that leaves its signatures out, as saving one from a `.udoc` file does. Without it, that fails with `signaturesWouldBreak`.                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `-h`, `--help`       |                                                     | Print the command and option reference.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `--version`          |                                                     | Print the CLI's version.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

### Output and exit status

`page-count` prints the number alone, so `$(udoc page-count report.docx)` captures it. The other commands print one line saying what they wrote, such as `Exported → report.pdf (839849 bytes)`. Errors go to stderr as `error [code]: message`.

The exit status is `0` on success, `1` when a command fails (a missing file, an unrecognized format, a wrong password, a page out of range), and `2` when the command line is wrong, after the usage is printed.

## Convert documents to PDF

Create fixed-layout output for sharing, printing, archival workflows, or document previews:

```sh
udoc export report.docx --out report.pdf
udoc export slides.pptx --out slides.pdf
udoc export workbook.xlsx --out workbook.pdf
udoc export data.csv --out data.pdf
```

A workbook or CSV prints every worksheet on paper, as Excel's Page Layout view lays it out: its print area, page breaks, and scaling. `udoc export` has printed workbooks and CSV files since v0.8.10. `--sheets` names the sheets to print instead, counting from 1:

```sh
udoc export workbook.xlsx --sheets 1,3 --out workbook.pdf
```

A presentation exports its slides, or with `--view notes-page` a page for each slide with its notes under it.

```sh
udoc export slides.pptx --view notes-page --out notes.pdf
```

A project schedule (MPP, XER, or Microsoft Project or Primavera P6 XML) prints its task table beside its Gantt chart on landscape pages, with the whole timescale fitted to one page wide. The paper is US Letter, or what `--paper` names: `letter`, `tabloid`, `a4` or `a3`. With `--view resource`, it prints the schedule's resources instead; with `--view task-usage`, the tasks and the resources on each beside their hours of work over time; with `--view resource-usage`, the resources and their tasks beside theirs; with `--view resource-histogram`, the resources beside bars of their hours, against what each can do; with `--view network-diagram`, the tasks in boxes joined by their dependencies; and with `--view calendar`, the tasks as bars over the days of each month.

```sh
udoc export schedule.mpp --paper a4 --out schedule.pdf
```

## Render pages as images

Generate thumbnails, visual previews, slide images, or assets for a visual regression test. The CLI uses **1-based page numbers**; the corresponding Node.js page API uses zero-based indices.

### PNG

```sh
udoc render slides.pptx --page 3 --scale 2 --out slide-3.png
```

Use `--scale` to control raster output resolution, in output pixels per point: 1 is 72 DPI, 2 is 144 DPI.

### SVG

```sh
udoc render slides.pptx --page 3 --out slide-3.svg
```

The output extension selects PNG or SVG. SVG is useful when a scalable representation is needed; it is sized in points, so it takes no `--scale`.

## Save and convert compatible formats

Use `save` to write a document in a supported format compatible with its document type. The `--out` extension names the format. For example:

```sh
udoc save data.csv --out data.xlsx
udoc save report.docx --out report.md
udoc save report.docx --out report.html
```

| Document                                | Saves as                                                   |
| --------------------------------------- | ---------------------------------------------------------- |
| Word, plain text, Markdown, HTML, email | `.docx`, `.docm`, `.dotx`, `.dotm`, `.txt`, `.md`, `.html` |
| PowerPoint                              | `.pptx`, `.pptm`, `.potx`, `.potm`, `.ppsx`, `.ppsm`       |
| Excel, CSV, TSV, PSV                    | `.xlsx`, `.xlsm`, `.xltx`, `.xltm`, `.csv`, `.tsv`, `.psv` |
| PDF                                     | `.pdf`                                                     |
| Image                                   | Its own format                                             |
| Project schedule                        | Its own format, unedited                                   |

A CSV, TSV, or PSV saved from a workbook holds its first sheet. An Excel 97–2003 `.xls` saves as `.xlsx`, not `.xls`, a PowerPoint 97–2003 `.ppt` as `.pptx`, not `.ppt`, and a Word 97–2003 `.doc` as `.docx`, not `.doc`. An OpenDocument spreadsheet `.ods` saves as `.xlsx`, a text document `.odt` as `.docx`, and a presentation `.odp` or a drawing `.odg` as `.pptx`, not in their own format. A Numbers spreadsheet `.numbers` saves as `.xlsx`, a Pages document `.pages` as `.docx`, and a Keynote presentation `.key` as `.pptx`; no iWork format is written.

`save` and `export` have different purposes. Saving writes a document representation; exporting to PDF renders its laid-out pages. The CLI is not an arbitrary converter between unrelated document types: `udoc save report.docx --out report.pdf` fails, and `udoc export` makes the PDF.

The CLI can also save an internal udoc package, which every command opens again:

```sh
udoc save slides.pptx --out slides.udoc
udoc export slides.udoc --out slides.pdf
udoc save slides.udoc --out slides-restored.pptx
```

**The `.udoc` package format is in beta.** Compatibility across releases is not guaranteed. Keep durable documents in their original native formats.

## Inspect documents

Use the page count in a script to select processing steps or determine how many previews to generate:

```sh
pages=$(udoc page-count report.docx) || exit 1
printf 'Pages: %s\n' "$pages"
```

`page-count` and `render` use the view the document opens in. A workbook's is the sheet it was saved on, its grid one page; a project schedule's is its task table, one page; and a Markdown, HTML, text or email file's is one page as tall as its text. `export` writes the pages the document prints on, so its PDF can have more pages than `page-count` reports.

### Password-protected documents

Supply the password for a document you are authorized to open:

```sh
udoc render contract.pdf --page 1 --password "$PASSWORD" --out contract.png
```

`--password` takes a Word, PowerPoint or Excel file's password, 97–2003 ones too, an OpenDocument file's, a Pages, Numbers or Keynote file's, or a PDF's user or owner password. A PDF protected by an owner password alone opens without one. A Word, PowerPoint or Excel file saved in its own format stays protected by the same password; a 97–2003 one, an OpenDocument one or a Pages, Numbers or Keynote one saves as `.docx`, `.pptx` or `.xlsx` protected by it too.

Avoid hardcoding passwords in scripts or CI configuration. Command-line arguments may be visible to other processes or recorded in logs; use suitable precautions for sensitive documents.

## Automate document workflows

`udoc` processes one document per command, so loop in your shell to process many.

### Batch conversion

This POSIX shell script converts every Word document in `input/` to PDF. It carries on past a document that fails, names it, and exits non-zero if any did. Save it as `convert.sh` and run `sh convert.sh`:

```sh
mkdir -p output || exit
status=0

for file in input/*.docx; do
  [ -f "$file" ] || continue  # no .docx in input/: the pattern is left as written
  name=$(basename "$file" .docx)
  if ! udoc export "$file" --out "output/$name.pdf"; then
    echo "Failed: $file" >&2
    status=1
  fi
done

exit "$status"
```

### Render a preview for every page

```sh
set -e
mkdir -p previews
pages=$(udoc page-count report.docx)
page=1

while [ "$page" -le "$pages" ]; do
  udoc render report.docx --page "$page" --scale 1 \
    --out "previews/page-$page.png"
  page=$((page + 1))
done
```

Each command opens and lays out the document afresh, and in free mode each activates the engine online, so this script opens the document once per page and once to count them. For a workbook, it renders only the sheet it was saved on.

### Use in CI pipelines

Install the CLI locally as a project dependency if you prefer to pin the version through your lockfile:

```sh
npm install --save-dev @docmentis/udoc-cli
npx udoc export fixtures/report.docx --out report.pdf
```

`npx udoc` runs the copy your project installed. Without one, it may fetch an unrelated npm package named `udoc`, so for a one-off run, name the package: `npx @docmentis/udoc-cli export report.docx --out report.pdf`.

Use your normal `npm ci` workflow for reproducible installs. Store commercial license credentials in your CI secret store, not in version control. Free mode needs network access each time a document opens.

These examples use shell syntax; adapt the scripts for PowerShell or your preferred automation environment.

For high-throughput services or repeated operations on the same open document, consider [`@docmentis/udoc-node`](https://www.npmjs.com/package/@docmentis/udoc-node) to manage document sessions and engine reuse directly. It also edits documents and fills templates, which the CLI does not.

## Supported formats

| Document type     | Common input formats                                                                 |
| ----------------- | ------------------------------------------------------------------------------------ |
| PDF               | `.pdf`                                                                               |
| Word              | `.docx`, `.docm`, `.dotx`, `.dotm`, `.doc`, `.rtf`, `.odt`, `.pages`                 |
| PowerPoint        | `.pptx`, `.pptm`, `.potx`, `.potm`, `.ppsx`, `.ppsm`, `.ppt`, `.odp`, `.odg`, `.key` |
| Excel             | `.xlsx`, `.xlsm`, `.xltx`, `.xltm`, `.xls`, `.ods`, `.numbers`                       |
| Text and markup   | `.txt`, `.md`, `.markdown`, `.html`, `.htm`                                          |
| Email             | `.eml`                                                                               |
| Tabular data      | `.csv`, `.tsv`, `.tab`, `.psv`                                                       |
| Project schedules | `.mpp`, `.xer`, `.xml`                                                               |
| Raster images     | `.jpg`, `.jpeg`, `.png`, `.gif`, `.bmp`, `.tif`, `.tiff`, `.webp`                    |
| Vector graphics   | `.svg`, `.emf`, `.wmf`                                                               |

The format is read from the file's bytes, except for text, Markdown, HTML, email, and tabular data files, which go by their extension. A Pages template `.template`, a Numbers template `.nmbtemplate` and a Keynote theme `.kth` open too, each told from its app's document by its extension.

The CLI processes native document formats, not the interactive Viewer’s video, audio, web, and third-party extension documents. Input support does not imply that every format can be saved back or converted to every other format. For example, email can be saved as a word-processing representation, not as a new EML message. udoc opens macro-enabled documents but never runs their macros.

See the [supported formats guide](https://www.docmentis.com/docs/guide/supported-formats) for details and limitations.

## Licensing

The CLI package is open source under your choice of MIT or Apache-2.0. It uses [`@docmentis/udoc-wasm`](https://www.npmjs.com/package/@docmentis/udoc-wasm), a separately distributed proprietary document engine.

Use all available CLI capabilities for free, including in production and commercial workflows, subject to the free-use terms.

|                     | Free mode                      | Commercial engine license        |
| ------------------- | ------------------------------ | -------------------------------- |
| Engine activation   | Online, at each document open  | Offline, with a license key      |
| Usage reporting     | Required                       | On by default; can be turned off |
| Engine capabilities | All available CLI capabilities | Based on license tier            |
| docMentis branding  | Not applicable                 | Not applicable                   |

Free mode needs an internet connection. Each time a document opens, the engine activates automatically with a free permit from docMentis and reports usage. No document content is sent. Usage reporting is one event per document opened, such as its type and size range, never its content or file name. With a commercial license, the engine verifies your key locally. Usage reporting stays on with a license until you turn it off with `UDOC_DISABLE_TELEMETRY`, which only a valid license honors. Installing a license alone does not disable usage reporting.

### Configure a commercial license

Set the license key and its licensed domain in your environment:

```sh
export UDOC_LICENSE='YOUR-LICENSE-KEY'
export UDOC_DOMAIN='your-licensed-domain.example'
export UDOC_DISABLE_TELEMETRY=1  # optional: stop usage reporting

udoc export report.docx --out report.pdf
```

`UDOC_DISABLE_TELEMETRY` takes `1` or `true` to stop usage reporting, and `0` or `false` to keep it; any other value is an error. Without a license, it is ignored.

The **View** commercial tier covers every `udoc` command: rendering, PDF export, saving, and page counting. Higher tiers add engine capabilities used in other docMentis workflows. A license can cover multiple docMentis packages within the agreed deployment scope; packages are not licensed separately.

### Offline and air-gapped use

With a valid license, `udoc` runs without network access: the license key is verified locally, and a usage report that can't be sent doesn't fail the command. Two connections remain unless you rule them out:

- **Usage reporting** to `www.docmentis.com`, until `UDOC_DISABLE_TELEMETRY=1` turns it off.
- **Google Fonts** (`fonts.googleapis.com` and `fonts.gstatic.com`), for a font a document uses but doesn't embed and udoc doesn't include. Offline, udoc draws a substitute font, so pages can look different. The CLI has no option to turn this off or to supply your own fonts; [`@docmentis/udoc-node`](https://www.npmjs.com/package/@docmentis/udoc-node) has both.

[Compare commercial licenses](https://www.docmentis.com/licensing) · [Request a quote](mailto:licensing@docmentis.com)

## Part of the docMentis ecosystem

| Package                                                                          | Use it for                                                  |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [`@docmentis/udoc-viewer`](https://www.npmjs.com/package/@docmentis/udoc-viewer) | Embedded viewing, presentation, and rich interaction        |
| [`@docmentis/udoc-editor`](https://www.npmjs.com/package/@docmentis/udoc-editor) | Native-format editing, review, collaboration, and templates |
| [`@docmentis/udoc-node`](https://www.npmjs.com/package/@docmentis/udoc-node)     | Programmatic document processing and generation in Node.js  |
| `@docmentis/udoc-cli`                                                            | Terminal commands, scripting, and automated processing      |
| [`@docmentis/udoc-server`](https://www.npmjs.com/package/@docmentis/udoc-server) | Self-hosted document streaming, storage, and collaboration  |

All five products share one document engine. The CLI is independent of the Viewer, Editor, and Server.

## Documentation and support

- [CLI product page](https://www.docmentis.com/products/cli)
- [Developer documentation](https://www.docmentis.com/docs)
- [Supported formats](https://www.docmentis.com/docs/guide/supported-formats)
- [GitHub repository](https://github.com/docMentis/docmentis-udoc)
- [Changelog](https://github.com/docMentis/docmentis-udoc/blob/main/CHANGELOG.md)
- [Report a bug or request a feature](https://github.com/docMentis/docmentis-udoc/issues)

If udoc-cli is useful in your workflow, consider starring the [docMentis repository](https://github.com/docMentis/docmentis-udoc) or sharing feedback about the commands you would like to see next.
