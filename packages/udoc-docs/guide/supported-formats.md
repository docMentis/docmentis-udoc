---
description: See which formats the docMentis viewer and editor open in the browser, and which of them people can view, edit and export.
---

# Supported formats

docMentis supports all these document formats. Edits save back to the original
format.

| Format                      | Extension                                                                                                 | View | Edit | Export                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------- | ---- | ---- | ----------------------- |
| PDF                         | `.pdf`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Word                        | `.docx`, `.docm`, `.dotx`, `.dotm`                                                                        | ✓¹   | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| PowerPoint                  | `.pptx`, `.pptm`, `.potx`, `.potm`, `.ppsx`, `.ppsm`                                                      | ✓¹   | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Excel                       | `.xlsx`, `.xlsm`, `.xltx`, `.xltm`                                                                        | ✓¹   | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Excel 97–2003               | `.xls`                                                                                                    | ✓¹   | ✓²   | PDF,&nbsp;SVG,&nbsp;PNG |
| Plain text                  | `.txt`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Markdown                    | `.md`, `.markdown`                                                                                        | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| HTML                        | `.html`, `.htm`                                                                                           | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Email                       | `.eml`                                                                                                    | ✓    | ✓³   | PDF,&nbsp;SVG,&nbsp;PNG |
| CSV                         | `.csv`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| TSV                         | `.tsv`, `.tab`                                                                                            | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| PSV                         | `.psv`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| JPEG                        | `.jpg`, `.jpeg`                                                                                           | ✓    | ✓⁴   | PDF,&nbsp;SVG,&nbsp;PNG |
| PNG                         | `.png`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| GIF                         | `.gif`                                                                                                    | ✓    | ✓⁴   | PDF,&nbsp;SVG,&nbsp;PNG |
| BMP                         | `.bmp`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| TIFF                        | `.tif`, `.tiff`                                                                                           | ✓    | ✓⁴   | PDF,&nbsp;SVG,&nbsp;PNG |
| WebP                        | `.webp`                                                                                                   | ✓    | ✓⁴   | PDF,&nbsp;SVG,&nbsp;PNG |
| SVG, EMF, WMF               | `.svg`, `.emf`, `.wmf`                                                                                    | ✓    | ✓⁵   | PDF,&nbsp;SVG,&nbsp;PNG |
| Video and audio             | `.mp4`, `.m4v`, `.mov`, `.webm`, `.mp3`, `.m4a`, `.aac`, `.wav`, `.ogg`, `.oga`, `.ogv`, `.opus`, `.flac` | ✓    | —    | —                       |
| HLS streams                 | `.m3u8`                                                                                                   | ✓    | —    | —                       |
| YouTube, Vimeo              | Link                                                                                                      | ✓    | —    | —                       |
| Canva                       | Link                                                                                                      | ✓    | —    | —                       |
| Google Docs, Sheets, Slides | Link                                                                                                      | ✓    | —    | —                       |
| Web pages                   | Any URL, with `format: "url"`                                                                             | ✓    | —    | —                       |

1. Password-protected Word, PowerPoint and Excel files don't open yet.
2. An Excel 97–2003 workbook saves as `.xlsx`, not `.xls`. Its charts,
   drawings and comments don't open yet, nor does a workbook from Excel 95
   or earlier.
3. An email saves as Word, text, Markdown or HTML, not `.eml`.
4. An animated GIF or WebP, or a CMYK JPEG or TIFF, can't be saved once edited.
5. An SVG, EMF or WMF can't be saved once edited.

[Extension documents](./extension-documents) describes the video, audio and web formats, and how to add your own.

[`@docmentis/udoc-node`](/api/udoc-node/), the `udoc` command line and [`@docmentis/udoc-server`](/api/udoc-server/) open all of these except the video, audio and web formats.

## The `.udoc` format

The viewer, the editor, udoc-node and the `udoc` command line can also save a
document as a `.udoc` file, with `saveToPackage` or `udoc save`, and open it
again. udoc-server keeps each version of a document as one.

The `.udoc` format is in beta and still changing: a later release may not open
a `.udoc` file an earlier one saved. Keep the documents you need in their own
format, and don't build on udoc-server's versions and branches anything that
needs them to last across an upgrade.

## Not supported today

- The binary Word and PowerPoint formats of Office 97–2003: `.doc` and `.ppt`.
- OpenDocument files (`.odt`, `.ods`, `.odp`) and RTF.
- HEIC, AVIF, ICO, TGA, PPM, HDR, EXR and QOI images.
- MKV, AVI and WMV video, and DASH streams.
