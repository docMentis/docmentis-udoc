# Tools Properties

How the agent reads the properties the editing tools set: a text's
characters and paragraphs, and shapes; then a Word document's styles and a
workbook's cells. It's P2 in [Tools Inspection](tools-inspection.md#priorities).

Status: built: `read_text_properties`, `read_shape_properties`, `list_styles`
and `read_sheet_cell_properties`.

## Why

Five editing tools write properties no tool reads:
`patch_character_properties`, `patch_paragraph_properties`,
`set_shape_fill`, `set_shape_line` and
`patch_shape_text_body_properties`, and their `clear_` and `patch_cell_`
kin. The agent edits them blind, or renders a slide and guesses a size from
its pixels. "Make the titles consistent", "match the template" and "why does
this one look different" each need what a text or a shape has, and why.

## A read gives what a patch takes

- The reads are `read_*_properties`, the noun the patch tools and the
  engine's model use (`TextCharacterProperties`, `ShapeProperties`).
- A read gives the patch tools' fields, by their names and in their
  vocabulary, so a value read passes to a patch as it is: `size` in points,
  `color` a theme's color by name or `#RRGGBB`, as `color` takes it.
- Each value is the one in effect, as the layout composes the text or the
  shape: the engine's resolved properties, never the model's
  absent-means-inherited. A theme's color shaded or tinted, which no patch
  takes, reads as the `#RRGGBB` it shows; a theme's font as the typeface the
  theme names.
- `set` names the fields set on the text or the shape itself, which a
  `clear_` tool takes back; it inherits the rest. Where it inherits each from,
  a style, its placeholder, the slide layout or the master, isn't given: the
  engine resolves the cascade without keeping which layer set a value, and the
  tools edit only what's set on the text or the shape. A Word paragraph's
  `style` is beside its properties, and `list_styles` gives what each style
  sets.
- A text or a shape the layout doesn't lay out, a slide's speaker notes or a
  Word text deeper than a cell or a text box in the body, reads with `set`
  alone.

## read_text_properties

One tool in a presentation and a Word document, defined once as the text
tools are. It takes their `at` and range, `start`, `end` or `quote`, so it
reads any text they edit, as they name it: a slide's shape, cell or speaker
notes; a Word document's body, a cell or a text box in it. Given no range, it
reads all of the text.

It answers `{ text: { at, blocks }, next }`. A paragraph is
`{ kind: "paragraph", start, end, ...its properties, set, runs }`, and each
run, a stretch of like properties in effect and like properties set, is
`{ start, end, text, ...its properties, set }`; a run the layout breaks
across lines is one. A Word table is
`{ kind: "table", start, end, table, cells }`, each cell a text alike. Every
range passes to a patch as it is.
Past 60,000 characters of JSON it stops short, `next` where to go on.

- A paragraph's fields: `align`, `list`, `level`, `indentLeft`,
  `indentRight`, `indentFirstLine`, `spaceBefore`, `spaceAfter` and
  `lineSpacing`; in Word, `keepWithNext`, `keepLinesTogether`,
  `pageBreakBefore` and its `style`. `lineSpacing` in points, which no patch
  sets, is `{ exactly }` or `{ atLeast }`; `align` may be `distributed`.
- A run's: `bold`, `italic`, `underline`, `strikethrough`, `size`, `font`,
  `color`, `highlight`, `caps`, `smallCaps`, `baseline`, `letterSpacing` and
  `link`. `size` is before autofit shrinks it, which the text's `fit` in
  `read_slides` gives.

A slide's heading, set bold in Roboto, then given a size and a theme's
color by `patch_character_properties`:

```json
{
    "start": { "offset": 0 },
    "end": { "offset": 16 },
    "text": "MISSION OVERVIEW",
    "bold": true,
    "size": 20,
    "font": "Roboto",
    "color": "accent2",
    "set": ["bold", "size", "font", "color"]
}
```

The other fields, each in effect, are left out here.

## read_shape_properties

One tool for a slide's shapes and a Word text's drawings, by the ids the
shape tools take, as they take them, `shapes`: a Word drawing's id for the
drawing whole, with how it stands in the text, or a shape's in its group. Each gives `fill`, `line`, `textBody`, and
`geometry` and `adjust`, its outline's shape, as `set_shape_fill`,
`set_shape_line`, `patch_shape_text_body_properties` and
`set_shape_geometry` take them; each in effect, its placeholder's and its
theme style's folded in, with `set`. A picture's fill is `picture`. Its box
stays `read_slides`' and `read_text`'s.

`geometry` is a preset's name, such as `roundRect`, or `custom` for one drawn
point by point, which no tool sets. `adjust` is its adjust values by name,
each the number DrawingML writes as `val 16667`: the shape's own over its
preset's defaults, which the engine's `presetGeometryDefinition` gives, its
own definition of each preset. `set_shape_geometry` takes a preset's name and
the adjust values to set, the rest at the preset's defaults, as Change Shape
leaves them, so a value read passes to it as it is.

## list_styles

In Word: each paragraph and character style by name, the style it's based
on, the default, those Word's gallery offers, the style typed after it, and
`used`, how many of the body's paragraphs, its tables' too, or runs are in
it. Its `paragraph` and `character` are what it sets of its own, unfolded, in
the patch tools' vocabulary: a theme's font as its typeface, a list as
`bullets` or `numbers` by the level it draws. The document's `defaults` are
beside them. Table styles and the space a style sets as a share of a line,
which no tool takes, aren't given.

## read_sheet_cell_properties

In a workbook, a range of a sheet's cells as its grid draws them, the
range and its paging as `read_sheet_cells` has them, 5,000 cells a call. The
fields are the engine's cell format's, by its names, and are what
`patch_sheet_cell_properties` takes, so a format read passes back as it is, but a
`gradient` fill.

- `formats`: each format the cells draw with, once, with the cells that
  draw with it as A1 ranges, a run of a row's cells alike and the rows
  below it alike over the same columns one block. A format is its
  `numberFormat`, the code as written; its `font`; its `fill`, `none`, a
  solid fill's `#RRGGBB`, a pattern or `gradient`; the `borders` drawn; and
  its `alignment`. Each is in effect: the cell's own, its row's or its
  column's, with a table's style laid under it and its true conditional
  formats over it, as the grid lays them. Which of it a table's style or a
  conditional format gives isn't said: the engine lays the layers without
  keeping which one set a value.
- `columns` and `rows`: each column's width and each row's height in
  points, in runs alike, `0` for a hidden one.
- `text`: where a cell's text shows otherwise than `read_sheet_cells` gives it,
  by its address: `shown`, another form its column's width makes, `####` or
  `1.2E+07`; `spills`, the cells it runs across; `cut`, its text running past
  its side where it can't run on; and `lines`, where it wraps onto more than
  one, which the row's height shows how many of show. A line's box takes its
  leading down, so only across is it a fact where its text stops showing.
- `merged`: the merged areas among them, as `read_sheet_cells` gives them.

## What the engine provides

Each, an existing engine read or method exposed as it is:

- `resolvedCharacterRuns(start, end)` on every text frame read that has
  `resolvedParagraphs`, a slide's shape and cell, a Word body, its table
  pieces' cells and its drawings' text: the frame's `resolved_character_runs`,
  with `ResolvedCharacterProperties`.
- `textBody(id).properties()`, the text body properties a slide's or a Word
  drawing's shape's text last composed under.
- `node(id).resolvedProperties()` on a slide's and a Word drawing's laid-out
  shape tree: the composed shape's `ResolvedShapeProperties`.
- `presentation.model.slide(id).resolveColor(color)` and
  `wordprocessing.model.resolveColor(color)`: the `#rrggbb` a color paints
  as, through the color map and theme the palette reads.
- `wordprocessing.model.styles.dump()`, `.theme.dump()` and
  `.numbering.level(instance, level)`: the styles part, the theme part, and
  the level a list draws a paragraph at.

- On a sheet's grid, `spreadsheet.layout.plane(plane)`: `update(scope)`,
  composing its rows; `grid.columns.offset(index)` and `grid.rows.offset`;
  `grid.resolvedCellProperties(address)`, the `ResolvedCellProperties` the
  grid draws the cell with, its number format now kept as written; and
  `grid.cell(address)`, the composed cell's `frame()`, `span()` and
  `textPlacement()`, and its text frame's `transform()`,
  `selectionRectsOnLines(start, end)` and `glyphRunTexts()`.

What's set is in the model already: a story's runs and paragraphs, and a
shape's own properties.
