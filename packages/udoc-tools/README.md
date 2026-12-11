# @docmentis/udoc-tools

**Tools for AI agents and scripts to read and edit udoc documents.**

Each tool is a name, a description written for a model, and a JSON Schema of
its input: an entry in MCP's tool list, and in the Claude API's `tools` with
`inputSchema` named `input_schema`. A host lists the tools for the open
document, and runs a call in the worker that holds the document's session. A
tool edits through the session as any edit does, so its edits undo, save and
reach collaborators like any other.

Its tools so far:

- `get_editor_state` says what's open, its format and its file's name, and who
  else is editing it, each where they are and what they've selected, what the
  person means by "this". A selection is told as the editor nests it, each
  level tagged as the engine's is: in a presentation slides, sections, or on a
  slide shapes, a shape's text or a table's cells; in a Word document text in
  a section, down through the tables and text boxes it holds, a header or a
  footer, or text across sections. Each level names what holds the selection
  by the ids the editing tools take, a slide's number or a shape's name
  beside them, and the innermost has the text selected. In a workbook it's
  the sheet and the cells, by A1 address; in a PDF pages, text, annotations,
  with what they say, or what's drawn on a page; and in an image pages or the
  shapes marked up on one.
- `get_structure` gives the document's structure without its content, the
  first call to find one's way around it: in a presentation its slides in
  order, by number and id, each with its title, its slide layout and whether
  it's hidden, its themes' heading and body fonts and theme colors, its
  sections, custom shows and slide size; in
  a Word document how many pages it has, laid out whole once its fonts are
  in, its body's sections in order, each with how it starts, its pages'
  size, margins and columns, and the headers and footers it names, by id,
  one naming none going on with the section before's, its headings as a
  tree, as the Navigation pane lists them, each with its page and its part,
  the range of what's under it, which `read_text` reads, and how many
  tables, pictures, charts, other drawings, comments and tracked changes it
  holds; in either,
  from its automation too, whether it's a template or an instance made from
  one, with the template's id and whether it holds data; in a workbook its
  sheets in tab order, hidden ones said, each with its used range, its
  frozen panes, its tables with their header rows, whether it has pivot
  tables, and its charts, pictures and shapes with where the file anchors
  each, and the names it defines; in a PDF how many pages it has and their
  sizes, its bookmarks with the page each goes to, and whether it has a
  form, layers and tags; and in an image its pages, with their sizes in
  pixels and their resolution.
- `list_slide_layouts`, in a presentation, lists its slide layouts by name,
  slide master by slide master, as the editor's New Slide menu does: those
  `add_slide` and `set_slides_layout` take, each with the placeholders a slide
  built on it gets, by kind, such as `title` and `body`, a footer's, a date's
  and a slide number's left on the layout. It reads no slide, so it's quick.
- `read_slides` reads a range of slides, all by default: each slide's shapes
  back to front, by name and kind, with the placeholder each fills, its
  position, size and rotation on the slide as laid out, its text, a table's
  cells, a picture's alternative text and a group's shapes, beneath them the
  shapes its slide layout and master show on it, and the slide's speaker
  notes. Each text, a shape's, a cell's or the notes', comes as `read_text`
  gives a Word document's: its address, and its paragraphs, each with its
  range, its list level, and, but in the notes, its bullet or number as shown
  and how many lines it takes. A shape's text says too how it fits its box,
  its height beside the box's and autofit's shrink. The slides are laid out
  once the fonts and pictures they ask for are in, and it says which fonts
  stood in for any that aren't here. It stops short of a size limit and says
  where to go on. How shapes and their text look, `read_shape_properties`
  and `read_text_properties` say.
- `render_slides` draws a range of slides as pictures, PNGs 1,024 pixels on
  their long side, or 512 as thumbnails, ten at most a call, for the model to
  see how they look: their colors and pictures, how shapes sit together,
  whether text fits.
- `read_text`, in a Word document, reads any text of it by its address: the
  body by default, running on across sections, a range of it, such as a
  heading's part `get_structure` gives, the body's text on some pages,
  `pages: { from, to }`, a header or a footer by its id, a footnote or an
  endnote, a cell or a text box. Each paragraph and table comes with its
  range, which every tool that takes a range takes as given; each paragraph's
  text with its tracked changes as markup, who made each and when, its
  paragraph style and a list item's level; each table's id and cells; the
  pictures and text boxes in the text, with their ids, sizes, whether they're
  inline or floating, and their alternative text; and a note's text after the
  paragraph that refers to it, `[^id]`. A cell's, a text box's and a note's
  text is read as any text is, with its own address. The body's text, the
  cells and the text boxes in it come as the document is laid out, as
  `read_slides` gives a slide's: each block with the page it starts on, and
  the one it ends on where it runs on, each paragraph with its bullet or
  number as shown, such as `•` or `3.2`, and how many lines it takes, a text
  box's text with how it fits its box, and each picture and text box, and
  each shape in them, with its position, size and rotation on its page. The
  body is laid out once the fonts and pictures it asks for are in, and it
  says which fonts stood in for any that aren't here. It stops short of a size
  limit and says where to go on.
- `read_cells`, in a workbook, reads a range of a sheet's cells, its used
  range by default, row by row: each cell's text as it displays, in its
  number format, and beside it only what differs, its formula, its value
  where the text shows it rounded or formatted, and the comment or note on
  it, with the merged areas among them. Empty rows are left out. It stops
  short of a size limit and says where to go on.
- `read_pages`, in a PDF, reads a range of pages, all by default: each page's
  text in reading order, as search reads it, or that it has none to read, a
  scan's; its links, with the page, the web address or the file each goes to;
  and its annotations as they show, with who made each, what it says and the
  replies to it. Each link and annotation has its box on the page as it
  shows, turned as it's turned. It stops short of a size limit and says where
  to go on.
- `read_text_properties`, in a presentation or a Word document, reads the
  properties of a text the text tools edit, by the address and range they
  take: each paragraph's, and its text in runs of like properties, each
  run's, by the names and in the vocabulary `patch_paragraph_properties` and
  `patch_character_properties` take, so a value read passes to a patch as it
  is. Each value is the one in effect, as the text is laid out, a theme's
  color by name or the `#RRGGBB` it shows; `set` names those set on the text
  itself, which the `clear_` tools take back. A Word paragraph comes with its
  style, and a table with each cell's text read alike. It stops short of a
  size limit and says where to go on.
- `read_shape_properties` reads shapes on a slide, or drawings in a Word
  document's text, by the ids the shape tools take: each one's fill, outline,
  text body properties, and outline's shape with its adjust values, as
  `set_shapes_fill`, `patch_shapes_line`, `patch_shapes_text_body_properties`
  and `set_shapes_geometry` take them, each in effect, its placeholder's, its
  theme style's and its preset's defaults folded in, with those set on it.
- `list_styles`, in a Word document, lists its paragraph and character
  styles: each by name, the style it's based on, what it sets of its own in
  the patch tools' vocabulary, and how many paragraphs or runs of the body are
  in it; and the document's defaults.
- `read_cell_properties`, in a workbook, reads how a range of a sheet's cells
  look, its used range by default, as the sheet draws them: each format once,
  its number format, font, fill, borders and alignment in effect, a table's
  style and true conditional formats laid on the cell's own, with the cells
  that draw with it as ranges; each column's width and row's height in
  points; and where a cell's text shows otherwise than `read_cells` gives it,
  `####` or another form its column makes, running into the cells beside it,
  cut off at its side, or wrapped. It reads 5,000 cells a call and says where
  to go on.
- `render_pages`, in a Word document or a PDF, draws a range of pages as
  pictures, as `render_slides` draws slides: a Word document's as Print
  Layout shows them, laid out as far as the last, a PDF's as they show,
  turned as they're turned. `render_image` draws an image's pages so, never
  with more pixels than it has.
- `render_range`, in a workbook, draws a range of a sheet's cells, its used
  range by default, as the sheet shows it, with the charts and pictures over
  it, as `render_slides` draws slides, up to 8 pixels to a point: one picture
  in Normal view, and in Page Layout view one for each printed page it
  reaches. A chartsheet draws whole. It measures the range on its own sheet,
  whichever one the view shows, and leaves the view where it was.
- `render_shapes`, in a presentation or a Word document, draws shapes on a
  slide, or drawings in a Word document's text, by the ids the shape tools
  take: a picture of each on its slide or page, cropped to what it paints,
  its outline, shadow and text past its box included, with 12 points around
  it, so what's beside it, over it and under it shows too. Each is 1,024
  pixels on its long side, up to 8 to a point, ten at most a call, and comes
  with the slide or page it's on, the rect it shows and its scale, as
  `render_rect` gives them. One that shows nowhere, hidden or off its page,
  comes without a picture.
- `render_text` draws a text the text tools edit, by the address and range
  they take: a picture of each slide or page showing some of the range,
  cropped to the lines of the paragraphs and tables it runs through, with 12
  points around them, each with its rect and scale. It draws ten pages at
  most a call and says where to go on.
- `render_rect` draws a rect of a slide, a page or an image, in its points or
  an image's pixels from its top left corner as it shows, to see a part
  closer: a picture 1,024 pixels on its long side, zoomed in up to 8 pixels
  to a point, or to one of the image's. It gives back the rect it drew, cut
  to the page, and its scale, so a place on the picture is a place on the
  page.
- `find_text` finds text in the document: each match with its page and the
  words around it, and in a presentation or a Word document the path to its
  text, or in a workbook its sheet and its cell.
- `list_comments`, in a presentation, a Word document or a workbook, lists
  the comment threads, each with who wrote it, when, what it says, what it's
  on, the text it's on quoted with the path to it or the cell it's on, and its
  replies. Resolved threads are left out unless asked for.
- `find_and_replace_text` makes every match in a presentation or a Word
  document the new text, as the editor's Replace All does, writing only what
  differs, as `replace_text` does, as one step to undo, leaving the selection
  as it was. A match no path reaches, such as one
  in a Word document's header, is left as it was, and counted.
- `insert_text`, `delete_text` and `replace_text`, in a presentation or a
  Word document, insert, delete and replace text where a path reaches:
  paragraphs, the first joining the text before them and the last the text
  after, in the format where they go. `replace_text` writes only what
  differs, word by word, so the words it keeps stay as they were, with their
  format, links, comments and fields. Given no range, it rewrites all of a
  shape's or a cell's text, each new paragraph in the format of the one in
  its place: its bullet, level and alignment, and its first character's
  font, size and color; a shape without text, such as a drawn rectangle,
  gets it. In a Word document a paragraph
  can name its paragraph style. `delete_text` deletes paragraphs and tables
  whole, a range running over them.
- `patch_character_properties` and `patch_paragraph_properties` set the
  properties given of text where a path reaches, keeping the rest, as the editor's
  Text tab sets each: bold, italic, underline, strikethrough, size, typeface,
  color and highlight, a theme's or `#RRGGBB`, capitals and small capitals,
  superscript and subscript, letter spacing and a link; and its paragraphs'
  alignment, bullets or numbers, list level, indents, spacing before and
  after and line spacing, and in a Word document how they break across
  pages. `clear_character_properties` and `clear_paragraph_properties` take
  them back to what the text inherits, and `indent_paragraphs` indents or
  outdents paragraphs, a list's by a level.
- `set_paragraph_style`, in a Word document, puts the paragraphs where a
  path reaches in a paragraph style, such as `heading 2` or `List Bullet`, as the
  editor's style gallery does.
- `set_table_cells`, in a presentation or a Word document, sets a table's
  cells' text, writing only what differs in each, as `replace_text` does. `add_table_rows` and
  `add_table_columns` add empty ones where they're asked for, formatted as
  those beside them, as the editor's Insert buttons do, and
  `delete_table_rows` and `delete_table_columns` delete them.
  `patch_cell_character_properties` and `patch_cell_paragraph_properties` set
  the properties given of all the text in a table's cells, whole rows or
  columns of them or every one, as the editor's Text tab does with the cells
  selected.
- `set_shape_box` moves, sizes and turns a shape to a box as `read_slides`
  gives one, in points on the slide, a shape in a group too, keeping what it
  isn't given. `delete_shapes` deletes shapes, `set_shapes_hidden` hides them
  or shows them again, `set_shapes_fill` fills them with a color or with
  none, `patch_shapes_line` sets their outline's color, width and dash,
  keeping what it isn't given, `set_shapes_geometry` changes their outline's
  shape to a preset's, with the adjust values given, as Change Shape does,
  and `patch_shapes_text_body_properties` sets
  how their text sits in them: top to bottom, its distance from each edge,
  whether it wraps and what gives where it outgrows its shape. In a Word
  document these but `set_shape_box` work on the drawings in a text, by the
  ids `read_text` gives them: its pictures, text boxes and
  shapes, a drawing deleted with the place it takes in the text.
- An edit of text, a table or shapes answers with what it changed, as
  `read_slides` or `read_text` reads it, once the fonts and pictures it asks
  for have arrived: a text edit the paragraphs it changed, from the one it
  starts in to the one it ends in, with how their text fits its box or, in a
  Word document, the pages they're on, and `find_and_replace_text` each text
  it changed so; a table edit the table; a shape edit the shapes, each where
  it stands. Where they haven't arrived in 30 seconds, it fails with
  `layout_not_ready`, saying the edit is made. A long answer stops short, and
  says where the blocks it changed go on.
- `add_slide` adds a slide on the slide layout named, with the layout's
  placeholders, empty, for `replace_text` to fill, as the editor's New Slide
  does.
  `duplicate_slides`, `move_slides`, `delete_slides` and `set_slides_hidden`
  copy, move, delete, and hide slides or show them again, by their ids, and
  `set_slides_layout` puts slides on another layout, their placeholders
  following it, as the editor's Layout menu does. Each edit, like every
  tool's, is one step to undo.
- `add_comment` leaves a comment, signed with the agent's name, for the people
  working on the document to see and answer: in a presentation on a slide, a
  shape or text in a shape, in a Word document on text where a path reaches, and in
  a workbook on a cell, by its sheet's name and its A1 address.
  `add_comment_reply` answers a thread, `set_comment_resolved` resolves one or
  opens it again, and `delete_comments` deletes comments, a thread's replies
  with it.
- In a Word document, an edit can be a suggestion: a tracked change under
  the agent's name, for the person to accept or reject. Each tool Track
  Changes can record takes `track` and answers `tracked`, and while the
  editor tracks changes, as `get_editor_state` says, every edit is one; the
  tools it can't record, a table's columns and a drawing's fill, outline,
  visibility and how its text sits, refuse with `untrackable`, changing
  nothing. `list_tracked_changes` lists the tracked changes as a review pane
  groups them, each with who made it, when, its text and the path to it, and
  `accept_tracked_changes` and `reject_tracked_changes` settle them by id, or
  all of them, as Accept All and Reject All do.
- `undo` and `redo`, in a presentation, a Word document or a workbook, undo
  the editor's last edit and redo it, a step at a time, as its Undo and Redo
  do: only the edits made in the editor the tools work in, never another
  collaborator's.

Others edit the document as the model works, and its parts load as a tool
first needs them, so a tool's description says what it costs and what can
change after it: a slide's number changes as slides move, its id never.

Text is addressed by `at`, the path to it, a step a level, each step one
level of the command the tool runs, found in what the one before reaches: in
a presentation `{ slide }` or `{ notes }`, then `{ shape }` or
`{ table, row, column }`; in a Word document `{ section }`, then any number
of `{ table, row, column }`, a cell of a table in the text before, and
`{ drawing, shape }`, a shape's text in a drawing there, so a table in a
cell, or a text box in one, is reached as the body is. The paths' order is
in their schema, so a call that breaks it is refused before the tool runs.
The table and shape tools take `at` to what holds the tables and shapes they
act on. `start` and `end` are the engine's own pointers into the text `at`
reaches, as the reads, `find_text`, `get_editor_state` and the edits that
write text give them, and `quote` the text the model means there, which a
tool checks before it changes anything: where a collaborator's edit has
moved it, it's found again where the text says it once, and otherwise the
call fails, saying to read it again.

## In a host

```ts
import { callTool, listTools } from "@docmentis/udoc-tools";

// Anywhere: the tools to tell a model about.
const tools = listTools("presentation");

// In the worker that holds the session: run a call. It returns what the tool
// returns, typed by its name.
const { matches, more } = await callTool(session, "find_text", { query: "Q3 Results" });

// What the host knows that the session doesn't goes with the call: the name
// of the document's file, for a tool to tell the model; the name of the
// agent, which its comments are signed with; and the mode it's in, which
// get_editor_state tells it: `shared` where it works the person's own viewer
// or editor with them, as two people at one keyboard and mouse, `dedicated`
// where it has one of its own.
const context = { fileName: "Q3 review.pptx", agentName: "Claude", mode: "dedicated" } as const;
const state = await callTool(session, "get_editor_state", {}, context);
```

Each tool declares its input and its output, and the list gives both as JSON
Schema. A call that fails rejects: with a `ToolError` for the tool's own
failure, its code one the tool declares in its `errors`, and with a `UDocError`
otherwise, saying why: no document open, no such tool, input its schema
rejects, or the engine failing. A host hands the model the output as JSON, or
the error's message, marked as an error.

An output can hold pictures, as the render tools' do: `{ type: "image",
mimeType, data }`, the data base64, as MCP gives an image. `toolContent(output)`
turns an output into content for the model, as MCP's and the Claude API's tool
results take it: the output's JSON as text, each picture marked there
`[image N]`, then the pictures as images.

```ts
import { toolContent } from "@docmentis/udoc-tools";

const content = toolContent(await callTool(session, "render_slides", { from: 2, to: 2 }));
// [{ type: "text", text: '{"slides":[{"n":2,"id":"…","image":"[image 1]"}]}' },
//  { type: "image", mimeType: "image/png", data: "iVBORw0…" }]
```

The document's text a tool reads comes with where it is: a paragraph
`read_text` or `read_slides` reads, wherever it is, a PDF page's text
`read_pages` reads, and a match `find_text` finds each have a
`source` beside their `text`, a `udoc:text` URI naming the story the text is in
by id, the range of it, its page or slide, and whether it's in the slide's
speaker notes.
`toolContent` gives each such text as a source a model can cite, `{ type:
"source", source, title, text }`, after the pictures, marking it in the JSON
`[source N]`. A host hands the Claude API each as a search result with its
citations on, a block a line, after all of a turn's tool results, since a tool
result that holds a search result can hold nothing else; `{ firstSource }`
numbers a tool result's sources on from the last's. Claude's replies cite
them. To show the person a cited text, the host reads its source with
`parseSource(uri)`, finds the text with the viewer's or editor's `find`, and
takes the match whose `searchMatchSelection` is in the source's story, as
`textRangeOf(selection)` says, nearest its range: the story's id doesn't change
as others edit, where a range moves.

```ts
const read = toolContent(await callTool(session, "read_slides", { from: 2, to: 2 }));
// [{ type: "text", text: '{"slides":[{"n":2,…,"shapes":[{"id":"…",…,"text":{"at":[…],"blocks":[{"kind":"paragraph",…,"text":"[source 1]"}]}}]}]}' },
//  { type: "source", source: "udoc:text?story=0-c4&start=0&end=10&slide=2", title: "Slide 2", text: "Q3 Results" }]
```

A viewer lists the tools with `{ readOnly: true }`, so it offers only those that
read. That decides what is offered, and refuses nothing.

## The briefing and the guides

A tool's description says what that tool does. What the model is to know
across them comes with them, written for it, in markdown:

- `agentBriefing(docType, options)` is what it's to know before it calls a
  tool: that it's working in docMentis, not Microsoft Office, Google Docs or
  LibreOffice; how its tools see the document and change it as others edit it
  too, addressing text with a `quote`; and what they can't do yet, so it says
  so rather than sending the person elsewhere. Given the options `listTools`
  is, it names only the tools listed: `{ readOnly: true }`'s says the model
  can't change the document. A host gives it as its system prompt, or MCP's
  `instructions`, and adds what's its own after it.
- `listGuides(docType, options)` lists guides to doing a kind of task well
  here, across the tools, each by its name and a line, for the model, on when
  to read it: `slide-design` before changing how slides look,
  `building-slides` when making slides from an outline, `word-styles` before
  adding headings, lists or text to a Word document, and `comments` when
  reviewing a document or answering its comments. `readGuide(name)` gives
  one whole. A host offers them as it can offer a model something to read
  when it needs it: a tool of its own whose description lists them, as the
  demo's `read_guide`, MCP's resources, or a skill each.

```ts
import { agentBriefing, listGuides, readGuide } from "@docmentis/udoc-tools";

const system = `${agentBriefing("presentation")}\n\nKeep your replies short.`;
const guides = listGuides("presentation"); // [{ name: "slide-design", description: "Before you change how slides look: …" }, …]
const text = readGuide("slide-design"); // "# Slide design\n\n…"
```

Neither needs a session, and both come from `@docmentis/udoc-tools/briefing`
and `@docmentis/udoc-tools/guide` without the tools.

## License

MIT OR Apache-2.0
