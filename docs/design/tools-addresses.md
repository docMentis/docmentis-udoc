# Tools Addresses

How the udoc-tools editing tools are told where to act, and how the reads give
it: step 2 of the plan in [Tools Selection](tools-selection.md).

Status: implemented.
[Headers, footers, notes and the body across sections](#headers-footers-notes-and-the-body-across-sections):
the reads take every first step, and the editing tools a header's and a
footer's too, the engine editing them by `EditHeaderText` and
`EditFooterText`. A note's text is read alone; `paste_at`, `insert_comment`,
`list_comments` and the binding tools keep to the sections' text.

## What it follows

A selection is for the agent to understand what the person and each
collaborator mean; the agent shows what it means by citing what a read gave,
never by setting the selection (Tools Selection). The editing tools run
commands, which name where they act by ids. So an address follows the commands
and the reads, and a selection's levels give it the same ids, in order.

## Why it changes

An editing tool in a presentation or a Word document takes a flat object of
optional fields (`slide`, `notes`, `shape`, `row`, `column`, or `section`,
`table`, `row`, `column`, `drawing`), one level deep, beside `start`, `end` and
`quote` (`packages/udoc-tools/src/tools/*/address.ts`). Each defect below
follows from that:

| What                                                                   | Today                                                                                                                  |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Text in a table in a cell, a text box in a cell, a table in a text box | No address reaches it: `read_document` reads a cell as its text alone, and `find_and_replace_text` skips a match there |
| A selection deeper than one level                                      | `get_editor_state` reports it, and no address reaches it                                                               |
| `row` without `table`, `drawing` beside `table`                        | Refused only when the tool runs, or ignored                                                                            |
| Text in the speaker notes                                              | Its address needs the notes' shape, whose id only `find_text` and a selection give                                     |

## The address

A tool takes `at`, the path to where it acts, a step a level. Each step is one
level of the command the tool runs:

```
Presentation   [ {slide} or {notes},  then {shape} or {table, row, column} ]
Word           [ {section},  then any of {table, row, column}, {drawing, shape} ]

{slide}, {notes}         a slide, or its speaker notes, by the slide's id   editShape's container
{section}                a section's body, by its id                        editSectionText
{table, row, column}     a cell of the table, by its id, in what the        editTable or editShapeTable,
                         step before reaches; its row and column from 1     then editCellText
{shape}                  a shape's text, by its id, a group's too           editShapeText
{drawing, shape}         a shape's text in a drawing in the text before     editDrawing, then editShapeText
```

1. **Each step is found in the one before**, and the resolver folds the steps
   into the nested command: a table by its id among the blocks of the text
   before it, or among the shapes of a drawing in it, as a slide's table
   pasted into Word is (`editDrawing`, then `editShapeTable`); its cell by row
   and column, a drawing by its id in that text, a shape by its id in its
   tree. No id is looked for across the document.
2. **Each step is whole, and the path's order is its schema's.** A cell's step
   has its table, row and column, all three, so a row can't come without its
   table; a Word drawing's step names the shape whose text it reaches, a
   drawing being a tree of shapes. Each path is a tuple in the tool's schema,
   so a call with a step short of what it takes, or out of order, is refused
   before the tool runs. A step that names what isn't there is refused by the
   resolver, naming the step: "Cell 3, 2 of table 4a… has no table c7…".
3. **What the tool acts on is beside `at`**, as today: the text tools' `start`,
   `end` and `quote` in the text `at` reaches, the table tools' `table` and the
   shape tools' `shapes` in what it reaches: in a Word document a drawing's
   id for the drawing whole, or a shape's in its group. The tools setting how
   a drawing stands in the text take `drawings`.
4. **One vocabulary.** The steps' keys are those the reads and a selection
   use, so a step is written from what was read: a selection's levels give
   their ids and positions as steps, in order.

Replacing `Q3` in cell 2, 1 of a table in cell 3, 2 of a Word table:

```
{ "at": [{ "section": "9f…" }, { "table": "4a…", "row": 3, "column": 2 }, { "table": "c7…", "row": 2, "column": 1 }],
  "quote": "Q3", "paragraphs": [{ "text": "Q4" }] }
```

| Tools                        | Input                                                |
| ---------------------------- | ---------------------------------------------------- |
| text tools, `insert_comment` | `at`, to a text; `start`, `end`, `quote`             |
| table tools                  | `at`, to what holds the table; `table`               |
| shape tools                  | `at`, to what holds them; `shapes`                   |
| `set_drawing_*`, moves       | `at`, to the Word text; `drawings`                   |
| `set_shape_transform`        | `at`, to what holds it; `shape`                      |
| `insert_table_rows`, columns | `row` and `column` for where they go, once `at`      |
| slide tools                  | `slides`, as today                                   |
| the rest of comment tools    | `slide` in a presentation, nothing in Word, as today |

## What the reads give

- `find_text` gives each match's `at`, `start` and `end`; the text matched is
  its quote. `find_and_replace_text` resolves a match by the same steps, so it
  reaches every match `find_text` gives an `at` for.
- `read_text` and `read_slides` give every text as `{ at, blocks }`, each
  block with its `start` and `end` in it: a Word section's body, a header, a
  note, a cell, a text box, a group's shapes' too; a slide shape's, a slide
  table cell's and the speaker notes' ([Tools Reads](tools-reads.md)). The
  steps to anything they give are the levels they nest it in, a cell's row
  and column its place in the table.
- `list_comments` gives each thread's `at`, `start`, `end` and `quote`; in a
  Word document in the order of the text, a cell's text where its table is.
- `get_editor_state` is unchanged; its description says how a selection's
  levels give the steps. The text tools still return the `start` and `end` of
  what they wrote, in the text `at` reaches, and `delete_text` its `start`.

## What it costs

A tool resolving an address reads only the levels it names, as before. The
steps carry no descriptions; each tool's `at` has one, and the briefing's
paragraph on addresses explains the steps once. Measured as the Claude API
takes them, name, description and input schema, a Word document's tool
definitions grew from 57,500 characters to 68,400, and a presentation's from
60,000 to 66,700: some 2,700 and 1,700 tokens, cached after the first call.
Most of it is the table and shape tools', whose `at` replaces a one-field
address, and a Word path's schema, some 850 characters in each of 22 tools.

The selection's own nested form would cost about twice that, a level of
nesting per step in every call, for a round trip from the selection that is
the rarer way to an address.

## What changes

- Every editing tool's input in a presentation and a Word document, and the
  output of `find_text`, `read_document`, `read_slides` and `list_comments`.
  udoc-tools wasn't published yet, so nothing kept the flat form.
- The flat addresses and `slideAddressOf` and `sectionAddressOf` go. The steps,
  their resolvers and the tellers of steps from an engine selection, for a
  search match's, are in `packages/udoc-tools/src/steps.ts`; each doc type's
  `address.ts` folds its path through them.
- The error codes stay (`no_slide`, `no_shape`, `no_section`, `no_table`,
  `no_cell`, `no_drawing`, `no_text`), with a message naming the step.
- Workbooks and PDFs are unchanged: cells go by sheet and A1, pages by number.
- Both doc types changed at once, every tool and read, so no doc type has two
  forms.

## Headers, footers, notes and the body across sections

[Tools Inspection](tools-inspection.md)'s `read_text` reads any text of a Word
document by the address the editing tools take. Two things the address
doesn't reach yet: a header's, a footer's or a note's text, and a range of
the body that runs on across sections. Each takes a form the engine and a
selection already have.

### First steps

```
Word   [ {section} or {header} or {footer} or {footnote} or {endnote},
         then any of {table, row, column}, {drawing, shape} ]

{header}, {footer}       a header's or a footer's text, by its own id     its story
{footnote}, {endnote}    a note's text, by its id                         its story
```

1. **A header or a footer goes by its own id**, not by its section and the
   pages it's on. Sections that link to the one before show the same header,
   so a change to it changes every page it's on; `get_structure` gives each
   section's headers and footers by id, so the agent sees which share one.
   What a header shows on a given page, its page number's result, is the
   layout's, and `read_pages` gives it.
2. **A note goes by its id**, as its reference in the body gives it.
   `read_text` shows a note where it's referenced, `[^3]`, and its text after
   the block, with its `at`.
3. **The rules above hold.** Each is a first step, found in the document as
   `{section}` is, and the steps after it are a section's: a table's cell, a
   drawing's shape. `get_editor_state` tells a header's or a footer's text by
   its id, beside which pages it's on, and what's selected in it, so its
   levels give the step, as a section's do.
4. **A read alone may leave `at` out**, for the body from its start. Every
   tool that changes text still takes one.
5. The errors are `no_header`, `no_footer` and `no_note`, naming the step.

The reads take these steps first, and the editing tools `{header}` and
`{footer}` too: the text, table and shape tools, and `list_revisions` and the
settling tools, which list a header's and a footer's revisions after the
body's. A note's text isn't edited yet, and `paste_at` refuses a header or a
footer, the engine pasting only where the selection's caret is laid out.
`create_header` and `create_footer` give a section one of its own in a slot,
by the engine's `CreateHeader` and `CreateFooter`, and answer with the id
these steps take.

### The body across sections

6. **A range of the body may end in a later section.** `end` names the
   section it's in, `{ section, offset }`, as `get_editor_state` already tells
   a selection across sections (`documentText`), and as the engine's
   `insertCommentBetween` takes one. It's the one place a range leaves the
   text `at` reaches: only where `at` is a section's body at its top level,
   `[{ section }]`, and only to a section after it.
7. **The tools that read or show a range take it**: `read_text`,
   `render_text` and `read_text_properties`; and `insert_comment`, a comment's
   range being `insertCommentBetween`'s. The tools that change text keep to
   one text, as the engine edits one story at a time: their `end` takes no
   `section`, and their schema refuses one.
8. **Every range a tool gives is one every tool takes, as given.** A block
   of `read_text`, a match of `find_text`, a heading's part in
   `get_structure` and a comment's anchor in `list_comments` are each `at`,
   `start` and `end`, `end` naming its section where the range runs on, and
   pass to any tool that takes a range as they are. `next`, where a read
   stopped short, is `at` and `start`.

Heading 3.2's part, running into the landscape section a wide table starts:

```
{ "at": [{ "section": "9f…" }], "start": { "offset": 1204 }, "end": { "section": "b2…", "offset": 310 } }
```

### What it changes

- `read_document` goes, and its `from` and `next`, `{ section, start }`, with
  it: `read_text` takes `at` and `start`.
- `find_text` gives `at` for a match in a header, a footer or a note, where it
  gives none today.
- `list_comments` gives an anchor across sections with `end` naming its
  section.
- `get_editor_state` tells a header's or a footer's text by its id, and what's
  selected in it, instead of by which pages it's on alone.
- A Word path's schema grows by four variants of its first step, in each tool
  that takes one: the reads all four, the editing tools `{header}` and
  `{footer}`.

Built so far, for the reads: the first steps in `read_text`; `find_text`'s
`at` for a header's or a footer's match, the engine's search walking no
note's text, so none for a note; `get_editor_state`'s header and footer by id,
with the pages they're on; and `end` naming its section in `read_text` and in a
heading's part. `list_comments` and `insert_comment` keep to one section's text.

## Open questions

- **Malformed calls.** A path the schema refuses gets zod's message, which
  names the step's place, `at[1]`, but not what it wanted there; whether that
  leads the model astray shows in use: the demo's AI panel shows each tool
  error.
- **Cells' staleness**, open in Tools Selection, stays: a cell's text has its
  quote, but `set_table_cells` and the row and column tools go by number.
- **Headers and footers** get first steps of their own once the session reads
  their stories: proposed above, with notes'.
