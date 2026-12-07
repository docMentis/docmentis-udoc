# @docmentis/udoc-tools

**Tools for AI agents and scripts to read and edit udoc documents.**

Each tool is a name, a description written for a model, and a JSON Schema of
its input: an entry in MCP's tool list, and in the Claude API's `tools` with
`inputSchema` named `input_schema`. A host lists the tools for the open
document, and runs a call in the worker that holds the document's session. A
tool edits through the session as any edit does, so its edits undo, save and
reach collaborators like any other.

Not published yet. Its tools so far:

- `get_editor_state` says what's open, its format and its file's name, and who
  else is editing it, each where they are: in a presentation the slide they're
  on and what they've selected, told by slide number, shape name and text, what the
  person means by "this"; in a workbook the sheet and the cells, by A1
  address; in a PDF, a Word document or an image, the page.
- `get_structure`, in a presentation, lists its slides in order, by number and
  id, with its sections, custom shows, slide size and whether it's a template.
  It reads the presentation's root alone, no slide, so it's quick at any size.
- `list_slides`, in a presentation, lists every slide with its number, id,
  title and slide layout, and whether it's hidden: its table of contents.
- `read_slides` reads a range of slides, all by default: each slide's shapes
  back to front, by name and kind, with the placeholder each fills, its
  position, size and rotation on the slide as laid out, its text, a table's
  cells, a picture's alternative text and a group's shapes, and the slide's
  speaker notes. It stops short of a size limit and says where to go on. It
  doesn't say how shapes look.
- `render_slides` draws a range of slides as pictures, PNGs 1,024 pixels on
  their long side, ten at most a call, for the model to see how they look:
  their colors and pictures, how shapes sit together, whether text fits.
- `read_document`, in a Word document, reads a range of its body's blocks,
  all by default, numbered through it in reading order: each paragraph's
  text, with its tracked changes made, and the paragraph style it's in, each
  table's cells, and the pictures and text boxes in the text, with their ids,
  sizes and alternative text. It stops short of a size limit and says where
  to go on. It doesn't read headers, footers, footnotes or comments.
- `find_text` finds text in the document: each match with its page, or in a
  workbook its sheet and its cell, and the words around it.
- `list_comments`, in a presentation, lists the comment threads on its slides,
  oldest first, each with who wrote it, when, what it says, what it's on: the
  slide, a shape, or text in a shape, quoted; and its replies. Resolved
  threads are left out unless asked for.
- `find_and_replace_text` types new text over every match in a presentation or
  a Word document, as the editor's Replace All does, as one step to undo,
  leaving the selection as it was.
- `set_shape_text`, in a presentation, sets a shape's text, a paragraph per
  line, each paragraph in the format of the one in its place: its bullet,
  level and alignment, and its first character's font, size and color. A
  shape without text, such as a drawn rectangle, gets it.
- `set_text_format` sets how text looks: bold, italic, underline,
  strikethrough, size, typeface and color, a theme's or `#RRGGBB`, and its
  paragraphs' alignment, bullets or numbers, and list level, as the editor's
  Text tab sets each. It formats all of a shape's text, each place a given
  text occurs in it, or a table's cells, by row and column.
- `set_table_cells` sets a table's cells' text, each in the format it had.
  `add_table_rows` and `add_table_columns` add empty ones where they're asked
  for, formatted as those beside them, as the editor's Insert buttons do, and
  `delete_table_rows` and `delete_table_columns` delete them.
- `set_shape_box` moves, sizes and turns a shape to a box as `read_slides`
  gives one, in points on the slide, a shape in a group too, keeping what it
  isn't given. `delete_shapes` deletes shapes, and `set_shapes_hidden` hides
  them or shows them again.
- `add_slide` adds a slide on the slide layout named, with the layout's
  placeholders, empty, for `set_shape_text` to fill, as the editor's New Slide
  does. `duplicate_slides`, `move_slides`, `delete_slides` and
  `set_slides_hidden` copy, move, delete, and hide slides or show them again,
  by their ids, and `set_slides_layout` puts slides on another layout, their
  placeholders following it, as the editor's Layout menu does. Each edit,
  like every tool's, is one step to undo.
- `add_comment` leaves a comment on a slide, on a shape, or on text in a shape
  it quotes, signed with the agent's name, for the people working on the
  presentation to see and answer. `add_comment_reply` answers a thread,
  `set_comment_resolved` resolves one or opens it again, and
  `delete_comments` deletes comments, a thread's replies with it.
- `undo` and `redo`, in a presentation or a Word document, undo the editor's
  last edit and redo it, a step at a time, as its Undo and Redo do: only the
  edits made in the editor the tools work in, never another collaborator's.

Others edit the document as the model works, and its parts load as a tool
first needs them, so a tool's description says what it costs and what can
change after it: a slide's number changes as slides move, its id never.

## In a host

```ts
import { callTool, listTools } from "@docmentis/udoc-tools";

// Anywhere: the tools to tell a model about.
const tools = listTools("presentation");

// In the worker that holds the session: run a call. It returns what the tool
// returns, typed by its name.
const { matches, more } = await callTool(session, "find_text", { query: "Q3 Results" });

// What the host knows that the session doesn't goes with the call: the name
// of the document's file, for a tool to tell the model, and the name of the
// agent, which its comments are signed with.
const context = { fileName: "Q3 review.pptx", agentName: "Claude" };
const state = await callTool(session, "get_editor_state", {}, context);
```

Each tool declares its input and its output, and the list gives both as JSON
Schema. A call that fails rejects: with a `ToolError` for the tool's own
failure, its code one the tool declares in its `errors`, and with a `UDocError`
otherwise, saying why: no document open, no such tool, input its schema
rejects, or the engine failing. A host hands the model the output as JSON, or
the error's message, marked as an error.

An output can hold pictures, as `render_slides`'s does: `{ type: "image",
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

A viewer lists the tools with `{ readOnly: true }`, so it offers only those that
read. That decides what is offered, and refuses nothing.

## License

MIT OR Apache-2.0
