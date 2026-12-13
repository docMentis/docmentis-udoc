# Tools Selection

How udoc-tools tells an agent what is selected, and how what it tells gives the
address an editing tool takes. `get_editor_state` reports it: in shared mode
the selection of the editor the agent shares with the person, and in both modes
each collaborator's. The engine's own selection model is in the engine repo's
Core Editor design, under Selection.

A selection is for the agent to understand what the person and each
collaborator mean by "this". It's never how the agent shows the person what it
means: for that it cites the text a read gave, which the host shows in the
person's editor. No tool sets the selection, and the editing tools run commands,
which move no one's selection. `copy_of` and `paste_at` don't move it either:
they give the engine what to copy and where to paste as selections of their own
(`copyOf`, `pasteAt`), which the editor never holds, and a paste answers with
where it went, told as this model tells a selection.

Status: built. Step 1, `get_editor_state` reporting this model, and step 2,
the editing tools taking the path its levels give ([Tools Addresses](tools-addresses.md)).

## Why it changes

The engine's selection is typed and nested. Each doc type's selection is a
tagged union; below a slide, a section or a page it reuses the drawing
sub-domains' selections (shape, table, text), each naming its own root by id,
and the nesting is the path to what is selected. What `get_editor_state`
reported before this had no such type:

- In a Word document it was one object of optional fields (`section`, `table`,
  `row`, `column`, `drawing`, `start`, `end`, `header`, `footer`). The agent
  told what kind of selection it was from which fields were there.
- In a presentation and a workbook it was an untagged union whose variants
  were not the engine's: `cellsIn` stood for both a block of cells and text in
  one cell, told apart by optional fields.
- In a PDF and an image it was nothing: the page in view, and "ask what they
  mean".

Each defect below follows from that:

| Selection                                                                        | Reported before                                                                            |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| A block of table cells                                                           | The table and the text, without the block's corners                                        |
| Text in a table inside a cell, a picture in a cell, a table in a text box (Word) | The outer table or drawing, with no text, so it reads as cells or a drawing selected whole |
| Shapes or text on a slide                                                        | The slide's number, though every slide tool takes its id                                   |
| Text in a header or footer                                                       | `header: true`, without the header, the range or the text                                  |
| Anything in a PDF or an image                                                    | Nothing                                                                                    |

The addresses the editing tools take still have the same flat shape
(`packages/udoc-tools/src/tools/*/address.ts`): a `row` without a `table` is
refused only when the tool runs, and a `drawing` beside a `table` is ignored.

## The model

Each doc type's selection mirrors the engine's, variant for variant and level
for level. Presentation, Word and image documents share the text, table and
shape levels, as the engine shares those sub-domains.

```
TextSelection  = | { range:   { start, end, text } }                    // a caret: start = end, text ""
                 | { table:   { table, selection: TableSelection } }    // Word
                 | { drawing: { drawing, selection: ShapeSelection } }  // Word
TableSelection = | { cells:    { from: {row, column}, to: {row, column}, text } }
                 | { cellText: { row, column, selection: TextSelection } }
ShapeSelection = | { shapes:     [{ id, name }], text? }
                 | { shapeText:  { shape: {id, name}, selection: TextSelection } }
                 | { shapeTable: { shape: {id, name}, selection: TableSelection } }

Presentation   = | { slides: [{ id, number }] }
                 | { slideSections: [{ name, slides: [{ id, number }] }] }
                 | { shapes: { slide: { id, number }, notes?, selection: ShapeSelection } }
Word           = | { sectionText: { section, selection: TextSelection } }
                 | { headerText:  { section, header, pages: kind, selection: TextSelection } }
                 | { footerText:  { section, footer, pages: kind, selection: TextSelection } }
                 | { documentText: { start: {section, offset}, end: {section, offset}, text } }
Spreadsheet    = | { cells: { sheet, ranges: ["B2:D9"], active: "B3", typing? } }
                 | { drawings: { sheet, count } }
PDF            = | { pages: [number] }
                 | { documentText: { from: page, to: page } }
                 | { objectText: { page } }
                 | { annotations: { page, annotations: [{ kind, contents? }] } }
                 | { annotationShape: { page, annotation: { kind }, selection: ShapeSelection } }
                 | { objects: { page, count } }
Image          = | { pages: [number] }
                 | { shapes: { page, count } }
```

A caret in cell 2, 1 of a table nested in cell 3, 2 of a Word table:

```
{ "sectionText": { "section": "9f…", "selection":
  { "table": { "table": "4a…", "selection":
    { "cellText": { "row": 3, "column": 2, "selection":
      { "table": { "table": "c7…", "selection":
        { "cellText": { "row": 2, "column": 1, "selection":
          { "range": { "start": { "offset": 5 }, "end": { "offset": 5 }, "text": "" } } } } } } } } } } } }
```

A header or footer is told by its id, as `get_structure` gives it and
`read_text` takes it, with which pages it's on (`default`, `first`, `even`)
and what's selected in it.

Three variants say less than the engine holds, each for want of a read:

- A PDF's text is told by its pages, without the text: the engine reads only
  the session's own selection's text, and only on pages laid out.
- An image's shapes are counted: the session reads no image page's markup, so
  there are no names to tell, and no tool takes them.
- A slide section is told by name with its slides, by id and number: no tool
  takes a section, and the slide tools take its slides.

## Rules

1. **The engine's structure.** One tagged variant for each engine variant,
   nested as the engine nests, with named fields where the engine has a pair.
   What is selected inside a level is always its `selection`, so the agent reads
   a path the same way at every level. A flat object of optional fields is never
   used: it lets the agent read an impossible combination.
2. **Ids for what holds things, positions inside them.** Slides, shapes,
   sections, tables and drawings go by id, which a collaborator's edit doesn't
   change; inside them, cells go by row and column and text by offset, as the
   reads give them and as an agent thinks of them. That is how a text's address
   works already: a story by id, offsets in it. A workbook keeps its own
   vocabulary, a sheet by name and cells by A1 reference, as Excel's does.
3. **A human fact beside each id**: a slide's number, a shape's name, a slide
   section's name. The innermost level carries the text it selects, at most 300
   characters, cut short with …. An id goes in only where a tool takes it; what
   no tool takes, such as a workbook's drawings or a PDF's objects, is counted.
4. **The engine's internals are dropped.** A story's id, the offset of the table
   or drawing a story holds, a caret's side, and which end is the anchor: ends
   come in order, `start` before `end`, and a block's corners top-left then
   bottom-right.
5. **The path gives the address** (below).

## The path gives the address

Everything above the innermost level says where the selection is; the innermost
level says what is selected there, and so which tools apply:

| Innermost level           | Tools                                                                            |
| ------------------------- | -------------------------------------------------------------------------------- |
| `range`                   | the text tools: `insert_text`, `replace_text`, `patch_character_properties`, …   |
| `cells`, `cellText`       | the table tools: `set_table_cells`, `patch_table_cell_*`, `delete_table_rows`, … |
| `shapes`                  | the shape tools: `delete_shapes`, `set_shape_fill`, `set_shape_transform`, …     |
| `slides`, `slideSections` | the slide tools: `delete_slides`, `reorder_slides`, …                            |

Each level's ids and positions, in order, are the steps of the address the
editing tools take, so a text found at any depth, such as a table inside a cell,
can be both reported and edited. The address is step 2's design:
[Tools Addresses](tools-addresses.md).

## What it costs

`get_editor_state` stays quick. It reads only what the selection names: the
slide's shape tree, the section's story, the table, the sheet, a PDF page's
annotation. Page numbers come from page ids, with no layout. It waits for
everything its answer depends on, and nothing else. A PDF's text would take its
pages laid out first, and the engine to read it, laying out only the pages the
300 characters cover.

## Plan

1. **`get_editor_state` reports this model** (built). Its output changed, and no
   tool's input did. It fixes every defect in the table above, short of a PDF's
   text and a header's or footer's.
2. **The reads and the editing tools move to paths**: `read_slides`,
   `read_document`, now `read_text`, and `find_text` give each text's path,
   and the editing tools take one. This changes every editing tool's input in a presentation and a Word
   document, so it gets a design of its own:
   [Tools Addresses](tools-addresses.md).

No formal eval comes first: the defects are about correctness, and the choices
of form left (named fields over pairs, a tag over optional fields, facts beside
ids) are well understood.

## Open questions

- **Cells have no staleness check.** Text has `quote`, found again where a
  collaborator's edit moved it; a cell's row number moves with an inserted row
  and nothing notices. A cell could take a quote of its own.
- **A PDF's text needs an engine read.** `selectedText()` reads only the
  session's own selection, and skips pages not laid out. A read of any
  selection's text, a collaborator's too, up to a limit, laying out the pages it
  reads, is an engine change.
- **A long PDF selection** gives its first 300 characters; `read_pages` reads
  the pages it's on whole, not the selection itself.
- **A workbook's text being typed** isn't in the cell until it is entered, and
  the engine has it only for the session's own selection, so `typing` says only
  that it is there.
