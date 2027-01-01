# Tools Inspection

How an agent comes to understand a document through udoc-tools: what it reads
of the model, the layout and the rendering, in the order it works, for each doc
type, and which tools come first. How those reads answer while parts load, the
layout composes again and others edit is
[Tools Live Document](tools-live-document.md).

Status: proposed. Built so far:

- get_structure in every doc type, but for a PDF's title and author, which
  the engine doesn't read yet, and an image's metadata; list_slides folded
  into it. A workbook's pivot tables are said to be there, not where: the
  engine doesn't read their parts yet.
- read_text, replacing read_document, with each laid-out block's page, a
  drawing's place on its page, and reading by `pages`; a note's mark is its
  id, `[^0-2]`, its number as shown being the layout's.
- read_sheet_cells.
- read_slides and read_text giving text, tables and shapes alike, as
  [Tools Reads](tools-reads.md) has it: every text with its `at` and its
  paragraphs, each with its range.
- The P1 layout facts, alike in read_slides and read_text: each paragraph's
  level, its bullet or number as shown and its lines, a cell's too; a box's
  text's fit; each shape's box as laid out, at any depth; and the shapes a
  slide's layout and master show on it, without their text. A Word header's,
  footer's and note's text and a slide's speaker notes aren't laid out yet.
- read_pages, but for a box for each block of text, which waits for the
  engine to give a page's text in blocks.
- render_slides, render_pages, render_image and render_rect, but for `grid`
  and `marks`, which are P1. render_rect's picture comes with the rect it
  drew, cut to the page, and its scale, the rect's corner being the page's
  point at its upper left.
- render_range, its range measured on its own sheet, shown or not, and drawn
  as one picture in Normal view or one a printed page in Page Layout view; a
  chartsheet whole. Its column letters and row numbers wait for the engine to
  draw them; the UI draws its own.
- read_text_properties and read_shape_properties in a presentation and a
  Word document, list_styles, and read_sheet_cell_properties in a workbook, as
  [Tools Properties](tools-properties.md) has them.
- render_shapes and render_text in a presentation and a Word document, as
  [Tools Rendering](tools-rendering.md) has them: a Word drawing renders with
  render_shapes, as the shape tools take it, and a slide's text with
  render_text. `alone`, and a workbook's render_drawings, wait on the engine.

## Three facets

The engine holds a document in three forms, and each is the only source of
some facts (the engine repo's Core Model and Core Layout designs):

| Facet     | What it is                                                                          | The only source of                                                                                               |
| --------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Model     | The document as authored: its parts by id, their content and properties             | Addresses; what an edit changes; where a value is set                                                            |
| Layout    | The model laid out: planes of pages, boxes, lines of text, inherited values applied | Where things are and how large; whether text fits; page breaks; list labels and field results; a value in effect |
| Rendering | The layout painted, as pixels                                                       | Pictures, charts and effects; how it looks                                                                       |

An agent needs all three, joined by id. A rendering whose shapes it can't name
shows it a problem it can't fix. A layout fact with no address behind it can't
be edited. A model value alone doesn't say what shows: a placeholder's font
size is set on its layout or master, and autofit shrinks it.

## The workflow

An agent works through a document in this order, and back through steps 4, 6
and 7 after each edit, to check it:

1. **Context.** What the person is looking at and has selected.
2. **Orient.** What the document is and how it's organized.
3. **Locate.** Where what the task is about is.
4. **Read.** What it says.
5. **Properties.** How it's styled: as authored, and as it takes effect.
6. **Geometry.** Where it stands, how large, and whether it fits.
7. **See.** How it looks.
8. **Keep current.** Reading again what it's about to change, as others edit
   too.

## Why it changes

What the tools give today, by step:

| Step           | Presentation                 | Word                                           | Spreadsheet                  | PDF                              | Image                      |
| -------------- | ---------------------------- | ---------------------------------------------- | ---------------------------- | -------------------------------- | -------------------------- |
| 2 Orient       | get_structure, list_slides   | get_structure: sections, page setup            | get_structure: sheets, names | get_structure: page count, flags | get_structure: pixel sizes |
| 4 Read         | read_slides                  | read_document: body only, tracked changes made | none                         | none                             | none                       |
| 5 Properties   | none                         | a paragraph's style name                       | none                         | none                             | none                       |
| 6 Geometry     | shapes' boxes in read_slides | a find_text match's page                       | none                         | a find_text match's page         | none                       |
| 7 See          | render_slides                | none                                           | none                         | none                             | none                       |
| 8 Keep current | none                         | none                                           | none                         | none                             | none                       |

- The agent can't read a workbook's cells or a PDF page's text, or see an
  image, a PDF page or a Word page.
- Five editing tools write properties no tool reads: `set_shape_fill`,
  `set_shape_line`, `patch_shape_text_body_properties`,
  `patch_character_properties` and `patch_paragraph_properties`. The agent
  edits them blind, or renders and guesses.
- No read says whether text fits its box, how many lines it takes, which page
  a paragraph is on, or where a floating picture stands. read_slides sends the
  agent to render_slides to see whether text fits.
- read_slides gives a placeholder's text but not its font, which comes from its
  layout or master.
- read_document reads the body from its start, or from a place another tool
  gave, on to its end: never one range, a heading's part, say, and never a
  header, a footer or a note. Its places, `{ section, start }`, aren't the
  `at` and `start` the editing tools take.
- A layout read or a rendering is of whatever is composed when it's made, with
  fonts that haven't arrived drawn in another, in the person's view, at no
  version the agent can name.

## The tools

Each tool by the step it serves, and the facets it gives: **M** model, **L**
layout, **R** rendering.

| Step           | Presentation                                                                   | Word                                                                           | Spreadsheet                               | PDF                                   | Image                                 |
| -------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ----------------------------------------- | ------------------------------------- | ------------------------------------- |
| 1 Context      | get_editor_state **M+L**                                                       | get_editor_state **M+L**                                                       | get_editor_state **M+L**                  | get_editor_state **M+L**              | get_editor_state **M**                |
| 2 Orient       | get_structure **M**                                                            | get_structure **M+L**                                                          | get_structure **M**                       | get_structure **M**                   | get_structure **M**                   |
| 3 Locate       | find_text **M**                                                                | find_text **M+L**                                                              | find_text **M**                           | find_text **L**                       |                                       |
| 4 Read         | read_slides **M+L**, read_charts **M**                                         | read_text **M+L**, read_pages **L**, read_charts **M**                         | read_sheet_cells **M**, read_charts **M** | read_pages **L**, read_form **M+L**   |                                       |
| 5 Properties   | read_text_properties **M+L**, read_shape_properties **M+L**                    | read_text_properties **M+L**, read_shape_properties **M+L**, list_styles **M** | read_sheet_cell_properties **M+L**        |                                       |                                       |
| 6 Geometry     | read_slides                                                                    | read_text, read_pages                                                          | read_sheet_cell_properties                | read_pages                            | get_structure                         |
| 7 See          | render_slides **R**, render_shapes **R**, render_text **R**, render_rect **R** | render_pages **R**, render_text **R**, render_shapes **R**, render_rect **R**  | render_range **R**, render_drawings **R** | render_pages **R**, render_rect **R** | render_image **R**, render_rect **R** |
| 8 Keep current | the reads, again                                                               | the reads, again                                                               | the reads, again                          | the reads, again                      | the reads, again                      |

### The verbs

A tool's verb says what it takes; its noun says what it gives.

- **get**: a state of the whole document or editor, with no target:
  get_structure, get_editor_state.
- **list**: every item of a kind: list_comments, list_styles,
  list_slide_layouts.
- **find**: what matches a query: find_text.
- **read**: a part of the document, by its place or its address: its content
  (read_slides, read_sheet_cells), or its properties where the noun says so
  (read_shape_properties).
- **render**: a part as pixels: whole pages (render_slides), elements
  (render_shapes) or an area of a page (render_rect).

A new verb marks a new action, never a new kind of result. Reading a shape's
properties is the same action as reading its text, so it's `read`, with
`properties` in the noun: the word the editing tools use
(patch_character_properties) and the engine's model does. A read gives the
fields a patch takes, so a value read passes to a patch as it is. `formatting`,
the word people use (Format Cells, Format Shape), would give the agent two
words for one thing, a read's and a patch's.
An `inspect` verb beside `read` would say neither what it gives nor how it
differs, and "inspect the shapes" reads as looking at them closely, their
text too.

what_changed, deferred, would be the one exception: list_changes would fit,
but in a Word document "changes" are its tracked changes.

An editing tool that runs one engine command is named after it, the
command's name in snake case: ReorderSlides is reorder_slides, InsertComment
insert_comment. Every edit command gets such a tool, so the agent's verbs are
the engine's. A tool on a sheet's or a table's rows, columns or cells names its
domain, as a workbook and a table both have them: CreateRows is
create_sheet_rows, a table's InsertRows insert_table_rows, a table's
MergeCells merge_table_cells. A tool that composes several commands, or one of
several tools running the same command in its own way, keeps a name for what
it does: insert_text, delete_text and find_and_replace_text beside
replace_text, insert_shape and insert_table beside InsertShapes,
merge_sheet_cells beside SetCellMerges. A binding tool names its domain, as
its command does: unbind_rows runs UnbindRows, create_text_binding_option
CreateTextBindingOption, and rebind_text the editor's RebindText, by
SetMarkup.

Each doc type reads its content in its own unit: read_slides, read_text,
read_sheet_cells, read_pages. read_text is Word's alone, Word being the one
doc type whose content is a run of text longer than an answer, reached by place. A
slide's texts are short, and read_slides gives each with its `at`; a sheet's
text is in cells, by A1; a PDF's text is reached by page and box, not by
`at`.

### Addresses

A tool that takes a range of text takes it as
[Tools Addresses](tools-addresses.md) has it: `at`, the path to the text, a
step a level, and `start` and `end` in it. read_text, render_text and
read_text_properties take it as the editing tools do, so the agent reads
anything it can edit by the same address.

- **Every range a tool gives is one every tool takes, as given.** A block of
  read_text, a match of find_text, a heading's part in get_structure and a
  comment's anchor in list_comments are each `at`, `start` and `end`, and pass
  to read_text, render_text, read_text_properties or an edit as they are.
  `next`, where a read stopped short, is `at` and `start`.
- Headers, footers and notes take first steps of their own, beside the
  body's, and a section goes by its number: both in
  [Tools Addresses](tools-addresses.md#headers-footers-notes-and-sections).

### Which facets a tool gives

- **Model and layout together** where the agent's question is about place by
  its nature: a slide is spatial, and people name a Word document's parts by
  page. Given apart, the agent has to join two lists by id, and it joins them
  wrong.
- **Layout first**, with the model's addresses in it, where the question starts
  from the layout: what's on page 7, why a page is blank.
- **Properties give both**: the value set, where it's set, and the value in
  effect.
- **Rendering stands alone**: another modality, at an order of magnitude more
  tokens.
- **get_structure gives what nearly every task needs to plan**, whatever
  facet it comes from: a Word document's headings with their pages, say. A
  fact left out doesn't spare the wait for it, since the agent asks for it
  next; it adds a model's round trip on top. get_structure leaves out only
  what few tasks need, the content itself, which the reads give.
- **Facts, never verdicts.** A text 32 points taller than its box is a fact;
  whether that's wrong is the agent's to judge.

### Presentation

- **get_structure**: the slide size; the number people see on the first slide,
  where it isn't 1; the theme's fonts and colors; sections and custom shows; each
  slide's number, id, title and layout, and whether it's hidden. Reads every slide.
- **read_slides**: as today, and also:
    - each paragraph with its level, and its bullet or number as shown;
    - each text's fit: its lines, its height beside its box's, and the autofit
      scale applied;
    - the shapes the slide's layout and master show on it (a logo, a footer),
      marked as theirs.
- **read_shape_properties** and **read_text_properties**: what the shape
  and text tools set, as they take it, each value in effect and whether it's
  set on the shape or the text itself, as
  [Tools Properties](tools-properties.md) has it, for the text in a shape, a
  cell or the speaker notes.
- **read_charts**: each chart's type, title, series and their values.
- **render_slides**, **render_shapes**, **render_text**, **render_rect**.

### Word

- **get_structure**: each section by its number from 1, with its part of the
  body as the range read_text takes, its page setup, and its headers and footers
  by id as the file names them, a section naming none going on with the one
  before's, so the agent sees which sections share one; the headings as a
  tree, each with its page and its part, from it to the next heading as high
  or higher, as the range read_text takes; the page count; how many tables,
  pictures, comments and tracked changes there are. Lays out the whole
  document, which the engine starts on as the document opens.
- **read_text**: any text of the document, a range of it, or the text on
  some pages. It replaces read_document.
    - It takes `at`, `start` and `end`, as the editing tools do: `at` absent
      for the body, `start` absent for its start, `end` absent for its end.
      The body is one text, every section's, so a read runs on across
      sections as the text reads. Or it takes `pages`, `from` and `to`, for
      the text on those pages.
    - It gives each paragraph and table with its `at`, `start` and `end`, its
      style and its page; a list item's label as shown (`3.2`, `a)`); a
      field's result; tracked changes as markup, with who made each and when,
      instead of made; each drawing inline or floating, with its wrap and its
      box on its page; and a cell's text, and a text box's, with its own `at`.
    - The markup is in a block's text alone, `<ins>` and `<del>` around what
      a change inserted and deleted, each with `by` and `date`, and `moved`
      on a move. A block's `start` and `end` count the story as the editing
      tools do, the deleted text in it and no markup.
    - A footnote or an endnote shows where it's referenced, `[^3]`, and its
      text follows the block, with its `at`.
    - On a long range it stops short to keep its answer short, and `next` says
      where to go on.

| To read                       | read_text takes                                                      |
| ----------------------------- | -------------------------------------------------------------------- |
| The body, whole               | nothing                                                              |
| A heading and what's under it | its part, as get_structure gives it                                  |
| A header or a footer          | `at` `[{ header }]` or `[{ footer }]`, by the id get_structure gives |
| A note                        | `at` `[{ footnote }]` or `[{ endnote }]`, as its reference gives it  |
| A cell, a text box            | its `at`, as read_text gives it                                      |
| Around a match, a selection   | `at`, `start` and `end`, as find_text or get_editor_state gives them |
| Pages 12 to 14                | `pages: { from: 12, to: 14 }`                                        |

There's no read_sections. A Word section is a stretch of pages with one page
setup, started wherever the orientation or the margins change, while people
say "section 3.2" for a heading and what's under it. A heading's part is what
they mean, and get_structure gives it.

- **read_pages**: page by page, the blocks that start, go on or end on it; its
  header and footer as shown (`Page 3 of 12`); its footnotes; its floating
  drawings and their boxes; and the space left at its foot.
- **read_text_properties** and **read_shape_properties**: as in a
  presentation, for the text the text tools edit, by their address, and for
  drawings in the text.
- **list_styles**: each style, what it sets, the style it's based on, and
  whether any text is in it.
- **read_charts**.
- **render_pages**, **render_text**, **render_shapes**, **render_rect**.
  render_text takes a range as read_text does, and renders the paragraphs and
  tables it runs through as they show on their pages; render_shapes takes
  drawings by id, as the shape tools do.

### Spreadsheet

- **get_structure**: each sheet's used range, whether it's hidden, its frozen
  panes, its tables with their header rows, its pivot tables, and its charts,
  pictures and shapes, each by id where the file anchors it: the cells it
  stands over, or the cell or the place it's fixed at, with its size; and the
  names defined. Reads every sheet, laying none out.
- **read_sheet_cells**: a range, paged by rows. Each row's cells come as they
  display, and beside them only what differs: a formula, a value the display
  rounds or formats (`12.5%` for 0.125), a merged area, a note.
- **read_sheet_cell_properties**: for a range, each cell's number format, font, fill,
  borders and alignment as they take effect, conditional formatting and a
  table's style applied; its column's width and its row's height; and its text
  as its column shows it: `####`, cut off, or running into the next cell.
- **read_charts**: each chart's type, title, and series by the cells they
  refer to, with their values.
- **render_range**: a range with its column letters and row numbers drawn on,
  and the charts and pictures over it. A sheet's area is a range, so this is
  its render_rect.
- **render_drawings**: charts, pictures and shapes, by id.

### PDF

- **get_structure**: each page's size; the bookmarks, each with its page; the
  form, layers and tags; the document's title and author. Reads every page's
  boxes, none of its content: a page without text, a scan's, is read_pages'
  to tell.
- **read_pages**: each page's text in reading order; on request, a box for
  each block of it; its links and annotations; and, for a page without text
  (a scan's), that it has none.
- **read_form**: each field's kind, value, options, page and box.
- **render_pages**, **render_rect**. A PDF's elements, a block of text, a
  field, an annotation, are reached by the boxes read_pages and read_form
  give.

### Image

- **get_structure**: each frame's size in pixels, its resolution, and its
  metadata.
- **render_image**: the image whole.
- **render_rect**: a region of it, in pixels.

### Every doc type

- **get_editor_state**: as today, with a workbook's visible range, and a Word
  header's or footer's text told by its id.
- **find_text**: as today, with `at` for a match in a Word header, footer or
  note.
- **list_comments**: as today, with the page each comment is on in Word.
- **what_changed**: deferred, the agent reading again what it acts on, as
  [Tools Live Document](tools-live-document.md#others-edits) tells.

### Rendering

Three tools in each doc type, one for each way of saying what to render:

- **Whole pages**: render_slides, render_pages, render_image, and
  render_range, a sheet's area being its cells. They take `size`, `thumbnail`
  at 512 pixels on the long side or `standard` at 1,024. render_slides and
  render_pages take `grid` too: many slides or pages in one picture, to see a
  deck or a document whole.
- **Elements**, by the ids and addresses the reads give: render_shapes,
  render_text, and a workbook's render_drawings. Each is cropped to its box
  as it paints, shadow and outline included, with a margin of what's around
  it, as it stands on its page: what covers it and what it covers are in the
  picture. `alone` renders it without the rest of the page, to see one that
  others cover. An element on more than one page, a table that breaks, comes
  as a picture for each page.
- **An area**: render_rect, a rect on a page in the page's points, or an
  image's pixels. That's the space the reads' boxes are in, so a box from a
  read, or two boxes together, is a rect to render. It's for what isn't one
  element: where two shapes meet, a page's header, a margin, a scan's small
  print.

The agent names what to see and the tool picks the scale: an element or an
area fills the picture, 1,024 pixels on its long side, so small text reads,
up to a zoom past which there's nothing more to make out.

Every render tool takes `marks`: each shape's, block's or drawing's box drawn
with its id, so what the agent sees is what it can name. Each picture comes
with its scale and the page's point at its upper left, so a place on it is a
place on the page.

## Priorities

By what the agent can do once each lands:

- **P0: understand any document, and trust what it reads.** get_structure, the
  read tools, and rendering whole pages and render_rect, in every doc type (a
  scan's small print needs the zoom); read_text, reaching headers, footers and
  notes, with tracked changes, list labels and fields; and the contract in
  [Tools Live Document](tools-live-document.md), which shapes every tool's
  output. Today a workbook and a PDF can't be read, and an image can't be
  seen.
- **P1: check its own edits.** Levels, text fit and the layout's shapes in
  read_slides; pages and drawings' places in read_text; read_pages;
  rendering elements (render_shapes, render_text, render_drawings), marks and
  grids. Most failed edits overflow a box or move a page break, and today the
  agent sees neither.
- **P2: read what it sets.** read_text_properties, read_shape_properties,
  read_sheet_cell_properties and list_styles: what "make it
  consistent" and "match the template" need.
- **P3.** read_charts, read_form, a sheet's printed pages, a PDF page's
  objects, and rendering slide layouts and masters.

## What the engine provides

Reads of the layout that the wasm boundary doesn't have yet:

- Text frames: their lines, the text's extent, the autofit scale, and runs as
  laid out, each property with where it's set.
- The shapes a slide shows from its layout and master.
- Word: a page index (each page's blocks, floating drawings and notes, and its
  header and footer as shown), each block's page, a floating drawing's box,
  list labels and field results.
- Rendering a rect of a page at any scale; an element cropped to the box it
  paints (its ink bounds), in place or alone, across the pages it's on; marks
  drawn; and several pages in one picture.
- Spreadsheet: charts and pivot tables.
- PDF: text blocks with their boxes, and form fields.

The contract's own engine work is in
[Tools Live Document](tools-live-document.md).

## What changes

- get_structure keeps its name and reads what orienting needs, no longer the
  root alone; list_slides folds into it. Its name says it gives how the
  document is organized, not what it says, so the agent still reads the
  content to answer about it. The names passed over:
    - get_overview reads as a summary, and invites one from titles alone.
    - get_outline is a PDF's bookmarks, and every slide's text in
      PowerPoint's Outline view.
    - get_contents and get_table_of_contents read as the content, or as
      headings alone, and Word has TOC fields.
    - get_info and get_metadata read as title, author and dates.
    - A name per doc type, such as get_presentation or get_document, reads as
      a call for the content, the read the agent shouldn't start with, and
      `document` names every doc type in the briefing. Orienting is the same
      step in each doc type, so it's one name, as find_text is; what it gives
      is each doc type's own.
- In a PDF, "structure tree" means its tags. There get_structure's
  description says it gives the pages and the bookmarks, and of the tags only
  whether there are any.
- read_text replaces read_document, its `from` and `next`, `{ section, start }`,
  replaced by `at` and `start`.
- read_slides, get_editor_state and list_comments give more, as above;
  find_text gives `at` for a match in a header, a footer or a note too.
- New tools: read_text, read_pages, read_sheet_cells, read_charts, read_form,
  read_text_properties, read_shape_properties, read_sheet_cell_properties,
  list_styles, render_pages, render_range, render_image,
  render_shapes, render_text, render_drawings and render_rect. what_changed
  is deferred.
- The briefing's "can't" for each gap goes as the gap closes.
- list_slide_layouts, for building slides, is unchanged.
- read_slides gives each slide's transition, and read_animations and
  list_animation_presets are as [Tools Animations](tools-animations.md) has them.

## Open questions

- **read_sheet_cells's form.** A grid in JSON or a table in text, decided by
  measuring which models read back right. Built as JSON, each row's cells an
  array under `columns`, to measure against.
- **Charts' values.** The cache the file keeps, or computed again from the
  cells.
- **Picture sizes, the zoom limit and a grid's limit.** Decided by what
  models can make out in them. Built at 1,024 and 512 pixels on the long
  side, ten pictures a call, and a zoom up to 8 pixels to a point, or to an
  image's pixel, to measure against.
- **An element's margin.** How much of what's around an element its picture
  shows: enough to see it in place, not so much it shrinks.
