# UI Gantt Pane

How udoc-ui shows a schedule, the engine's `project` doc type: its table in
the canvas and its Gantt in a pane beside it, each a viewer of one session.
How the engine lays the two out, as two planes whose rows stand at the same
heights, is in the engine's Project Layout doc.

## Two panes

- **The panes** are a flex row in the viewport slot (`.udoc-ui__panes`): the
  canvas's grid, which shows the table on viewer 0, then the Gantt pane's
  grid (`createGanttPane`). The Gantt pane shows only while a schedule is
  open. For any other document it is hidden, and the canvas fills the row.
- **The Gantt pane** is a second viewer, from `client.addViewer`, with no
  page border, spacing or scrollbar gutter. Each open puts it on plane 1, the
  Gantt, with `goToPlane`.
- **A splitter** on the pane's left edge sets the table's width, by drag or
  by the arrow keys, leaving each pane at least 40 px. A schedule opens with
  its table as wide as its columns, up to 55% of the row. While the canvas
  waits for the frame at its new width, it doesn't shift the old frame to
  re-centre a table narrower than the pane, as it does a page: the engine
  keeps the table at the pane's top-left, so the shift would jump back. Each
  guide band draws again from its last guide as its box resizes, so its
  titles never stretch while the frame at the new width is on its way.
- **The brand decal** goes in the Gantt's corner, the view's bottom-right:
  the engine paints it on the Gantt's viewer, held in by the bars' thickness
  (`setBrandingInset`), and reports its rect (`onBrandingRect`), over which
  the pane lays the attribution link. A Gantt too narrow for it hands it
  back to the table's canvas.

## Scrolling and zoom

- **Up and down, the panes move together.** There is one vertical position,
  the store's `scrollY`, which the canvas's viewer reads as for any document.
  The Gantt pane sends the same y and the same zoom in its own viewport, so a
  wheel over either pane, or the one vertical bar, moves both. That bar is the
  Gantt pane's, at the far right. The canvas hides its own for a schedule.
- **Sideways, each pane scrolls on its own.** The table scrolls across its
  columns from the store, as any document does. The Gantt keeps its own x and
  has its own bar. Shift turns the wheel sideways over it.
- **The view's zoom**, the toolbar's, zooms both panes, text included.
- **Ctrl+wheel over the Gantt zooms its timescale**: it sets the engine's day
  width (`project.setDayWidth`, 0.25 to 200 points a day). The timescale's
  start doesn't move with its zoom, so scaling the pane's x by the zoom's
  ratio keeps the date under the pointer still.
- **Where the Gantt opens.** A status date can stretch the timescale years
  before the work. So on a schedule's first Gantt frame, the pane asks the
  engine where the view opens (`project.ganttOpening`): the Monday of the
  week before the first bar. It scrolls there, unless the reader has already
  scrolled it.

## Bands

The canvas's top band shows the table's `columns` guide (the profile's
`guide: "columns"`), and the Gantt pane's band shows the `timescale` guide.
The worker sends each viewer the guide of the plane it shows. Both bands are
36 px tall, with no left band.

- **Column titles** come from i18n (`schedule.column*`), by each column's
  field.
- **Timescale labels** are `Intl.DateTimeFormat` forms in the UI's locale, in
  UTC, since the engine's dates are the schedule's local times. Each tier
  picks one form, the longest that fits every whole cell it shows, so a row
  of days doesn't mix `M` with `Fri`. A cell that the pane's edge cuts may
  fall back to a shorter form. A label is centred in the part of its cell
  that shows. A quarter reads `Q{quarter}` (from i18n) with its year.

## Profile

`PROJECT_PROFILE` has no view tabs, sheet tabs, side panels, text editing or
paged view controls, and its view controls float. The editor opens a schedule
view only too, as the engine's project editor runs no commands.

## Not yet

- **Pointing in the Gantt.** The pane takes no clicks or hovers, and there is
  nothing to select: the engine's project selection is always empty.
- **The timescale's zoom** has no control besides Ctrl+wheel, and each open
  starts again at 20 points a day.
- **The panes keep in step through the store**, so they can show a frame
  apart. The engine's Project Layout doc keeps this open.
- **Search** finds nothing in a schedule.
