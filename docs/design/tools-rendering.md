# Tools Rendering

How the agent sees a part of a document by the ids and addresses the reads
give: a shape or a drawing, or a text, each cropped to it on its page. It's P1
in [Tools Inspection](tools-inspection.md#priorities).

Status: `render_shapes` and `render_text` are built in a presentation and a
Word document. `alone`, `marks`, `grid` and a workbook's `render_drawings`
wait on the engine.

## Why

An edit that fails mostly overflows a box, moves a page break or sits a shape
on another. The reads give the facts, a text's height beside its box, a
block's page, a shape's box; the agent still has to look. A whole slide or
page shows the element small, among everything else, and `render_rect` needs
a rect the agent works out from the boxes. The element renders take what the
agent already holds, an id or a range, and crop to it.

## The tools

- **render_shapes** takes the shape tools' address, as
  `read_shape_properties` does: shapes on a slide by their ids, or drawings
  in a Word document's text by theirs. It gives each one in the order given,
  with the number of the slide or the page it's on and a picture of it
  there. One that shows nowhere, hidden or off its page, comes without a
  picture. Ten at most a call; more are refused with `too_many`.
- **render_text** takes the text tools' address and range, as
  `read_text_properties` does. It gives a picture of each slide or page
  showing some of the range, cropped to the paragraphs and tables the range
  runs through: in Word, the body a page at a time, ten pages a call, `next`
  saying where to go on.

The names are the noun the editing tools use: a Word drawing is a shape to
the shape tools, so it renders with `render_shapes`, its address naming it,
or a shape in its group, under `shapes`. Text is one model on a slide and in Word, so `render_text`
renders both, a shape's text or a cell's on a slide.

## The crop

- A shape's picture is what it paints: the engine's ink bounds, its outline,
  the stroke's half-width, its shadow and text past its box, lifted onto the
  page by the shape's placement. A turned shape crops to the upright rect
  around it.
- A text's picture on a page is the lines of the blocks the range runs
  through that page shows, lifted from their frame onto the page: a shape's
  frame through the shape, a cell's from the cell's corner through its table,
  a Word body's from its page. A page that shows none of the range isn't
  given, so `next`, the start of the next page's text, picks up past the
  last page rendered.
- Around either, 12 points of what's beside it, so it shows in place, cut to
  the page. The picture is 1,024 pixels on its long side, up to 8 to a point,
  and comes with the rect it shows and its scale, as `render_rect` gives
  them, so a place on it is a place on the page.
- Text the layout doesn't lay out is refused with `not_laid_out`: a slide's
  speaker notes, a Word text deeper than a cell or a text box in the body, or
  in a drawing it places nowhere. Shapes in the speaker notes, and drawings in
  a cell or a text box, are refused alike.

## What the engine provides

Raw reads of what the layout already has, on each doc type's path:

- A shape's ink bounds in its own space, beside its placement: a slide's
  `node(id).inkBounds()`, a Word drawing's `tree.node(id).inkBounds()`.
- A text frame's transform into its holder: a shape's text body's
  `frame.transform()`, on a slide and in a Word drawing, and a table cell's
  `content.transform()`.
- A table cell's box in its table, `cellRect(cell)`, and a Word table
  piece's transform into its body frame.

## Not yet

- **`alone`**: an element rendered without the rest of its page, to see one
  others cover. The engine exports a page or a rect of one, not a node on its
  own.
- **`marks`** and **`grid`**, which every render tool takes, as
  [Tools Inspection](tools-inspection.md#rendering) has them.
- **A workbook's `render_drawings`**: the engine doesn't expose where a
  sheet's charts, pictures and shapes stand as laid out.
- **A Word header's, footer's and note's text**, which the text tools don't
  take yet, and whose layout the engine doesn't expose.

## Open questions

- **The margin.** 12 points, to measure: enough to see an element in place,
  not so much it shrinks.
