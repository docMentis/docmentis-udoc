# UI Format Panel

Edit mode's Format panel, a tab of the right panel ([the seam](ui-animation-panel.md#the-seam)
the Animation Panel has too): the fill, the line, the effects and the 3-D of what is
selected.
More Fill Options…, More Line Options… and More Effect Options…, at the foot of the
toolbar's menus, open it at their section, and a deck's Background opens it on the slide.
**Format Panel**, a toggle at the end of the Shape tab, opens and closes it. It took the
place of a dialog for each. A page that hides the right panel gets none of them, and
finds the toggle and Background greyed.

## What it formats

It follows the selection (`format-target.ts`), and says so when there is nothing to
format:

- **Shapes**, in a deck, a Word document or an image: Fill, Line, Shadow, Glow,
  Reflection and Soft Edges, then 3-D Bevel, 3-D Rotation, 3-D Depth, 3-D Contour
  and 3-D Material, each shown while one of the shapes takes it. A group has effects and no 3-D.
- **The cells of a slide's table, and a workbook's cells**: Fill alone, with the kinds the
  cells take. A workbook's fill has no opacity, and Excel's own patterns.
- **A slide's background**, with nothing selected on it: Fill, over Reset Background and
  Apply to All. The slides picked in the thumbnails are given it together.

## One pattern

Each section is its name, with what it is beside it (None, Solid, Outer, 8 pt), and its
rows under it: labels at the left, controls at the right, always color, opacity, size,
blur, distance, angle, in that order (`format-rows.ts`). One that is None has no rows, and
picking anything else opens it. What is open stays open from shape to shape. The rare
parts of a line, its cap, join and compound type, are in a part of their own, closed.

The panel's selects and its color and dash menus float over the page, as its edge would
cut them off, each hung from its button as every menu is ([UI Controls](ui-controls.md)).

Effects and 3-D are built of the same parts (`part-sections.ts`), each section a name, its
choices and its rows.

## 3-D

A shape's 3-D is two things in the file, the scene it is seen in and its own depth and
surface, which are always given together (`three-d-edit.ts`):

- **No 3-D is said outright**, as a camera square to the shape and an even light, which
  leaves its colors as they are, so that a bevel of its style's doesn't come back.
- **The first part turned on brings PowerPoint's light, and the last turned off takes it
  away.** Material, and the light with it, shows only for shapes that have some.
- **An angle typed over a preset's** goes on from the preset's, written as PowerPoint writes
  its own: a camera square to the shape, turned that far. The format names the presets and
  doesn't give their angles, so they are listed here as the engine draws them. An oblique
  camera has none, and no rows.
- **Depth shows once a shape is turned**, as its face hides it, so the Effects menu has only
  the bevel and the rotation.

## Changes as they are made

There is no preview, and nothing to apply: each change goes to the document, which shows
it (`FormatPanel.ts`).

- **One edit is under way at a time.** What a drag comes to meanwhile is sent once it is
  done, so a slow document skips steps rather than falls behind.
- **A drag is one undo step**, as is a key held on a slider, a number's stepper held and an
  opacity typed: an undo group opens at the first edit and closes at the release.
- **It reads what is selected again** after its own edits, a peer's or an undo, but never
  while a slider is held.
- **It keeps the keyboard.** Its buttons and sliders hold the focus as its fields do, being
  a form's, so Delete on a gradient's stop never deletes the shape. Cmd+Z in a field
  undoes the typing, then the document. Escape closes the panel, F6 leaves it.

## Several at once

Each shape is read and written by itself (`selectedShapes`, `editShapes`), in one undo
step:

- **What they differ in shows as mixed**: Mixed beside the section's name, an empty field,
  a rainbow swatch.
- **A change is of that part alone.** A new color keeps each one's opacity, a new weight
  each line's color, a new blur each shadow's distance.
- **Fills of different kinds**, or gradients that differ, have no rows until a kind is
  picked, which gives them all the same.

The first pick of a kind starts from the color there was: a gradient runs from it to the
theme's text or background color, whichever shows on it (`fill-edit.ts`).
