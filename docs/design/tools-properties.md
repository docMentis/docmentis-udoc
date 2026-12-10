# Tools Properties

How the agent reads the properties the editing tools set: a text's
characters and paragraphs, and shapes; then a Word document's styles and a
workbook's cells. It's P2 in [Tools Inspection](tools-inspection.md#priorities).

Status: `read_text_properties`, `read_shape_properties` and `list_styles` are
built. `read_cell_properties` waits on the engine.

## Why

Five editing tools write properties no tool reads:
`patch_character_properties`, `patch_paragraph_properties`,
`set_shapes_fill`, `patch_shapes_line` and
`patch_shapes_text_body_properties`, and their `clear_` and `patch_cell_`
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
notes; a Word section's body, a cell or a text box in it. Given no range, it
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
shape tools take, as they take them: `shapes` on a slide, `drawings` in Word,
each read by its drawing's id. Each gives `fill`, `line` and `textBody` as
`set_shapes_fill`, `patch_shapes_line` and
`patch_shapes_text_body_properties` take them, and `geometry`, its preset
outline such as `roundRect`, which no tool sets yet; each in effect, its
placeholder's and its theme style's folded in, with `set`. A picture's fill
is `picture`. Its box stays `read_slides`' and `read_text`'s.

## list_styles

In Word: each paragraph and character style by name, the style it's based
on, the default, those Word's gallery offers, the style typed after it, and
`used`, how many of the body's paragraphs, its tables' too, or runs are in
it. Its `paragraph` and `character` are what it sets of its own, unfolded, in
the patch tools' vocabulary: a theme's font as its typeface, a list as
`bullets` or `numbers` by the level it draws. The document's `defaults` are
beside them. Table styles and the space a style sets as a share of a line,
which no tool takes, aren't given.

## read_cell_properties

[Tools Inspection](tools-inspection.md#spreadsheet) has it give each cell's
number format, font, fill, borders and alignment in effect, conditional
formatting and a table's style applied, its column's width and row's height,
and its text as shown. The engine works each out, but keeps none to expose:

- A cell's effective format is `ResolvedCellProperties`, folded during a
  sheet page's update and dropped after it, its leaf types without serde.
- Its number format is parsed: the code it was written as can't be read back
  from it.
- The laid-out column widths and row heights are crate-private to the
  spreadsheet layout.
- The text as shown, `####` or cut off or spilling over, lives only in the
  cell's composed text body, without a flag for which.

So it needs the engine to keep or recompute a cell's resolved format for a
read, and to expose its parts and the axis sizes: new engine reads, not an
existing read exposed as it is.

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

What's set is in the model already: a story's runs and paragraphs, and a
shape's own properties.
