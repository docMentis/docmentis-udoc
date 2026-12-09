# Tools Addresses

How the udoc-tools editing tools are told where to act, and how the reads give
it: step 2 of the plan in [Tools Selection](tools-selection.md).

Status: proposed.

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
Word           [ {section},  then any of {table, row, column}, {drawing}, {shape} ]

{slide}, {notes}         a slide, or its speaker notes, by the slide's id   editShape's container
{section}                a section's body, by its id                        editSectionText
{table, row, column}     a cell of the table, by its id, in what the        editTable or editShapeTable,
                         step before reaches; its row and column from 1     then editCellText
{drawing}                a drawing in the text the step before reaches      editDrawing
{shape}                  a shape's text, by its id, a group's too           editShapeText
```

1. **Each step is found in the one before**, and the resolver folds the steps
   into the nested command: a table by its id among the blocks of the text
   before it, its cell by row and column, a drawing by its id in that text, a
   shape by its id in its tree. No id is looked for across the document.
2. **Each step is whole.** A cell's step has its table, row and column, all
   three, so a row can't come without its table. Which step may follow which
   is checked as the resolver goes, and a refusal names the step: "Cell 3, 2 of
   table 4a… has no table c7…".
3. **What the tool acts on is beside `at`**, as today: the text tools' `start`,
   `end` and `quote` in the text `at` reaches, the table tools' `table` and the
   shape tools' `shapes` (`drawings` in a Word document) in what it reaches.
4. **One vocabulary.** The steps' keys are those the reads and a selection
   use, so a step is written from what was read: a selection's levels give
   their ids and positions as steps, in order.

Replacing `Q3` in cell 2, 1 of a table in cell 3, 2 of a Word table:

```
{ "at": [{ "section": "9f…" }, { "table": "4a…", "row": 3, "column": 2 }, { "table": "c7…", "row": 2, "column": 1 }],
  "quote": "Q3", "paragraphs": [{ "text": "Q4" }] }
```

| Tools                     | Input                                                     |
| ------------------------- | --------------------------------------------------------- |
| text tools, `add_comment` | `at`, to a text; `start`, `end`, `quote`                  |
| table tools               | `at`, to what holds the table; `table`                    |
| shape tools               | `at`, to what holds them; `shapes`, or `drawings` in Word |
| `set_shape_box`           | `at`, to the slide; `shape`                               |
| slide tools               | `slides`, as today                                        |
| the rest of comment tools | `slide` in a presentation, nothing in Word, as today      |

## What the reads give

- `find_text` gives each match's `at`, `start` and `end`; the text matched is
  its quote. `find_and_replace_text` resolves a match by the same steps, so it
  reaches every match `find_text` gives an `at` for.
- `read_document` reads a cell as its text, with the tables and drawings it
  holds read as the body's are, and a drawing with its shapes' ids. The steps
  to anything it gives are the levels it nests it in, a cell's row and column
  its place in the table.
- `read_slides` gives the speaker notes' shape id with their text.
- `list_comments` gives each thread's `at`, `start`, `end` and `quote`.
- `get_editor_state` is unchanged; its description says how a selection's
  levels give the steps. The text tools still return the `start` and `end` of
  what they wrote, in the text `at` reaches.

## What it costs

A tool resolving an address reads only the levels it names, as today. Measured
on a prototype whose steps carry no descriptions, `at` takes about as much of a
text tool's definition as the flat fields do, and some 600 characters more of a
table or a shape tool's: some 8,000 characters more of a Word document's tool
definitions, 57,000 today, and 10,000 more of a presentation's, 60,000; 2,000
to 2,500 tokens, cached after the first call. The briefing's paragraph on
addresses explains the steps once.

The selection's own nested form would cost about twice that, a level of
nesting per step in every call, for a round trip from the selection that is
the rarer way to an address.

## What changes

- Every editing tool's input in a presentation and a Word document, and the
  output of `find_text`, `read_document`, `read_slides` and `list_comments`.
  udoc-tools isn't published, so nothing keeps the flat form.
- The flat addresses and `slideAddressOf` and `sectionAddressOf` go. Each doc
  type gets a resolver of steps, and a teller of steps from an engine
  selection, for a search match's, beside the tellers in
  `packages/udoc-tools/src/selection.ts`.
- The error codes stay (`no_slide`, `no_shape`, `no_section`, `no_table`,
  `no_cell`, `no_drawing`, `no_text`), with a message naming the step.
- Workbooks and PDFs are unchanged: cells go by sheet and A1, pages by number.
- It lands one doc type at a time, presentation first, each with all its tools
  and reads, so no doc type has two forms at once.

## Open questions

- **Malformed calls.** Whether the order of steps, checked only as the tool
  runs, leads the model astray shows in use: the demo's AI panel shows each
  tool error.
- **Cells' staleness**, open in Tools Selection, stays: a cell's text has its
  quote, but `set_table_cells` and the row and column tools go by number.
- **Headers and footers** get first steps of their own once the session reads
  their stories.
