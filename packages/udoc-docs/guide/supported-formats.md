---
description: See which formats the docMentis viewer and editor open in the browser, and which of them people can view, edit and export.
---

# Supported formats

docMentis opens 80+ formats: PDF, Word, PowerPoint and Excel files, their
97–2003 binary files, OpenDocument files, Apple's Pages, Numbers and Keynote
files and the rest of the documents below, and video, audio and web content
through extension documents. Edits save back to the original format, or where
a note says so, to its modern Office equivalent.

| Format                      | Extension                                                                                                 | View | Edit | Export                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------- | ---- | ---- | ----------------------- |
| PDF                         | `.pdf`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Word                        | `.docx`, `.docm`, `.dotx`, `.dotm`                                                                        | ✓¹   | ✓⁹   | PDF,&nbsp;SVG,&nbsp;PNG |
| Word 97–2003                | `.doc`, `.dot`                                                                                            | ✓¹   | ✓²   | PDF,&nbsp;SVG,&nbsp;PNG |
| PowerPoint                  | `.pptx`, `.pptm`, `.potx`, `.potm`, `.ppsx`, `.ppsm`                                                      | ✓¹   | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| PowerPoint 97–2003          | `.ppt`, `.pot`, `.pps`                                                                                    | ✓¹   | ✓³   | PDF,&nbsp;SVG,&nbsp;PNG |
| Excel                       | `.xlsx`, `.xlsm`, `.xltx`, `.xltm`                                                                        | ✓¹   | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Excel 97–2003               | `.xls`, `.xlt`                                                                                            | ✓¹   | ✓⁴   | PDF,&nbsp;SVG,&nbsp;PNG |
| Plain text                  | `.txt`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Markdown                    | `.md`, `.markdown`                                                                                        | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| HTML                        | `.html`, `.htm`                                                                                           | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Email                       | `.eml`                                                                                                    | ✓    | ✓⁵   | PDF,&nbsp;SVG,&nbsp;PNG |
| Rich Text Format            | `.rtf`                                                                                                    | ✓    | ✓⁸   | PDF,&nbsp;SVG,&nbsp;PNG |
| OpenDocument Text           | `.odt`, `.ott`, `.fodt`                                                                                   | ✓    | ✓¹⁰  | PDF,&nbsp;SVG,&nbsp;PNG |
| OpenDocument Spreadsheet    | `.ods`, `.ots`, `.fods`                                                                                   | ✓    | ✓¹¹  | PDF,&nbsp;SVG,&nbsp;PNG |
| OpenDocument Presentation   | `.odp`, `.otp`, `.fodp`                                                                                   | ✓    | ✓¹²  | PDF,&nbsp;SVG,&nbsp;PNG |
| OpenDocument Drawing        | `.odg`, `.otg`, `.fodg`                                                                                   | ✓    | ✓¹²  | PDF,&nbsp;SVG,&nbsp;PNG |
| Pages                       | `.pages`, `.template`                                                                                     | ✓    | ✓¹⁴  | PDF,&nbsp;SVG,&nbsp;PNG |
| Numbers                     | `.numbers`, `.nmbtemplate`                                                                                | ✓    | ✓¹⁵  | PDF,&nbsp;SVG,&nbsp;PNG |
| Keynote                     | `.key`, `.kth`                                                                                            | ✓    | ✓¹⁶  | PDF,&nbsp;SVG,&nbsp;PNG |
| CSV                         | `.csv`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| TSV                         | `.tsv`, `.tab`                                                                                            | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| PSV                         | `.psv`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| Microsoft Project           | `.mpp`, `.xml`                                                                                            | ✓¹³  | —    | —                       |
| Primavera P6                | `.xer`, `.xml`                                                                                            | ✓¹³  | —    | —                       |
| JPEG                        | `.jpg`, `.jpeg`                                                                                           | ✓    | ✓⁶   | PDF,&nbsp;SVG,&nbsp;PNG |
| PNG                         | `.png`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| GIF                         | `.gif`                                                                                                    | ✓    | ✓⁶   | PDF,&nbsp;SVG,&nbsp;PNG |
| BMP                         | `.bmp`                                                                                                    | ✓    | ✓    | PDF,&nbsp;SVG,&nbsp;PNG |
| TIFF                        | `.tif`, `.tiff`                                                                                           | ✓    | ✓⁶   | PDF,&nbsp;SVG,&nbsp;PNG |
| WebP                        | `.webp`                                                                                                   | ✓    | ✓⁶   | PDF,&nbsp;SVG,&nbsp;PNG |
| SVG, EMF, WMF               | `.svg`, `.emf`, `.wmf`                                                                                    | ✓    | ✓⁷   | PDF,&nbsp;SVG,&nbsp;PNG |
| Video and audio             | `.mp4`, `.m4v`, `.mov`, `.webm`, `.mp3`, `.m4a`, `.aac`, `.wav`, `.ogg`, `.oga`, `.ogv`, `.opus`, `.flac` | ✓    | —    | —                       |
| HLS streams                 | `.m3u8`                                                                                                   | ✓    | —    | —                       |
| DASH streams                | `.mpd`                                                                                                    | ✓    | —    | —                       |
| YouTube, Vimeo              | Link                                                                                                      | ✓    | —    | —                       |
| Canva                       | Link                                                                                                      | ✓    | —    | —                       |
| Google Docs, Sheets, Slides | Link                                                                                                      | ✓    | —    | —                       |
| Web pages                   | Any URL, with `format: "url"`                                                                             | ✓    | —    | —                       |

1. A password-protected Word, PowerPoint or Excel file opens once its password
   is given, and saves protected by the same password. A password-protected
   Word 97–2003, PowerPoint 97–2003 or Excel 97–2003 file opens once its
   password is given too, and saves as `.docx`, `.pptx` or `.xlsx` protected
   by the same password.
2. A Word 97–2003 document saves as `.docx` and a template as `.dotx`, not in
   its own format. A document from Word 95 or earlier doesn't open. Its frames
   and drop caps aren't positioned yet: their text reads in place. Its WordArt
   bends by its type's default amount (an arch's angle, a wave's depth), not
   the file's, and its vertical text, letter spacing and fit options don't show
   yet.
3. A PowerPoint 97–2003 presentation saves as `.pptx`, a template as `.potx`
   and a slide show as `.ppsx`, not in its own format. A `.pot` or `.pps` is
   told from a `.ppt` by its name, so one opened with neither a name nor a
   format opens as a `.ppt`. Its movies and sounds don't open yet. Its WordArt
   bends by its type's default amount (an arch's angle, a wave's depth), not
   the file's, and its vertical text, letter spacing and fit options don't show
   yet.
4. An Excel 97–2003 workbook saves as `.xlsx` and a template as `.xltx`, not in
   its own format. A workbook from Excel 5.0 or 95 opens too, protected by a
   password or not. A workbook encrypted with Excel's default password opens
   with none asked, as in Excel. Its form controls don't open yet, nor does a
   workbook from Excel 4 or earlier. Its WordArt bends by its type's default
   amount (an arch's angle, a wave's depth), not the file's, and its vertical
   text, letter spacing and fit options don't show yet.
5. An email saves as Word, text, Markdown or HTML, not `.eml`.
6. An animated GIF or WebP, or a CMYK JPEG or TIFF, can't be saved once edited.
7. An SVG, EMF or WMF can't be saved once edited.
8. An RTF document saves as `.docx`, not in its own format. Its frames,
   Word 6 numbering, table styles and equations don't open yet, nor does
   Korean text in the Johab code page that the file doesn't also give as
   Unicode, as Word writes it.
9. A frame or a drop cap in a Word document isn't positioned yet: its text
   reads in place.
10. An OpenDocument text document saves as `.docx` and a template as `.dotx`,
    not in its own format. It is laid out as Word lays it out, so a page can
    break where LibreOffice's doesn't. Its comments open, and its tracked
    insertions and deletions show as tracked; a tracked change of formatting
    doesn't, since the file keeps no record of what it changed. A document
    protected by a password opens once its password is given, and saves as
    `.docx` protected by the same password; one encrypted to an OpenPGP key
    doesn't open.
11. An OpenDocument spreadsheet saves as `.xlsx` and a template as `.xltx`,
    not in its own format. It is laid out as Excel lays it out, so a long
    sheet can break its pages a row away from where LibreOffice does. Its
    formulas show the values the file saved until they recalculate, and a
    function Excel lacks keeps its saved value. A pie chart turns clockwise,
    as Excel draws it. A spreadsheet protected by a password opens once its
    password is given, and saves as `.xlsx` protected by the same password.
12. An OpenDocument presentation or drawing saves as `.pptx` and a template
    as `.potx`, not in its own format; a drawing opens as a presentation, a
    slide to a page. Its transitions and animations play as PowerPoint plays
    them, without their sounds; its 3-D scenes and a line's hollow ends don't
    show yet. A hatch is drawn as the nearest PowerPoint pattern. A
    presentation or a drawing protected by a password opens once its password
    is given, and saves as `.pptx` protected by the same password.
13. A schedule opens view only: its tasks in a table beside a Gantt chart, its
    resources in a table, the tasks with their resources, or the resources with
    their tasks, beside their hours of work over time, the resources beside bars
    of theirs, or the tasks in a network diagram or a calendar, or in Page Layout the pages
    each prints on, whichever program saved it. An `.mpp` from Project 98 or later opens, and
    one protected by a password once its password is given, apart from one
    that Project 2007 or later protected with a password to open. A schedule
    saves as a `.udoc` file, and unedited as its own file, but can't be
    edited yet.
14. A Pages document saves as `.docx` and a template as `.dotx`, not in its
    own format. It is laid out as Word lays it out, so a page can break where
    Pages' doesn't. A page-layout document opens as Pages' own Word export
    writes it: each page's text boxes, shapes and pictures placed on that
    page, and its linked text boxes linked. Its comments open, and its tracked
    changes show as tracked. A document protected by a password opens once
    its password is given, and saves as `.docx` protected by the same
    password. A document from Pages '09 opens too, but for its text wrap,
    the objects a section repeats on each page, the pictures placed on a
    page, and its comments and tracked changes.
15. A Numbers spreadsheet saves as `.xlsx` and a template as `.xltx`, not in
    its own format. Each table opens as a sheet of its own, named as Numbers'
    own Excel export names it, and laid out as Excel lays it out. A sheet's
    charts, shapes and pictures stand around its only table, where they stood
    on the canvas, or beside several tables on a sheet of their own. A chart
    keeps the values the file saved and doesn't follow edits to its table yet,
    and a formula Excel can't express keeps its saved value. Conditional
    highlighting opens as conditional formatting, but for a rule counting in
    quarters, and a pop-up menu as a list of allowed values. A table's
    categories don't open yet, and a slider, stepper or star rating shows its
    value, not the control. A spreadsheet protected by a password opens once
    its password is given, and saves as `.xlsx` protected by the same
    password. A spreadsheet from Numbers '09 opens too, but for its
    comments.
16. A Keynote presentation saves as `.pptx` and a theme as `.potx`, not in its
    own format; a theme's master slides open as its layouts. Its presenter
    notes and comments open. Its transitions and builds play, each as
    PowerPoint's nearest effect, but for a bounce, flip or pop action; a movie
    or a sound shows its poster frame and doesn't play. A presentation
    protected by a password opens once its password is given, and saves as
    `.pptx` protected by the same password. A presentation from Keynote '09
    opens too, its transitions and builds included, but for its comments.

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

- HEIC, AVIF, ICO, TGA, PPM, HDR, EXR and QOI images.
- MKV, AVI and WMV video.
- Pages, Numbers and Keynote files from iWork '08 or earlier, and those
  from iWork '09 protected by a password.
