# Tools Reads

How the read tools give text, tables and shapes: alike in every doc type, as
the engine shares them. A Word document, a presentation and a workbook hold
the same text model (stories), the same tables and the same shape trees (the
engine repo's Core Model design), so a read gives each the same way wherever
it is, and adds beside it what only its doc type has. The selection
`get_editor_state` reports has the same three levels
([Tools Selection](tools-selection.md)).

Status: built in `read_slides`, `read_text`, the table tools' answers and a
workbook's drawings in `get_structure`. `level`, `label`, `lines`, `fit` and
the shapes beneath a slide's are built in `read_slides`; `read_text` gives a
body paragraph's number as `label`, and the rest with Word's pages.

## Why it changes

Each read gave these its own way:

- `read_slides` gave a shape's text as one string, a line per paragraph, with
  one `source`; a table's cells as `{ text, source }`; the speaker notes
  joined into one string.
- `read_text` gave the body's paragraphs as blocks with their ranges, but a
  cell's, a text box's and a note's text as one string.
- The table tools answered with `table: string[][]`.
- A workbook's drawings in `get_structure` stood at `at`, a cell, where every
  other `at` is a path to text, or at `position`, with `size`.

So the agent couldn't take a range from a slide's paragraph or a cell's, and
learned each read's shape on its own.

## Text

A text, a story, is `{ at, blocks }`: the path to it, which the editing tools
take, and its paragraphs and tables in reading order. A Word section's body, a
header, a footer, a note, a cell and a text box are each one; so are a slide
shape's text, a slide table's cell and the speaker notes.

A paragraph is `{ kind: "paragraph", start, end, text, source }`, its text
read alike everywhere: a line break `\n`, a page break `\f`, a field its
result, tracked changes as `<ins>` and `<del>`, a note's mark `[^id]`. Its
doc type adds what it has: a Word paragraph's `style`, `drawings` and
`notes`, the notes each a text. Beside these, where the read has them:

- `level`, its list level, 1-based as the text tools' `level` takes it, and
  absent for 1. It's the paragraph's own: a pptx paragraph's `@lvl`.
- `label`, the bullet or number it shows, as laid out: the text of the
  leading zero-span glyph runs its first line opens with, which is how the
  engine composes a list label. A symbol font's bullet reads as the Unicode
  character it shows.
- `lines`, how many lines it takes as laid out, absent for one: the lines a
  selection over it and its mark highlights.

A box's text adds `fit`: `height`, how far its lines stack down; `room`, the
height its box holds it in, inside the insets; and autofit's `fontScale` and
`lineSpacingReduction`, absent at full size. They're facts, never a verdict:
text whose `height` is past its `room` overflows, and the agent can tell.
A table cell and the speaker notes have no `fit`, `label` or `lines`.

Text that isn't a story stays a string with its `source`: a workbook cell's
value, a PDF page's text, a comment, a match's excerpt.

## Tables

A table gives `cells`, row by row, each a text whose `at` ends with the cell's
step, `{ table, row, column }`: the address the text and table tools take. In
Word a table is a block, `{ kind: "table", start, end, table, cells }`; on a
slide it's a shape of kind `table`, its `id` the step's `table`. The table
tools answer with the table's `cells` after their edit, read alike.

## Shapes

A shape says what it is first, `{ id, name, kind, hidden?, alt? }`, then where
it stands, in its doc type's terms, then what it holds:

| Doc type     | Where it stands                                                     | What it holds                |
| ------------ | ------------------------------------------------------------------- | ---------------------------- |
| Presentation | `placeholder`; `x`, `y`, `width`, `height`, `rotation` on the slide | `text`, `cells`, `shapes`    |
| Word         | the drawing's `width`, `height`, `placement`, `wrap`, `behindText`  | `text`, `shapes`             |
| Workbook     | `cells`, or `cell`, or `x` and `y`; with `width` and `height`       | nothing: get_structure lists |

A workbook's drawings are listed by `get_structure`, which gives no content,
so their text isn't read yet.

A slide's `shapes` begin with those its slide layout and slide master show
beneath its own, bottom up, each with `from: "layout"` or `"master"` and its
box, but no text: a logo or a band the slide's content should keep clear of.
They're the page's underlay, which leaves out placeholders, and a slide or
layout that hides its master's graphics shows none of the master's.

## Cost

Each paragraph's `start`, `end` and `source` cost room: the demo's sample deck
reads in 82,000 characters, against 50,000 before, so `read_slides` reads it
whole in two calls, not one. `toolContent` takes each `source` out of the JSON
a model sees, giving it as a citation instead.

The layout facts add 7.5% to the demo deck, which has no bullets and nothing
beneath its slides, and 18% to a 64-slide deck whose layout puts seven shapes
on every slide: those repeat on each, some 780 characters a slide.
