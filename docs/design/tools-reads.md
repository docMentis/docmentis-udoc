# Tools Reads

How the read tools give text, tables and shapes: alike in every doc type, as
the engine shares them. A Word document, a presentation and a workbook hold
the same text model (stories), the same tables and the same shape trees (the
engine repo's Core Model design), so a read gives each the same way wherever
it is, and adds beside it what only its doc type has. The selection
`get_editor_state` reports has the same three levels
([Tools Selection](tools-selection.md)).

Status: built in `read_slides`, `read_text`, the edit tools' answers and a
workbook's drawings in `get_structure`, with the layout's facts wherever the
read lays its text out: a slide's shapes, their text and their tables' cells;
a Word document's body, its tables' cells, and its drawings, their shapes and
their text. A Word header's, footer's and note's text, a drawing in a cell or
a text box, and a slide's speaker notes aren't laid out yet: the engine
doesn't expose their layout.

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
take, and its paragraphs and tables in reading order. A Word document's body, a
header, a footer, a note, a cell and a text box are each one; so are a slide
shape's text, a slide table's cell and the speaker notes.

A paragraph is `{ kind: "paragraph", start, end, text, source }`, its text
read alike everywhere: a line break `\n`, a page break `\f`, a field its
result, tracked changes as `<ins>` and `<del>`, a note's mark `[^id]`. Its
doc type adds what it has: a Word paragraph's `style`, `drawings` and
`notes`, the notes each a text. Beside these, alike in every doc type:

- `level`, its list level, 1-based as the text tools' `level` takes it, and
  absent for 1: the level in effect where the text is laid out, its style's
  where it sets none, else the paragraph's own.
- `label`, the bullet or number it shows, as laid out: the text of the
  leading zero-span glyph runs its first line opens with, which is how the
  engine composes a list label. A symbol font's bullet reads as the Unicode
  character it shows.
- `lines`, how many lines it takes as laid out, absent for one: the lines a
  selection over it and its mark highlights, on all its pages.

`label` and `lines` are absent where the text isn't laid out. In Word each
block of laid-out text adds `page`, the page it starts on in the view the
document shows in, and `endPage` where it runs on; a cell's on the page of the
table's piece it's in. A Word paragraph's number is the model's, not the
layout's, which under a tracked change shows the old number beside the new.

A box's text, a slide shape's or a Word text box's, adds `fit`: `height`, how
far its lines stack down; `room`, the height its box holds it in, inside the
insets; and autofit's `fontScale` and `lineSpacingReduction`, absent at full
size. They're facts, never a verdict: text whose `height` is past its `room`
overflows, and the agent can tell. A cell's text has no `fit`.

One code path reads them all. `src/read.ts` reads a text, a paragraph, a
table's cells and a shape, and `src/laid-out.ts` what the layout shows of a
text, from the frames it's laid out in, which the engine gives alike for a
slide's shape and cell, a Word body, a piece of its table and a text box. A
doc type gives its own fields and the way to its frames, nothing else.

An equation in a text is its LaTeX between `\(` and `\)`, and takes one offset
of it, as the engine counts it (`src/equation.ts`):

- **It's written as it's read.** The engine's own reader and writer are used on
  both sides, so a paragraph an agent reads and writes back keeps each equation
  it repeats, its size and colors with it. One that's new or changed is set as
  the text there, or as the equation whose place it takes.
- **LaTeX that isn't an equation is refused** as `bad_equation`, with what is
  wrong and where, before anything changes.
- **A quote takes an equation whole.** One that covers a part of it is
  `no_match`, with the whole equation to quote. `find_text` finds a part, and
  gives the whole as its `text`. `find_and_replace_text` counts it in `skipped`.
- **A `\(` that's only text** reads, and is written, with a second backslash.
  One that nothing closes is text as it stands.

The marks are `\(` and `\)` rather than `$`, which a price has too.

Text that isn't a story stays a string with its `source`: a workbook cell's
value, a PDF page's text, a comment, a match's excerpt.

## Tables

A table gives `cells`, row by row, each a text whose `at` ends with the cell's
step, `{ table, row, column }`: the address the text and table tools take,
and laid out as any text is. In Word a table is a block,
`{ kind: "table", start, end, table, cells }`, with its pages; on a slide it's
a shape of kind `table`, its `id` the step's `table`.

## Shapes

A shape says what it is first, `{ id, name, kind, hidden?, alt? }`, then where
it stands, in its doc type's terms, then what it holds:

| Doc type     | Where it stands                                                                          | What it holds                |
| ------------ | ---------------------------------------------------------------------------------------- | ---------------------------- |
| Presentation | `placeholder`; `x`, `y`, `width`, `height`, `rotation` on the slide                      | `text`, `cells`, `shapes`    |
| Word         | `page`; `x`, `y`, `width`, `height`, `rotation` on it; `placement`, `wrap`, `behindText` | `text`, `shapes`             |
| Workbook     | `cells`, or `cell`, or `x` and `y`; with `width` and `height`                            | nothing: get_structure lists |

The box is the layout's, the shape's bounds and its rotation on its slide or
page, for a shape at any depth: a group's shapes have theirs too. A Word
drawing that isn't laid out has only its `width` and `height`, the file's. A
workbook's drawings are listed by `get_structure`, which gives no content, so
their text isn't read yet.

A slide's `shapes` begin with those its slide layout and slide master show
beneath its own, bottom up, each with `from: "layout"` or `"master"` and its
box, but no text: a logo or a band the slide's content should keep clear of.
They're the page's underlay, which leaves out placeholders, and a slide or
layout that hides its master's graphics shows none of the master's.

## Edits

An edit answers with what it changed, read as the read tools read it, laid
out once its pages settle, with their `substitutions`, so the agent checks it
without another call:

- A text edit gives `text`: the text at its `at`, its `fit`, and the blocks
  from the one the change starts in to the one it ends in, as they are now.
  find_and_replace gives `texts`, each text it changed with the blocks it
  changed in it.
- A table edit gives `table`: on a slide the table's shape, with its box and
  `cells`; in Word the table's block, with its pages, or a table shape in a
  drawing as its drawing's shapes give it.
- A shape edit gives the shapes, `shapes` on a slide and `drawings`, those
  holding them, in Word.

An answer stops near 20,000 characters, keeping at least one block: a text
gives `next`, the start of the first block left out, where read_slides or
read_text reads on, and find_and_replace gives `more`, how many it left out.

## Cost

Each paragraph's `start`, `end` and `source` cost room: the demo's sample deck
reads in 82,000 characters, against 50,000 before, so `read_slides` reads it
whole in two calls, not one. `toolContent` takes each `source` out of the JSON
a model sees, giving it as a citation instead.

The layout facts add 7.5% to the demo deck, which has no bullets and nothing
beneath its slides, and 18% to a 64-slide deck whose layout puts seven shapes
on every slide: those repeat on each, some 780 characters a slide.
