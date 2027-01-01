# Changelog

The published packages release together, at one version, so each release is
listed once. Its major and minor version are those of the
`@docmentis/udoc-wasm` it is built on, and its patch is its own. What needs a
change in your app to upgrade is under Changed. The
[changelog as of 0.9.10](https://github.com/docMentis/docmentis-udoc/blob/v0.9.10/CHANGELOG.md)
has every change up to then in detail.

## [Unreleased]

### Added

- Text a `.docx` document gives a direction of its own (`w:dir`, `w:bdo`), which
  was missing: it is shown in that direction, can be edited, and is saved with it.
- The phonetic guide over a `.docx` document's text (`w:ruby`: furigana, pinyin),
  which was missing with the text under it: it is shown above the text, stays with
  it through an edit, and is saved with it. HTML exports write it as `<ruby>`.
- The tabs in `.docx` documents that center text or push it to the right whatever
  the tab stops (`w:ptab`), as Word's ready-made headers and footers use, which
  were missing: the text after one stands where it should, and the tab is saved.
  Its `tab` span says where it goes in a `position`.
- The ranges of a protected `.docx` document that some people may edit
  (`w:permStart`, `w:permEnd`), which a save of the edited text dropped, are kept.
  A paragraph's spans hold a range's ends as `permissionStart`, which says whom it
  is for, and `permissionEnd`, one offset each. The editor doesn't enforce the
  protection.
- The text of a Word file embedded in a `.docx` document (`w:altChunk`), which was
  missing, stands in the document's text, as in Word, and is edited with it. A
  document nobody edits is saved with the file as it was; a save of edited text
  has the text in place of the file.
- The other files a `.docx` document takes in, an HTML or RTF file embedded in its
  text and a master document's subdocuments (`w:subDoc`), which a save of the
  edited text dropped, are kept. Each shows as its file's name or address; nothing
  outside the document is opened. A paragraph's spans hold them as `altChunk` and
  `subdocument`, one offset each.
- `session.portable.model.activeContent.dump()` lists every action in a PDF that
  runs a script or launches a program, and where it sits, so that your app can
  warn about the document or refuse it. The engine runs none of them. Scripts in
  XFA forms and multimedia, and the actions of opening or closing a single page,
  aren't listed.
- `session.portable.resolveDestination(destination)` gives the page a PDF link or
  bookmark leads to, and how it shows it, without going there.
- `saveImpact({ format, strategy })` says what a save would cost a PDF: the
  signatures it would be left without, those it keeps that don't permit what was
  changed (`violatedSignatures`), the rights its author gave readers of it, and an
  XFA form an edit has outdated. Ask your user about it before you save.
- A PDF form's signature fields say who signed, when and why, what the signature
  permits, which fields it locks, and the rules for signing the field.
  They don't say whether a signature is valid.
- A shape with PowerPoint's "Slide background fill" (`useBgFill`), which a save of
  the edited slide dropped, keeps it. It is read from `.ppt` files too. The
  shape's `fill` is `"slideBackground"`, which `setShapeFill` takes as well for a
  slide's shapes. The background isn't drawn in the shape yet: what's behind the
  shape shows, also where its style's color did.
- `firstSlideNumber`, on the viewer and the editor, gives the number of a
  presentation's first slide, which is 1 unless its file says another ("Number
  slides from" in PowerPoint). If you show a page's number yourself, add its index
  to this in place of 1. `session.presentation.model.root.firstSlideNumber()` gives
  it too, and the agent tools' `get_structure` where it isn't 1.

### Changed

- A PDF that is signed: a save that leaves its signatures out, which is every one
  but `"incremental"`, now fails with a `UDocError` whose `code` is
  `"signaturesWouldBreak"`. Pass `breakSignatures: true` to `saveToBytes`,
  `requestRemoteCopy` or `download` to save it all the same. For udoc-server, add
  `?breakSignatures=true` to a copy's URL; without it the answer is `409`. For the
  CLI, add `--break-signatures` to `save`. `"incremental"` is the default for a PDF
  opened from its file, so most apps need no change. A PDF opened from a `.udoc`
  file, or with `openLocal`, has no original to append to, so it does need the
  option. There the toolbar's Download button names the signatures and asks the
  user first.
- Without `onLinkClick`, a link in a document opens only if its address is `http`,
  `https`, `ftp`, `mailto`, `tel` or `sms`. To open others, such as your app's own,
  pass `onLinkClick`, which gets every address but a `javascript:` one.
- `execute`: name a picture's image as `blip: { embed: id }` in place of
  `blip: { source: { embed: id } }`, and a linked one's address as
  `blip: { link: address }`. Read them there too.
- A paragraph's spans can hold a `bidi`, text with a direction of its own, with
  spans inside. Where you walk a document's text yourself, go into it as into a
  `smartTag`, or you miss its text and count what follows it too early.
- A paragraph's spans can hold a `ruby` too, text with a phonetic guide over it.
  Go into its spans the same way; the guide itself takes no offsets.
- A link to a slide names the slide by its id, in place of its position:
  `slide: { slideId }` for `slide: { slideIndex }`, in `target` and in
  `action.showJump`. `slideIds()` lists the ids in slide order. In a `.udoc` file
  saved before, a slide with such a link is blank, and the file can't be saved as
  `.pptx`. An edit log that puts one on text leaves it out, and one that puts it
  on a shape no longer replays. Save such a presentation as `.pptx` with 0.9.11
  first, and open that.
- PDF actions, those of links, buttons, form fields and bookmarks: an `Action`
  is now `{ kind, next }`. Read what it does from `kind`, as in
  `action.kind.goTo` in place of `action.goTo`, and what follows it from `next`.
  Within `kind`:
    - `setOcgState` and `trans` are objects in place of strings.
    - `submitForm.url` is now `submitForm.file`.
    - The `file` of `goToR`, `launch`, `importData` and `submitForm` is a
      `FileSpecification` in place of text; its `file` or `unicodeFile` is the name.
    - The `destination` of `goToR` and `goToE` is a `RemoteDestination`, whose page
      is `page: { index, view }`.
    - A kind the engine doesn't know is `unknown: { actionType }`.
- PDF destinations: a `Destination` can also be `structure: { element, view }`, a
  tagged part of the document such as a heading, by its id in the structure tree.
  `goTo`, `goToR` and `goToE` have a `structureDestination` beside their
  `destination`; follow it first where it is set.
- PDF attachments: a `fileAttachment` annotation's `file` is a
  `FileSpecification` in place of text.
- Spreadsheet tables, in `session.spreadsheet.model.sheet(id).tables.dump()`: a
  column's `calculatedColumnFormula` and `totalsRowFormula` hold their formula in
  `formula`, beside `array`, set for an array formula. `autoFilter` is the filter
  itself, what each column picks by, or `null` for a table with none, in place of
  `true` or `false`. `sort` is how the table was last sorted.
- Documents an earlier version kept as a `.udoc` package, as udoc-server keeps
  every one, can open with parts missing: pictures, in a spreadsheet the look of
  every table and the whole of a sheet with a conditional format that sets a fill,
  font, border or number format, or is a color scale, a data bar or an icon set,
  and in a PDF its actions and its file attachments with a name, or all its
  bookmarks or form fields where one of those has an action. Such a PDF then can't
  be saved. Such a spreadsheet can be saved only over its original `.xlsx`, if no
  rows or columns were inserted or deleted before and no missing sheet was edited,
  and rows and columns no longer can be inserted or deleted in a sheet with a
  table. A PDF whose edit log changes such an action or attachment doesn't open.
  Before you upgrade, save these documents in their own format, such as `.docx` or
  `.pdf`, with the version you have.
- If you pass your own `translations` for `print.pagesFromToInvalid`,
  `print.slidesFromToInvalid`, `print.pagesCustomInvalid` or
  `print.slidesCustomInvalid`: name the pages to choose from with `{first}` and
  `{last}`, in place of 1 and `{count}`.

### Fixed

- Presentations that don't number their slides from 1: the slides, the notes pages,
  and what is printed or exported from them, were numbered from 1 all the same.
  Their slides' own numbers show now, also in the viewer's thumbnails, page box,
  search results, comments, print dialog and presenter view, and a number you type
  there or in a slide show is a slide's own. A page's index in the API still counts
  from 0.
- Word documents: text spaced more than single could go on to the next page a line
  early, moving everything after it.
- `.doc` documents: most pictures standing in the text did not show.
- Word documents: a paragraph with a border of its own lost the borders its style
  gives it.
- Word documents: paragraphs and table rows kept with the next ones went on to the
  next page in other places than in Word, where a run of them is longer than a page.
- Word documents: a centered or right-aligned table with an indent, or wider than
  the text, stood out of place.
- Word documents: a floating picture or shape placed from its line stood too low where
  that line opens a paragraph with a space above it.
- `.doc` documents, and `.docx` documents kept in a format before Word 2013's:
  tables with a width in percent were too narrow, a heading that starts a page lost
  the space above it, and several footnotes under one line, or text beside a
  floating picture, moved lines to other pages than in Word.
- `.doc` documents: borders, table indents, rows kept on one page, shapes and their
  corners, turned text boxes, footnote numbering and tracked changes of a paragraph's
  style could be missing or wrong.
- `.doc` documents: fonts the document brings with it were not used, and were not
  kept when it was saved as `.docx`.
- A `"rewrite"` save of a PDF, and a `.udoc` package of one, dropped its title and
  other properties, metadata, language, viewer settings, page labels, attached
  files and scripts.
- After pages were added, deleted or moved in a PDF, its page labels, such as
  roman numerals for a preface, were saved for the wrong pages.
- PDF links and bookmarks to a tagged part of the document, such as a heading, did
  nothing, and a save could drop where they go. Now they work and are kept. So do
  links that name their page by its number.
- A `"rewrite"` save of a PDF form, and a `.udoc` package of one, dropped its XFA,
  which left a form made only of XFA as its "Please wait" page. It also dropped the
  tooltips and actions of groups of fields. Now they are kept.
- Filling in a PDF form that also has an XFA saved the new value beside the XFA's
  old one. Now a save after a field changes leaves the XFA out, and undoing the
  change brings it back.
- A PDF form field you cleared could show its old value again after a save, and
  other fields could turn read-only, where a group of fields shared that setting.
- Filling in a certified PDF form and saving it could make a reader say that the
  document was changed in a way its certification doesn't permit, as more of the
  form was written than the field you filled in. Now only that field is.
- A `"rewrite"` or `"delta"` save of a signed PDF kept the picture of a signature
  that was no longer there, and a `"delta"` one kept the signature too, invalid. Now
  the field is saved unsigned, ready to be signed again.
- Spreadsheets: some cells showed a lone `=` in the formula bar, in place of the
  array formula they belong to or of their value.
- Saving an edited spreadsheet dropped the buttons and embedded objects on it, a
  filter or sort by a long text or a newer icon, and the marks that have Excel work
  a formula out at every calculation.
- Spreadsheets: deleting rows across ones that a table's filter hides deleted those
  too, deleting a filter's header row made the next row its header, and deleting a
  column it picks by left the rows it hid hidden. While a filter hides rows, these
  are refused now.
- Spreadsheets: after rows were inserted or deleted above a sorted table, its sort
  was saved for the wrong rows.
- Spreadsheets: saving one opened from a `.udoc` as `.xlsx` lost what its filters
  pick by and how it was last sorted, for a sheet and for a table.
- Spreadsheets: a conditional format that reads another sheet wasn't shown, and a
  save could drop it. Now it is shown, kept, and follows changes to that sheet.
- Spreadsheets: after rows or columns were inserted or deleted, or a sheet was
  renamed or deleted, a conditional format went on reading the cells where they
  stood before. Now each of its cells is tested by the cells it was tested by,
  and a save splits the format where that takes more than one formula.
- Spreadsheets: a conditional format that finds its cells with `INDIRECT` read the
  wrong ones, and one whose color scale or data bar takes a limit from a cell
  could ignore it.

## [0.9.11] - 2026-12-29

Built on `@docmentis/udoc-wasm` 0.9.11.

### Added

- Slide animations can end with a bounce: slide shows play it, and the editor and
  AI agents can set it.
- Floating tables in `.docx` documents stand where they are placed, with the text
  around them, and continue across pages.

### Improved

- Rendering of gradients and adjusted colors.
- Rendering of `.ppt` presentations: numbered lists, text boxes, and Thai, Hindi,
  Arabic and Hebrew text.
- Rendering of lists numbered in custom formats and in scripts other than Latin.
- Placement of floating pictures and shapes that overlap or run into the margins
  in Word documents.
- Playback of motion paths, Smooth Start and Smooth End in slide shows.
- Viewer and editor: dropdowns that work alike in every panel and dialog, and
  number fields with up and down buttons.

### Fixed

- Viewer and editor: a crafted document could run a script in the page that showed
  it, through a sheet's name or a shape's text.
- Saving after an edit could lose the position of a floating table in a Word
  document, and an animation's bounce or a list's numbering style in a
  presentation.
- Editor: an outline, shadow, glow or reflection set on a picture or shape in a
  line of text covered the lines around it.
- Tools: a picture or shape set to float in a Word document could end up away from
  where it was put.

## [0.9.10] - 2026-12-28

Built on `@docmentis/udoc-wasm` 0.9.10.

### Changed

- Without a bundler: add `@docmentis/udoc-tools/internal` to your import map, as
  the [no-bundler example](examples/no-bundler/index.html) does.
- `execute`: use `patchSectionProperties` in place of `setSectionProperties` and
  `setSectionPageMargins`, and read `headerInserted` and `footerInserted` in place
  of `headerCreated` and `footerCreated`.

### Added

- Editor: headers, footers, page numbers, footnotes and endnotes in Word documents.
- Editor: slide transitions, animations and looping slide shows.
- Editor: a Format panel for the fill, line, effects and 3-D look of shapes.
- Viewer and editor: export any sheet of a workbook, or part of a page.
- Tools: AI agents can edit footnotes and endnotes, and animate slides.

### Improved

- Rendering of tables, footnotes, lists, tab stops and page numbers in Word
  documents.
- Rendering of lines, gradients, shadows, 3-D shapes and symbol fonts.
- Speed of editing long Word documents.
- Smaller font downloads, and faster opening of documents in Node.

### Fixed

- Some Word documents with footnotes or merged table cells never finished opening.
- Saving after an edit could lose page number formats, gutters and symbols in a
  Word document, and pictures in a slide's table.
- Exports and prints could be drawn before their fonts had loaded.
- Slide show animations set to repeat, reverse or rewind played wrongly.
- Editor: duplicated and pasted slides lost their animations.
- Viewer and editor: fly-out menus closed on the first tap on touch screens.

## [0.9.9] - 2026-12-21

Built on `@docmentis/udoc-wasm` 0.9.9.

### Fixed

- Viewer and editor: apps built for production with webpack 5.114 or later
  didn't load.
- Viewer and editor: `create(null)` outside a browser threw a `ReferenceError`
  instead of rejecting as `"unsupported"`.

## [0.9.8] - 2026-12-21

Built on `@docmentis/udoc-wasm` 0.9.8.

### Changed

- Tools: in a Word document, address the body as `{ body: true }` in place of
  `{ section: id }`, name a section by its number, and use `insert_comment` in
  place of `insert_comment_between`.

### Added

- Pages, Numbers and Keynote files open, and save as `.docx`, `.xlsx` and
  `.pptx`.
- Editor: links in Word documents and presentations.
- Editor: pictures, and page, column and section breaks, in Word documents.
- Editor: a Paragraph dialog, and a Page Setup dialog for Word documents.
- Viewer and editor: `preload()` fetches the engine ahead of the first viewer or
  editor.

### Improved

- Rendering of 3-D shapes, line spacing and tables in presentations, and of
  columns and wrapped text in Word documents.
- Viewer and editor: a simpler toolbar, with View and Present as menus.
- Viewer and editor: the engine loads once for a page, behind a loading overlay,
  so further viewers and editors start faster.

### Fixed

- The text after balanced columns in some Word documents didn't show.
- Viewer and editor: the Pan and Zoom tools didn't work on a schedule's Gantt
  chart.
- Viewer and editor: with a license, the first open could ignore
  `showLoadingOverlay: false` and `hideAttribution`.
- Editor: Shift+Enter started a new paragraph instead of a new line.

## [0.9.7] - 2026-12-18

Built on `@docmentis/udoc-wasm` 0.9.7.

### Added

- Equations open from Markdown, HTML, OpenDocument and RTF files, and save to
  Markdown and HTML.
- Equations copy as LaTeX, and search looks inside them.
- Editor: insert and edit equations, written in LaTeX, in Word documents and
  presentations.
- Tools: AI agents can read and write equations.

### Improved

- Rendering of equations, repeated table headers, and headers and footers in
  Word documents.
- Rendering of OpenDocument charts.

### Fixed

- MCP: the document view didn't use a commercial license.

## [0.9.6] - 2026-12-17

Built on `@docmentis/udoc-wasm` 0.9.6.

### Added

- Equations show in Word documents and presentations.
- Viewer and editor: resource usage, task usage, resource histogram, network
  diagram and calendar views of a project schedule.
- Node, CLI, server and MCP: export those schedule views to PDF.
- Fonts recently added to Google Fonts.

### Fixed

- Saving after an edit lost the equations in a Word document or a presentation.

## [0.9.5] - 2026-12-16

Built on `@docmentis/udoc-wasm` 0.9.5.

### Changed

- Viewer and editor: `print()` prints every sheet of a workbook. Pass `sheets`
  to print only some.
- Page images, such as those of `renderPage()` and `exportPageToBytes()`, are of
  the view or sheet shown, not always the first. Show another one first to draw
  it.
- Server: behind a proxy that changes `Host`, pass it on or start `udoc-server`
  with `--origin`. Otherwise uploads, edits and joins from the service's own
  pages are refused.

### Added

- Viewer and editor: a schedule's resources, and the pages it prints on.
- Print and export some of a workbook's sheets, a presentation's notes pages, or
  a schedule on the paper you choose.
- Viewer and editor: `onDownload` receives the file that Download makes.
- Node: a session can show another sheet or view.
- Server: `authorize` decides who may create, read, edit or delete a document.
- Tools: AI agents can insert pictures.
- MCP: the document shows beside the conversation, where a person can edit it
  along with the agent.

### Improved

- Project schedules print and export with their task table beside the Gantt
  chart.

### Fixed

- Workbook formulas saved without a value showed blank, and charts of them were
  empty.
- Some SVG files, such as those from Adobe Illustrator, didn't open.
- Viewer and editor: Word documents in Pageless view, and Markdown, HTML, text
  and email files, printed only one page.
- Viewer and editor: a download could miss the latest edits.
- Viewer and editor: in an iframe, the document took the keyboard from the page
  around it.
- Server: a connection reset while joining a collaboration stopped the server.
- Server: copies of Office documents uploaded with a password failed.

## [0.9.4] - 2026-12-15

Built on `@docmentis/udoc-wasm` 0.9.4.

### Added

- MCP: a new package, `@docmentis/udoc-mcp`, with which an AI agent opens, edits
  and saves documents on your computer.
- Tools: AI agents can add headers, footers, page numbers and slide numbers.
- `execute` can give a Word document's section its own header or footer.

### Improved

- Editor: gradient stops and directions are easier to set in the Fill dialog.

### Fixed

- Viewer and editor: slide shows started before their fonts loaded showed words
  cut off or missing.
- Viewer and editor: a shape larger than the slide showed a gap as a motion path
  moved it.

## [0.9.3] - 2026-12-14

Built on `@docmentis/udoc-wasm` 0.9.3.

### Changed

- Tools: give a sheet cell's pattern as
  `{ pattern: { pattern, color, background } }`, by its DrawingML name, such as
  `pct20` in place of `gray125`.

### Added

- OpenDocument files protected by a password open, and save protected by the
  same password.
- Comments, tracked changes, transitions and animations in OpenDocument files.
- Viewer and editor: a Details panel, more columns, and date, duration and cost
  formats for project schedules.
- Viewer and editor: DASH streams play.
- Editor: gradient and pattern fills for shapes, slide backgrounds and workbook
  cells, and picture fills for shapes and slide backgrounds.
- Tools: AI agents can set slide backgrounds.

### Improved

- Rendering of OpenDocument files, gradient fills in workbooks, and Gantt
  charts.
- Viewer and editor: an updated media player.

### Fixed

- Some documents with zero-height lines in a table cell ran out of memory
  instead of opening.
- Saving a Word document could bring back shading that was set to none.

## [0.9.2] - 2026-12-13

Built on `@docmentis/udoc-wasm` 0.9.2.

### Changed

- `execute`: many commands are renamed, such as `setCells` to `setCellContent`
  and `setSlidesShow` to `setSlideHidden`. See the
  [full list](https://github.com/docMentis/docmentis-udoc/blob/v0.9.10/CHANGELOG.md#092---2026-12-13).
- Tools: many tools are renamed, such as `add_slide` to `create_slide` and
  `list_tracked_changes` to `list_revisions`. See the
  [full list](https://github.com/docMentis/docmentis-udoc/blob/v0.9.10/CHANGELOG.md#092---2026-12-13).

### Added

- OpenDocument text documents, spreadsheets, presentations and drawings open,
  and save as `.docx`, `.xlsx` and `.pptx`.
- Microsoft Project and Primavera P6 schedules open, view only, as a task table
  and a Gantt chart.
- Drawings, notes and links to other workbooks in Excel 5.0/95 workbooks.
- Animations made in PowerPoint 97.
- `execute` can edit the text of a Word document's headers and footers.
- Tools: AI agents can make every edit the editor can, in workbooks, PDFs and
  images too.

### Improved

- Rendering of shadows, WordArt, freeform shapes and 3-D shapes in Office
  97–2003 files.
- Playback of animations in PowerPoint 97–2003 files.

### Fixed

- Text in some Excel 5.0/95 workbooks and RTF files, Japanese, Chinese and
  Korean most of all, came out as the wrong characters.
- Lists numbered through a list style in a Word document showed no numbers, and
  a save could drop them.
- Setting a column's width in a Word table did nothing.
- Merging table cells across a merged cell could leave a cell hidden.
- Commands could overwrite part of a workbook's array formula.
- Downloading an unedited document from a local collaboration service gave a
  converted copy.

## [0.9.1] - 2026-12-11

Built on `@docmentis/udoc-wasm` 0.9.1.

### Changed

- Tools: read an edited table from `table`, not `cells`, and the shape
  `set_shape_box` changed from `shape`.

### Added

- RTF documents open, and save as `.docx`.
- Excel 5.0 and 95 workbooks open.
- Office 97–2003 templates and slide shows open.
- Speaker notes, comments, transitions and animations in PowerPoint 97–2003
  files, and tracked changes, bookmarks and table styles in Word 97–2003 files.
- More kinds of password protection in Word and Excel 97–2003 files.
- Tools: AI agents can suggest edits to a Word document as tracked changes.
- Tools: AI agents can make and fill templates, read styles and formatting, and
  see parts of a page as pictures.

### Improved

- Office 97–2003 files opened with a password save protected by the same
  password.
- Rendering of kerning, line breaks and empty content controls in Word
  documents.
- Tools: text edits keep the formatting, links and comments of the words they
  don't change.

### Fixed

- Making or filling a template could turn text bold.
- Viewer and editor: documents didn't open in a `srcdoc` or `about:blank`
  iframe.
- Viewer and editor: `create` never settled where a Content Security Policy
  blocked its worker.
- Viewer and editor: tracked changes to a tag weren't listed for review.
- Editor: Accept and Move to Next could skip a change.

## [0.9.0] - 2026-12-09

Built on `@docmentis/udoc-wasm` 0.9.0.

### Changed

- A `TextBody` holds its story under `content`, as `{ story }`, not under
  `story`.

### Added

- Word, Excel and PowerPoint 97–2003 files (`.doc`, `.xls` and `.ppt`) open, and
  save as `.docx`, `.xlsx` and `.pptx`.
- Office files protected by a password open, and `.docx`, `.xlsx` and `.pptx`
  files save protected by the same password.
- Tools: a new package, `@docmentis/udoc-tools`, with which an AI agent or a
  script reads and edits documents.
- Viewer, editor and Node: `listTools()` and `callTool()` run those tools on the
  open document.
- Viewer, editor and Node: `agentBriefing()`, `listGuides()` and `readGuide()`
  tell a model how to work with documents, and `toolContent()` gives it results
  it can cite.
- Viewer and editor: `getCellRects()` measures cells on a sheet that isn't
  shown.

### Improved

- Viewer and editor: Download gives the original file, byte for byte, until
  something changes it.
- Rendering of linked text boxes in Word documents, reflections and paragraph
  spacing in presentations, and chart labels.

### Fixed

- Viewer: downloads left out the comments made in it.
- Viewer: documents opened from a `.udoc` package couldn't be downloaded.
- A `"rewrite"` save dropped document properties, and a workbook's hyperlinks,
  data validations and protection.
- Dynamic array formulas in a workbook were saved as legacy array formulas.
- Searching a Word document straight after an edit could miss matches.

## [0.8.32] - 2026-12-06

Built on `@docmentis/udoc-wasm` 0.8.35.

### Improved

- Rendering of merged table cells that run across pages in Word documents.
- Editor: undo takes back a run of typing in one step.
- Editor: formatting and deleting many paragraphs of a long Word document takes
  about half the time.

### Fixed

- Some scanned PDFs made of fax images showed blank pages.
- Editor: double-click, triple-click and dragging didn't select text in some
  table cells and text boxes.

## [0.8.31] - 2026-12-04

Built on `@docmentis/udoc-wasm` 0.8.34.

### Added

- Templates can repeat, choose or leave out whole rows of a table.
- Editor: Repeat, Condition and Choice for table rows in PowerPoint templates.

### Improved

- Editor: selected rows, columns and tables act as a block of cells, and Delete
  clears their text.
- Editor: clearer labels, list separators and sample data in templates.

### Fixed

- Editor: edits to a table or drawing inside a Word table's cell were lost.
- Filling a template left a table inside a Word table's cell unfilled.
- Editor: a changed binding kept showing its old name.

## [0.8.30] - 2026-12-03

Built on `@docmentis/udoc-wasm` 0.8.33.

### Changed

- Making and filling templates needs `automation` in your license, which
  `editing` no longer includes. Have it added to a key issued before this
  release.

### Added

- Editor: find and replace in Word documents and presentations, from the Search
  panel or with `replaceMatches`.
- CLI and server: `UDOC_DISABLE_TELEMETRY` stops usage reporting, with a
  license.

### Fixed

- Editor: `generateToBytes` could reject a template that had just opened.
- Viewer and editor: `viewControlsPlacement` didn't move a spreadsheet's zoom
  controls.

## [0.8.29] - 2026-12-02

Built on `@docmentis/udoc-wasm` 0.8.32.

### Changed

- The `.udoc` format is in beta, and a later release may not open a file that an
  earlier one saved. Keep your documents in their own format.

### Added

- Word documents can be templates, filled with data in the editor, Node or the
  server.
- Viewer and editor: the Data panel for Word templates.
- Editor: an Automation tab for Word documents.

### Fixed

- Editor: in a Word table's cell, a click on a content control's placeholder
  didn't select it.

## [0.8.28] - 2026-12-01

Built on `@docmentis/udoc-wasm` 0.8.31.

### Changed

- Viewer and editor: a workbook's selection in `UDocSelection` holds `sheet`,
  `ranges`, `activeRange` and `activeCell` under `spreadsheet.cells`. To select
  cells, call `selectCells` instead of building one.

### Added

- Viewer and editor: `selectCells`, `selectedRanges`, `getCellContent` and
  `getCellRects` work with a workbook's cells by address.
- Viewer and editor: `goToRect` brings part of a page into view.
- Viewer and editor: `getPageText` and `getPageTextQuads` read a PDF page's text
  and where it stands.
- Viewer and editor: `find` searches without showing the results.
- Viewer and editor: `setPageSubset` shows only some of a document's pages.
- Viewer and editor: `enableTextSelection` turns text selection on or off.
- Viewer and editor: `"selection:changed"` says what is selected, and whether a
  drag is still going.

### Improved

- Rendering of merged cells in Word tables that run across pages.
- Editor: editing a long Word document is much faster.

### Fixed

- Some Word documents with merged cells, or table rows beside a floating
  picture, laid out pages without end.
- Viewer and editor: going to a page, link or search result just after a
  document opened could land elsewhere.
- Viewer and editor: PDF links that name only a page did nothing.
- Viewer and editor: a tap on a touch screen didn't open a form field or place
  the caret.
- Viewer and editor: a call to change a drawn annotation could change another
  one.

## [0.8.27] - 2026-11-30

Built on `@docmentis/udoc-wasm` 0.8.30.

### Changed

- Server: give `createUDocServer` the options of `UDocNode.create`, such as
  `license`, in place of a `udoc` instance.
- Node: the `wrapper` option is gone. Remove it.

### Added

- Templates can repeat, choose or leave out whole slides.
- Editor: Repeat, Condition and Choice for slides, marked in the thumbnails.
- Node and server: a template's bindings list the slides it binds.
- Editor: rotating an object shows its angle.

### Improved

- Page breaks around rows and paragraphs kept together in Word documents.
- Viewer and editor: a click on an empty part of a slide selects the slide.

### Fixed

- Some Word documents with rows or paragraphs kept together laid out empty pages
  without end.
- Viewer and editor: going to a page just after a document opened could land
  pages before it.

## [0.8.26] - 2026-11-29

Built on `@docmentis/udoc-wasm` 0.8.29.

### Changed

- `execute`: use `setMarkup`, `insertBindingOption`, `deleteBindingOption`,
  `bind` and `unbind` in place of `replaceMarkup`, `addBindingOption`,
  `addBindingOtherwise`, `removeBindingOption` and `removeBindingOtherwise`.
- `execute`: give the range of a comment, and the place a drawing moves to, as
  `TextStoryPointer`s, not offsets.
- Viewer and editor: use `setOverlay` and `removeOverlay` in place of
  `OverlayManager`, which is gone.
- Editor: use the `showPageControls` option in place of `pageActions` and
  `pageInserts`, which are gone with `createI18n`.

### Added

- Viewer and editor: dragged shapes, objects and annotations snap to the page
  and to each other, with guides.
- A command the document can't take rejects as `refused`, or `409 refused` from
  the server.
- Editor: Track Changes records changes to a template's bindings, and a deleted
  drawing.

### Improved

- Rendering of exact line heights, page breaks in tables and floating pictures
  in Word documents.
- Editor: typing, deleting and replacing text in a long Word document is faster.

### Fixed

- Editor: a new sheet had no tab until an undo, and a deleted one left an empty
  tab.
- Editor: undoing a delete in a Word document lost footnote references, fields
  and equations.
- Editor: paragraphs that two people added to a PDF at once could run together.

## [0.8.25] - 2026-11-23

Built on `@docmentis/udoc-wasm` 0.8.28.

### Changed

- `execute`: use `createPage`, `createSlide`, `createSlideSection`,
  `createWorksheet`, `createRows` and `createColumns` in place of the `insert…`
  commands, and `replaceText`, `insertShapes` and `replaceCells` in place of the
  paste commands.
- `execute`: give the ends of a text range as pointers, `{ offset, markup? }`,
  not offsets.
- Read a choice's options from its entry's `options`, in place of
  `bindingChoice`, which is gone. Other binding types changed too: see the
  [full list](https://github.com/docMentis/docmentis-udoc/blob/v0.9.10/CHANGELOG.md#0825---2026-11-23).
- Node: `bindings()` gives a `BindingReport`, with its `entries`, in place of a
  `BindingCatalog`.

### Added

- Viewer, editor and Node: `execute` resolves with what its command did, ids
  included.

### Improved

- Editor: typing in a long Word document is much faster.
- Editor: the caret steps in and out of a Word document's content controls.
- Rendering of empty content controls in Word documents.

### Fixed

- Opening a Word document dropped its empty content controls within a paragraph.
- Editor: Enter above a table in a Word document made the table disappear.
- Editor: with Track Changes on, a table inserted after typed text was accepted
  or rejected along with it.
- Viewer and editor: selecting text by a drag could collapse as the pointer
  crossed another shape.
- Viewer and editor: thumbnails jittered in browsers whose scrollbars take room,
  as on Windows.
- Viewer and editor: with a license, `hideAttribution` left some docMentis
  marks.

## [0.8.24] - 2026-11-18

Built on `@docmentis/udoc-wasm` 0.8.27.

### Added

- Editor: PowerPoint templates. An Automation tab binds text and shapes to data,
  previews the result and generates filled presentations.
- Editor: `generateToBytes` fills a template from code.
- Viewer and editor: a Data panel shows the data a template needs.
- Node: `execute()`, `automation()` and `bindings()` edit a document and fill
  templates.
- Server: routes that fill a template, or make a new document from one.
- Editor: paste slides, sections, pages, PDF annotations and workbook cells,
  formulas included.
- Editor: Cut moves a workbook's cells.
- Editor: Increase Font Size and Decrease Font Size.
- Viewer and editor: formatting marks in presentations.
- Viewer and editor: `revisionDisplay` and its setter and event. The
  `revisionView` names still work, but are deprecated.

### Fixed

- Editor: Increase Indent did nothing where a paragraph's indent came from its
  style.
- Editor: text typed at a page break in a Word document could land on the next
  page.
- Editor: Backspace and Delete at the edge of an empty content control could
  remove it.

## [0.8.23] - 2026-11-16

Built on `@docmentis/udoc-wasm` 0.8.26.

### Added

- Viewer and editor: copy slides, sections, pages, PDF annotations, and a
  worksheet's rows, columns and objects.
- Editor: cut slides, sections, pages and PDF annotations.
- Editor: paste tables and shapes into Word documents, slides and images.

### Improved

- Editor: whole rows and columns copied from a table paste as new rows and
  columns.

### Fixed

- Editor: Cut and Delete on text or cells could remove the whole text box or
  table.
- Editor: Cut could delete content the browser had refused to copy.
- Editor: text pasted into a worksheet, or between documents of different kinds,
  was dropped.
- Viewer and editor: copied text lost its line breaks in other apps.
- Viewer and editor: text copied from a Word document with tracked changes
  included what was hidden.

## [0.8.22] - 2026-11-15

Built on `@docmentis/udoc-wasm` 0.8.25.

### Added

- Pictures placed in a worksheet's cells.
- Editor: drag pictures and shapes in Word documents.
- Editor: select the pictures, shapes and charts over a worksheet's cells.
- Editor: every cell alignment, with orientation, indents and a Format Cell
  Alignment dialog.

### Improved

- Rendering of angled, stacked and right-to-left text in worksheet cells.
- Viewer and editor: Search and Comments are buttons on the toolbar.
- Editor: a Text tab for workbooks, and clearer names for page and slide
  commands.
- Editor: pictures over a worksheet's cells keep to their move and size settings
  as rows and columns change.

### Fixed

- Viewer and editor: fonts registered by a relative URL didn't load.
- Viewer and editor: documents didn't open on a page at an IPv6 address.
- Viewer and editor: a collaborator who fell behind with unsent edits couldn't
  catch up.
- Editor: a worksheet's charts didn't follow the cells they plot, and were saved
  with old values.
- Editor: New Slide didn't show the slide it added.
- Server: merging branches failed on a page both had edited after their logs
  were cut.

## [0.8.21] - 2026-11-13

Built on `@docmentis/udoc-wasm` 0.8.24.

### Changed

- Server: a `DocumentStore` of your own must keep branches, versions and merges,
  with methods such as `getVersions`, `putVersion` and `getBranches` in place of
  `getCheckpoint`, `putCheckpoint`, `getCheckpointVersions`, `getCheckpointLog`
  and `getCuts`.

### Added

- Editor: a review mode that records each edit to a Word document as a tracked
  change.
- Viewer and editor: a Revisions panel lists a Word document's tracked changes,
  and Next and Previous step through them.
- Editor: accept or reject one tracked change, those shown, or all of them.
- Viewer: comment on Word, Excel and PowerPoint documents.
- Viewer and editor: slide shows can cover the browser window, and `noExit`
  keeps them from being ended.
- Viewer and editor: move the caret by word, by paragraph, and through a Word
  document's tables.
- Server: document branches, versions and merging.
- Viewer, editor and Node: methods that open and save take their options as an
  object. The earlier forms still work, but are deprecated.

### Improved

- Viewer and editor: Word documents with tracked changes open in Simple Markup.
- Viewer: text and shapes on a slide select as they do in the editor.
- Rendering of outlined text in PDFs, and of turned pictures in Word documents.

### Fixed

- Viewer and editor: the view didn't follow the caret out of sight.
- Viewer and editor: the arrow keys could stick at a page break, or stop inside
  an emoji.
- Editor: Delete didn't remove a picture selected in a Word document.

## [0.8.20] - 2026-11-11

Built on `@docmentis/udoc-wasm` 0.8.23.

### Changed

- Viewer and editor: an `Annotation`'s `modified` and `created` are ISO 8601
  strings. Stop giving or reading them as PDF dates.

### Added

- Right-to-left text, such as Arabic and Hebrew, in Word, PowerPoint and Excel
  documents.
- Viewer and editor: the comments of Word, Excel and PowerPoint documents, in
  the Comments panel and on the page.
- Editor: add, answer, resolve and delete those comments.
- Viewer and editor: search by regular expression.
- Viewer and editor: `visiblePages` and `visiblePages:changed` tell which pages
  are on screen.
- Viewer and editor: lines join a search result or a comment to its place on the
  page.
- Viewer and editor: a PDF can open with its thumbnails or layers showing.

### Improved

- Rendering of table widths, shading, line heights and Arabic fonts in Word
  documents.
- Editor: clearer icons for tables and for arranging shapes.

### Fixed

- Saving a Word, Excel or PowerPoint document could lose its comments, or the
  text they were on.
- Saving dropped data that newer versions of Office add to a file.
- Viewer and editor: a panel the app had hidden could open out of sight.
- Editor: Backspace while composing text with an input method also deleted the
  selection.

## [0.8.19] - 2026-11-09

Built on `@docmentis/udoc-wasm` 0.8.22.

### Added

- Editor: insert and delete a workbook's rows and columns.
- Editor: a Cell tab formats a workbook's cells: font, fill, borders, alignment,
  number format and merging.
- Editor: lookup, dynamic array, text and financial functions recalculate as a
  workbook is edited.

### Improved

- Conditional formatting in workbooks works with lookup, text, date, financial
  and engineering functions.

## [0.8.18] - 2026-11-09

Built on `@docmentis/udoc-wasm` 0.8.21.

### Changed

- `execute`: use `patchCharacterProperties`, `patchParagraphProperties` and
  `patchShapeTextBodyProperties` in place of `setCharacterProperties`,
  `setParagraphProperties` and `setShapeTextBodyProperties`, and the selection
  edit `patchSectionPageMargins` in place of `setSectionPageMargins`.

### Added

- Editor: insert tables in presentations, Word documents and images, and format
  them on the Table tab.
- Editor: workbooks recalculate as they are edited.
- Editor: Tab types a tab, or moves between a table's cells.
- Editor: font and paragraph controls format every selected cell of a table.
- Viewer and editor: formatting marks show where a floating picture or shape is
  anchored, and in the editor its anchor can be dragged.

### Improved

- Conditional formatting in workbooks works with math, statistical and logical
  functions.
- Editor: new table rows and columns take the format of those beside them.

### Fixed

- Diagonal borders of table cells didn't show.
- Editor: resizing a table on a slide did nothing.
- Editor: deleting paragraphs from a Word document could leave their space
  behind.

## [0.8.17] - 2026-11-07

Built on `@docmentis/udoc-wasm` 0.8.20.

### Improved

- Rendering of text boxes and automatic text color in Word documents, and of
  flipped shapes and double lines.

### Fixed

- Drawings in the older VML format, such as text boxes and watermarks, were
  missing from Word documents.
- Saving could drop custom XML parts, and a presentation's tags.
- Editor: SVG, EMF and WMF pictures inserted into a presentation were stretched.

## [0.8.16] - 2026-11-06

Built on `@docmentis/udoc-wasm` 0.8.19.

### Changed

- `execute`: give `TextCharacterProperties` and `TextParagraphProperties` as
  objects, `{ props }`, not arrays.
- Node: `cutLog` and `catchUp` need a license that includes collaboration.

### Added

- Viewer and editor: tracked changes in Word documents, with a Review tab to
  choose what shows.
- Viewer and editor: an Outline panel for Word documents.
- Viewer and editor: hidden text, breaks and section ends among a Word
  document's formatting marks.
- Editor: text boxes on PDF pages, slides and images, and pictures on PDF pages.
- Editor: Change Shape, Change Layout and Delete Slide.
- Editor: opacity for fills, lines and PDF objects.

### Improved

- Rendering of tabs, line heights, line spacing and links in Word documents.
- Viewer and editor: a more compact ribbon, and in the editor a tab for slides,
  images and PDF pages.
- Viewer and editor: a trackpad swipe turns one page at a time in single-page
  view.
- Editor: rulers measure from the column the caret is in, and are easier to
  drag.

### Fixed

- Tracked insertions in a Word document didn't show, and a save lost its tracked
  changes.
- Text in custom XML or smart tags in a Word document didn't show, and a save
  lost it.
- Viewer and editor: Chrome flickered where the UI was clipped to rounded
  corners.
- Editor: No Fill and No Line didn't work on a PDF's paths.
- Editor: Delete in New Slide's layout picker deleted what was selected behind
  it.

## [0.8.15] - 2026-11-05

Built on `@docmentis/udoc-wasm` 0.8.18.

### Changed

- Server: a `DocumentStore` of your own must implement `putCut`, `getCuts`,
  `getCheckpointLog`, `getCheckpointVersions`, `getOriginalIdMap`,
  `getModifiedPartIds` and `getRemovedPartIds`.
- Server: an edit log kept as `crdt.loro` isn't read, only `crdt_delta.loro`.
  Save a copy of your edited documents before upgrading.

### Added

- Server: list a document's checkpoints, and open or save one.
- Viewer and editor: `openRemote` opens a checkpoint, read-only.
- Node: `cutLog`, `catchUp` and `baselineVersion` shorten a document's edit log,
  and `openRemote` can save over the original.

### Improved

- Server: long edit logs are cut, so documents open with less memory, and
  editors rejoin by themselves.

### Fixed

- Slides and sheets deleted from a document stayed in the saved file.
- `saveToBytes` without a strategy refused to save to another format, or from a
  package.
- Presentations in a `.udoc` package couldn't be saved as PPTX.
- Images opened from a `.udoc` package were recompressed on save, and SVGs
  refused.
- Copies of a document kept on a server were rewritten instead of keeping the
  original's content.
- Justified text in some PDFs ran past its column.

## [0.8.14] - 2026-11-04

Built on `@docmentis/udoc-wasm` 0.8.17.

### Added

- Viewer, editor and Node: `setWatermarks` draws text, a shape or an image over
  pages, in prints and exports too.
- Viewer and editor: `setWordprocessingView` and `setSheetView` choose how a
  Word document or a sheet shows.
- Viewer and editor: animated GIFs play in slide shows.
- Editor: a Table tab for presentations and Word documents.

### Improved

- Documents with a long edit log open in a fraction of the memory.

### Fixed

- Saving turned animated GIFs into still pictures.
- Translucent colors were too dark in prints, thumbnails and PNG exports.
- Viewer and editor: characters that no available font covers were blank.
- Viewer and editor: the presenter view could show a broken image for the next
  slide in Chrome.
- Viewer and editor: a slide show could stop at a slide that had no way to
  advance.

## [0.8.13] - 2026-11-03

Built on `@docmentis/udoc-wasm` 0.8.16.

### Added

- Viewer and editor: headless mode. `create` takes `null` for its container, to
  render, export and edit with nothing on the page.
- Viewer and editor: Canva designs, and Google Docs, Sheets and Slides, open by
  their links, view only.
- Viewer and editor: scroll and turn pages from the keyboard.
- Viewer and editor: 3-D models, links, triggers and more effects in slide
  shows.

### Improved

- Viewer and editor: timing and playback of slide show animations and morphs.
- Rendering of bullets on slides.

### Fixed

- Saving a presentation lost its 3-D models.
- Exporting a large worksheet to PNG or SVG failed, or gave a blank image.
- Viewer and editor: inside a `<form>`, their buttons and fields submitted it.
- Viewer and editor: in a `display: flex` container, they collapsed to no width.
- Viewer and editor: `destroy` could log uncaught errors.

## [0.8.12] - 2026-11-02

Built on `@docmentis/udoc-wasm` 0.8.15.

### Added

- Viewer and editor: extension documents. `registerExtensionDocument` adds kinds
  of document the engine doesn't read.
- Viewer and editor: video and audio files, HLS streams, and YouTube and Vimeo
  videos.
- Viewer and editor: web pages, with `format: "url"`.
- Viewer and editor: PDFs play as presentations.
- Viewer and editor: 24 more slide transitions, and Morph by word or character.

### Improved

- Viewer and editor: the presenter view opens in its own window, and a dialog
  sets up the show.
- Viewer and editor: Morph matches pictures and text better between slides.

### Fixed

- Viewer and editor: a morph that took long to prepare could be skipped.
- Viewer and editor: slides ignored the transition of their layout or master.

## [0.8.11] - 2026-11-01

Built on `@docmentis/udoc-wasm` 0.8.14.

### Added

- Viewer and editor: presentations play as slide shows, with transitions,
  animations and Morph.
- Viewer and editor: a presenter view with notes, a timer and a choice of
  screen.
- Viewer and editor: preview a slide's transition and animations in place.
- Viewer and editor: `startSlideShow`, `endSlideShow`, `isSlideShowPlaying` and
  `"slideShow:changed"`.

### Improved

- Viewer and editor: slide numbers stand beside the thumbnails.

## [0.8.10] - 2026-10-31

Built on `@docmentis/udoc-wasm` 0.8.13.

### Changed

- Viewer and editor: `pageRotation` and `setPageRotation` turn a PDF's pages
  alone. Don't rely on them for Word documents.

### Added

- Workbooks export to PDF.
- Viewer and editor: a Page Layout view of workbooks, and printing of the
  current sheet.
- Viewer and editor: a Slide Master view of presentations.
- Editor: every preset shape and connector, on slides and images.
- Editor: a paragraph style picker for Word documents.

### Improved

- Large workbooks open and scroll with far less memory.
- Viewer and editor: the page stays steady as panels open and close.
- Editor: the ribbon follows what is selected.

### Fixed

- Saving a presentation lost its newer transitions, such as Morph.
- Viewer and editor: printing a workbook always printed its first sheet, as one
  page.

## [0.8.9] - 2026-10-30

Built on `@docmentis/udoc-wasm` 0.8.12.

### Added

- Markdown, HTML and email files open as Word documents, and save as Markdown or
  HTML.
- Office templates, slide shows and macro-enabled files save in their own
  formats.
- Region map charts draw without geography of their own. If you serve the engine
  yourself, serve its `geography/` folder too.
- Viewer and editor: a View tab on every document.
- Viewer and editor: a dialog asks what splits a CSV file when it isn't clear.
- Viewer and editor: formatting marks in view mode.

### Improved

- Rendering of waterfall, box & whisker, treemap and other newer charts.
- Rendering of bullets, links, vertical text, WMF pictures, SmartArt and 3-D
  shapes.
- CSV files split by tabs or vertical bars are recognized.
- Viewer and editor: a more compact ribbon and toolbar.

### Fixed

- CLI: `udoc save` failed for another format of the same type, such as a `.docx`
  saved as a `.dotx`.

## [0.8.8] - 2026-10-29

Built on `@docmentis/udoc-wasm` 0.8.10.

### Added

- Footnotes and endnotes show in Word documents.
- Text files open, and save as text.
- Viewer and editor: a formula bar and keyboard navigation in workbooks.
- Viewer and editor: a Pageless view of Word documents.
- Viewer and editor: a color picker for any color.
- Viewer and editor: hide other people's pointers.
- Editor: type into a workbook's cells, and add, rename, move, hide and delete
  its sheets.
- Editor: rotate, flip, crop and resize images, and draw shapes on them.

### Improved

- Rendering of superscripts in Word documents, picture backgrounds on slides,
  and charts saved without values.

### Fixed

- Viewer and editor: the selection didn't move with its text when a web font
  loaded.
- Editor: changing a line's color, weight or dash removed its arrowheads.
- Editor: Fill and Line did nothing on a Word document's drawings.
- Editor: New Slide showed notes pages in place of slide layouts.

## [0.8.7] - 2026-10-28

Built on `@docmentis/udoc-wasm` 0.8.9.

### Added

- Viewer and editor: a presentation's sections, hidden slides and speaker notes,
  and a Notes Page view.
- Editor: select, move, duplicate, rotate and delete pages and slides in the
  thumbnails.
- Editor: edit speaker notes and sections, and hide slides.

### Fixed

- A `"rewrite"` save of a presentation dropped its notes and sections, and
  showed its hidden slides.
- Editor: Duplicate Slide left out the speaker notes.
- Editor: added and deleted slides were saved in the wrong sections.
- Viewer and editor: Escape in a menu also closed the side panel.
- Viewer and editor: thumbnails of rotated pages were squeezed.

## [0.8.6] - 2026-10-27

Built on `@docmentis/udoc-wasm` 0.8.8.

### Added

- Editor: rulers show the selection, margins, indents and tab stops, which can
  be dragged.

### Improved

- Rendering of text in columns, and of doughnut chart labels.
- Editor: sharper rulers that fit the zoom.

### Fixed

- Text in SVG, EMF and WMF images didn't draw, or drew in the wrong font.
- Viewer and editor: with several pages on screen, `currentPage` could give the
  second page of a document at its top.

## [0.8.5] - 2026-10-27

Built on `@docmentis/udoc-wasm` 0.8.7.

### Added

- Editor: handles reshape warped text.

### Fixed

- Viewer and editor: selections, clicks and search matches missed the letters of
  warped text.
- Viewer and editor: warped text in a font installed on the computer drew
  straight, or not at all.
- Viewer and editor: search results had the wrong headings in presentations and
  workbooks.

## [0.8.4] - 2026-10-26

Built on `@docmentis/udoc-wasm` 0.8.6.

### Changed

- Viewer and editor: read `pageCount` in place of `composedPageCount` from
  `document:edited`, and in the editor pass it to `pageActions` and
  `pageInserts`.
- Viewer and editor: color the rulers and scrollbars with
  `--udoc-canvas-guide-background` and `--udoc-canvas-scrollbar-background`.
  `--udoc-canvas-background` no longer does.

### Added

- Viewer and editor: `enableAnnotation` and `enableFormFilling` turn annotating
  and form filling off.

### Improved

- Viewer and editor: PDFs and presentations show every page number and thumbnail
  from the start.
- Viewer and editor: presentations open one slide at a time. Set `scrollMode`
  for another way.

### Fixed

- Viewer and editor: going to a far page of a long document froze the viewer.
- Viewer and editor: selected text didn't highlight in PDFs with bitmap fonts.
- Viewer and editor: scrolling stalled on PDF pages made of thousands of pieces
  of text.

## [0.8.3] - 2026-10-25

Built on `@docmentis/udoc-wasm` 0.8.5.

### Fixed

- Viewer and editor: a document opened after another stayed blank, or redrew
  only in part as it scrolled.

## [0.8.2] - 2026-10-25

Built on `@docmentis/udoc-wasm` 0.8.4.

### Changed

- CLI: `udoc render` needs an `--out` that ends in `.png` or `.svg`.

### Added

- Documents other than spreadsheets export to PDF, and pages to SVG.
- Viewer and editor: `exportToBytes` and `exportPageToBytes` export from the
  browser.
- Three-color scales and region names in map charts.

### Fixed

- Node: `openRemote` could stop the process on Node 21 and later.
- Server: a request for a page image, a page count or a copy could stop the
  server.

## [0.8.1] - 2026-10-24

Built on `@docmentis/udoc-wasm` 0.8.3.

### Changed

- Viewer and editor: pages count from 0 in `goToPage`, `currentPage`,
  `currentPage:changed`, `renderPage` and `PrintOptions.pages`. Take 1 off the
  numbers you pass.
- A `.udoc` package that 0.8.0 saved from a PPTX may not load slides that link
  to other slides. Make it again from the PPTX.

### Added

- Emoji draw in color.
- Edited DOCX, PPTX and XLSX files save with their edits.
- Viewer and editor: `goToSheet`, `currentSheet` and `sheets` work with a
  workbook's sheets.

### Improved

- Viewer and editor: large worksheets open much faster.
- Viewer and editor: scrolling and typing no longer wait for background work.
- Viewer and editor: workbooks open on the sheet they were saved on, and hidden
  sheets have no tab.

### Fixed

- Emoji such as ❤️ left a gap, and keycaps such as 1️⃣ drew their digit twice.

## [0.8.0] - 2026-10-23

Built on `@docmentis/udoc-wasm` 0.8.2.

### Changed

- Viewer: the API is new.
  [Migrate from 0.7](https://www.docmentis.com/docs/guide/migrate-from-0-7)
  walks through the move, and
  [API-COMPARISON.md](packages/udoc-viewer/API-COMPARISON.md) maps every export
  of 0.7 to what replaces it.
- Viewer: call `UDocViewer.create(container, options)` in place of
  `UDocClient.create` and `client.createViewer`, and `open` in place of `load`.
- Viewer: options say what they show, such as `showToolbar: false` for
  `hideToolbar: true`, and events are renamed, such as `page:change` to
  `currentPage:changed`.
- Viewer: annotation calls and events take a new `Annotation` type, and find an
  annotation by its `name`.
- Viewer: locate the engine with `wasm: { baseUrl, cdnUrl }`, and allow
  `worker-src blob:` in a Content Security Policy.
- Viewer: CSS variables are renamed. Set your brand color with
  `--udoc-color-primary`.
- Viewer: browsers must be Chrome or Edge 91, Firefox 105, or Safari 16.4, or
  later.
- Viewer: gone are ico, tga, ppm, hdr, exr and qoi images, the fonts panel,
  slide transitions and animations, and document utilities such as `compose` and
  `extractImages`.

### Added

- The first release of the editor, Node, CLI, server and `udoc-ui` packages.
- Viewer: form filling in PDFs, and audio and video playback.
- Viewer: tools to highlight, comment, stamp and draw, and replies to comments.
- Viewer: TSV and PSV files, and CSV files split by semicolons.
- Viewer: `setOverlay` draws over the pages, and `password` opens a protected
  document.
