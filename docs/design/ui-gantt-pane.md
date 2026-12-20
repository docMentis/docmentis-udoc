# UI Gantt Pane

How udoc-ui shows a schedule, the engine's `project` doc type: its table in
the canvas and its Gantt in a pane beside it, each a viewer of one session.
How the engine lays the two out, as two planes whose rows stand at the same
heights, is in the engine's Project Layout doc.

## Two panes

- **The panes** are a flex row in the viewport slot (`.udoc-ui__panes`): the
  canvas's grid, which shows the table on viewer 0, then the divider, then
  the Gantt pane's grid (`createGanttPane`). The divider and the Gantt pane
  show only while a schedule is open on a view with a timescale in its normal
  layout (`timescalePlaneOf`): its tasks, or
  [the usage](#the-other-views) of its tasks or its resources or the resources'
  histogram, whose hours of work the pane shows in the Gantt's place. For any
  other document, for the sheets of paper of its [Page Layout](#printing), for
  its resources alone, for its network diagram and for its calendar, they are
  hidden, and the canvas fills the row. They come back as they were: the divider
  where it stood, the Gantt at its dates and its timescale.
- **The Gantt pane** is a second viewer, from `client.addViewer`, with no
  page border, spacing or scrollbar gutter. Each open puts it on plane 1, the
  Gantt, with `goToPlane`, and a switch of view on that view's plane.
- **The divider** is a column of its own, 8 px wide, in the bands' ground
  between two lines, with a grip at its middle. It sets the table's width,
  by drag or by the arrow keys, leaving each pane at least 40 px. Each view's
  table opens as wide as its columns, up to 55% of the row, and keeps the width
  it is given. While the canvas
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

## The other views

The View tab's first dropdown picks the view, as `setProjectView` does: Tasks, Task
Usage, Network Diagram and Calendar, then Resources, Resource Usage and Resource
Histogram ([UI Pages and Printing](ui-pages-and-printing.md#projects-views)). The canvas
treats each table as the tasks': its band of titles, its rows' toggles, selection
and arrows, its columns' edges.

- **The resource view** is a table and nothing beside it: the canvas shows it on
  viewer 0 across the whole row, with the vertical bar that the Gantt pane shows
  for the tasks.
- **The usage views** have each resource's tasks under it in the table, or each
  task's resources, and the grid of their hours of work in the pane, on plane 6 or 9. The pane works as it does for the Gantt, below, but a run of rows selected
  there is one block, as in the table, with no bar to scroll across to. What the
  grid shows is the engine's (its Project Resource Usage View and Project Task
  Usage View docs).

- **The histogram** has the resources in the table, and in the pane, on plane 12,
  their hours as bars. Its rows are four times as tall, which the host never
  learns, as the engine lays out, picks and marks them in both panes. In the rest
  the pane works as a usage view's does.
- **The network diagram** is no table: the canvas shows it on viewer 0 across the
  whole row, with no band of titles, no toggles and no Columns (`hasTable`). A
  click selects the box under it and an arrow key moves to the nearest box that
  way, which are the engine's, and the canvas follows the box both ways.
- **The calendar** is shown the same way, a click and the arrow keys picking its
  tasks by their bars. Its months head themselves, so it has no band either.

Baseline sets the Gantt, so it shows for the task view alone, and Timescale for
each view with one. Work is known by the day, so only the tasks' lists Hours.

## Scrolling and zoom

- **Up and down, the panes move together.** There is one vertical position,
  the store's `scrollY`, which the canvas's viewer reads as for any document.
  The Gantt pane sends the same y and the same zoom in its own viewport, so a
  wheel over either pane, or the one vertical bar, moves both. That bar is the
  Gantt pane's, at the far right. The canvas hides its own beside it.
- **Sideways, each pane scrolls on its own.** The table scrolls across its
  columns from the store, as any document does. The Gantt keeps its own x and
  has its own bar. Shift turns the wheel sideways over it.
- **The view's zoom**, the toolbar's, zooms both panes, text included.
- **Ctrl+wheel over the Gantt zooms its timescale**: it sets the engine's day
  width (`project.setDayWidth`, 0.05 to 960 points a day) with the pointer's
  x. The engine lays the Gantt out again and scrolls its viewer so the date
  under the pointer stays still, and the worker adopts that scroll as it does
  a point zoom's. The pane doesn't scroll there itself: until the Gantt lays
  out wider, the engine would clamp a zoom in's scroll to its old width. The
  zoom is one for the Gantt and the hours of work.
- **The pointer tools work on the pane too.** Under Pan a drag moves it
  across and the rows of both panes up and down. Under Zoom a click zooms
  the timescale a step about the point (Alt out), and a sweep fits the days
  it spans to the pane's width, the first at its left edge (`keepDay` scrolls
  there): the timescale's zoom, as Ctrl+wheel's, not the view's.
- **The pane keeps its dates.** It remembers the day at its left edge as the
  reader left it, and goes back to it where a frame paints another there
  (`GanttPane.keepDay`): a switch between the Gantt and the hours of work, which
  start on other days, a baseline whose dates widen the timescale, or a Timescale
  picked while the pane is hidden. It reads the days from the frame's own
  timescale guide, and skips a frame painted before the latest zoom.
- **The View tab's Timescale** picks what the timescale counts in below:
  Hours, Days, Weeks, Months, Quarters or Years, as MS Project's Timescale
  list does. The engine picks the tiers from the zoom, so a pick sets the
  zoom that shows its unit (`TIMESCALE_ZOOMS`, 480 points a day for hours to
  0.12 for years), about the pane's middle as Ctrl+wheel zooms about the
  pointer. The menu marks the unit the last timescale guide's lower tier
  counts in (`ganttTimescale` in the store), so Ctrl+wheel moves the mark
  too. Page Layout lists Fit to One Page Wide over them, and a unit picked
  there is the Gantt's as well
  ([UI Pages and Printing](ui-pages-and-printing.md#projects-page-layout)).
- **Where the Gantt opens.** A status date can stretch the timescale years
  before the work. So on a schedule's first Gantt frame, the pane asks the
  engine where the view opens (`project.ganttOpening`): the Monday of the
  week before the first bar. It scrolls there, unless the reader has already
  scrolled it.

## Bands

The canvas's top band shows the table's `columns` guide (the profile's
`guide: "columns"`), and the Gantt pane's band shows the `timescale` guide.
The worker sends each viewer the guide of the plane it shows. Both bands are
40 px tall, as a side panel's header is, with no left band.

- **Column titles** come from i18n (`schedule.column*`), by each column's
  field, but for a custom field's, which the guide titles with the field's
  name. A title too wide for its column is cut short with an ellipsis.
- **Timescale labels** are `Intl.DateTimeFormat` forms in the UI's locale, in
  UTC, since the engine's dates are the schedule's local times. Each tier
  picks one form, the longest that fits every whole cell it shows, so a row
  of days doesn't mix `M` with `Fri`. A cell that the pane's edge cuts may
  fall back to a shorter form. A label is centred in the part of its cell
  that shows. A quarter reads `Q{quarter}` (from i18n) with its year. A
  week reads its ISO 8601 number, `W{week}` (`schedule.week`): with its
  Monday and Sunday above days, `W36 (Sep 6 - Sep 12)`
  (`schedule.weekDates`), and alone below months.
- **A column resizes** by dragging its title's right edge, in view mode as
  in edit mode, since its width is the reader's view setting and not an
  edit. The drag is the sheet's: the col-resize cursor, the guide line and
  its size in points, then `client.project.setColumnWidth` with the
  column's field on release. The engine keeps a column 8 points wide at the
  least, and lays out only the table again. The pane keeps its width: the
  table scrolls sideways inside it. A width isn't kept once the schedule
  closes, and a press on an edge without a drag does nothing.
- **A double-click on a column title's edge fits the column** to its text,
  as in both programs: `client.project.fitColumn` with the column's field and
  its title's width, which the band measures, as the least it takes. The
  engine measures the widest text of the rows the table shows.

## Selection

- **A press in either pane selects rows**, through
  `client.project.selectRows` with the pane's viewer: a click its row, a
  drag the rows it crosses, Shift the run from its anchor. In the table it is
  the canvas's `cellSelect` gesture, as on a sheet's grid; the Gantt pane
  takes its own presses. A finger selects on a tap.
- **A click on the row that is the whole selection lets it go**, as Escape on
  the rows does. The pane marks a press let go where it fell `click`, and the
  engine clears the selection where the click would select it unchanged. A
  press only drags past `DRAG_THRESHOLD`: a step below it would select the
  row first, and the click would then let it go. A schedule can't be
  edited, so a press in edit mode, co-editing included, takes view mode's
  path.
- **Each pane draws the run** with a `SelectionLayer` of its own, the
  canvas's from the report's geometry and the Gantt's from its viewer's entry
  in `viewers`, as the notes pane's does. The table tints the run's rows;
  the Gantt strokes the geometry's `paths` in the selection color, a frame
  round each of the run's bars and the arrows into and out of them.
- **A peer's run shows in both panes**, in the peer's color and dashed: its
  rows as a peer's cell block in the table, and its `paths` in the Gantt
  (`udoc-ui__selection-path--peer`).
- **The arrows** move the focus row (`rowKey`), with Ctrl or Cmd to the first
  or the last row and Shift extending, while the canvas's hidden input holds
  the keyboard, which it takes while rows are selected. The focus row
  scrolls into view down only, so the table doesn't scroll across.
- **The focus row's bar scrolls into view across.** When a press in the
  table or a key moves the selection and none of the focus row's bar shows,
  the Gantt pane scrolls across to it, its start 32 px in from the left. The
  bar is the `focus` of the Gantt viewer's geometry. A press in the Gantt,
  whose bars are already in sight, leaves it where it is: the pane listens
  for presses and keys on the panes to tell which moved it.
- **A press on a toggle** collapses or expands the rows under its row,
  through `client.project.toggleRow`, and selects nothing. The hover probe's
  hit says the pointer is on one (`project.toggle`), as it says one is on a
  link, so the cursor is the pointer there and the press routes without a
  round trip. Left and Right collapse and expand the selected rows
  (`collapseSelectedRows`). The worker posts the selection again after the
  panes' next paint, as the rows under it have moved.

A group opens as the file keeps it: the engine reads which summary tasks an
MPP keeps collapsed, so the host has nothing to do.

## Baseline

The View tab's Baseline picks what the Gantt draws under each bar: none, a
P6 project's planned dates, or one of the project's baselines, each project
a submenu of its own where the schedule has several. The pane reads the
choices (`client.project.baselines`) once the Gantt is first laid out, which
loads the projects, into `UIState.projectBaselines`, and the menu is built
from them as it opens, the shown one marked: a `menu` command may give a
function of the state for its items. A pick tells the engine
(`client.project.setBaseline`) and the store. Baseline greys where no
project offers one.

A baseline's dates can widen the timescale and move its start, and the pane
goes back to the dates it was on ([Scrolling and zoom](#scrolling-and-zoom)).

## Columns

The View tab's Columns lists every column the table of the view shown can show
but Name, the shown ones checked, and a pick shows or hides one through
`client.project.setColumnShown`. For the tasks, ID, Duration, Start, Finish,
Resource Names, Calendar and Notes are listed first, then the others in submenus
(`COLUMN_GROUPS`): Progress, Links, Work & Cost, Float, Baseline and
Constraints. The
file's custom fields, the columns the engine titles, follow in a Custom
Fields submenu, by their names (`schedule.columnNamed`), which shows only
where the file has some. The resources' columns are listed alike, theirs of
work and cost in the same submenu.

Each view has columns of its own, so the calls that read or set one name the
view. The list is read with `client.project.columns(view)` once the view has
painted, which loads the custom fields, and kept in `UIState.projectColumns`,
which a switch of view empties. Like a width, the choice isn't kept once the
schedule closes.

## Format

The View tab's Format picks how the tables write their values, the tasks' and
the resources' alike, in three submenus. Dates picks the pattern every date is written by, a date
column's, a constraint's and a custom field's alike, through
`client.project.setDateFormat`. It lists the patterns of `DATE_FORMATS`,
each labelled by a date the engine writes by it (`28-Jan-25`, `2025-01-28`,
`Jan 28, 2025`, `28-Jan-25 08:00`), the one in `UIState.projectDateFormat`
marked: `DEFAULT_DATE_FORMAT`, the engine's `dd-MMM-yy`, as a schedule
opens. Durations picks the unit every duration shows in, through
`client.project.setDurationUnit`: As Saved, each in the unit it was entered
in, then the units of `DURATION_UNITS`, minutes to months, the one in
`UIState.projectDurationUnit` marked (`null`, As Saved, as a schedule
opens). Work keeps hours whatever is picked. Costs picks how every amount
of money is written, through `client.project.setCostFormat`: As Saved, to
the currency's digits (`$1,234.50`), Whole Amounts (`$1,235`) or Compact
(`$1.2K`, `$3.4M`), the one in `UIState.projectCostFormat` marked
(`"asSaved"` as a schedule opens). After any pick the worker
posts the selection again after the table's next frame, so the Details
panel reads its row's new text. A column keeps its width, so a longer text
clips at its left until a double-click fits it. Like a column's, the picks
aren't kept once the schedule closes.

## Printing

A schedule's panes are one page each, as tall as its rows, so none of them is
printed. `print` and a PDF take the sheets the engine lays out for paper
instead, the task table's columns beside the Gantt on each, the resource
table's alone, or its usage's beside the hours of work, with the reader's picks
above kept. They're the view's print plane, and the View tab's Page Layout
shows them in the canvas, in place of the two panes
([UI Pages and Printing](ui-pages-and-printing.md#projects-page-layout)). How
the engine lays them out is in its Project Printing doc.

- **`setPrintSetup` says how**: the size of the paper, which opens on US Letter
  or A4 by the country of the browser's language (`paperOf`), and whether the
  Gantt is fitted to one page wide, as it opens, or at its own zoom.
- **The page calls stay with the screen.** In Normal, `pageCount` is 1, and
  `renderPage` and `exportPageToBytes` draw the table. In Page Layout they
  count and draw the sheets.
- **The print dialog** asks first for the View, any the View tab has, opening on the
  one shown, then for the Paper Size and the Timescale: Fit to One
  Page Wide, or As Shown. A pick counts the sheets again, with Print greyed until
  they're counted. The resources alone have no timescale, so for them it doesn't
  ask for one. Current Page is offered in Page Layout, for the view it shows, which
  has a sheet on screen.

## Search

The Search panel finds the table's text through the engine's search, as it
finds a document's. Each match is a cell, highlighted on the table's canvas
and gone to there, the Gantt pane following its scroll. The results aren't
grouped under a page, as a schedule's are all in its one table. A collapse
or an expand, by a toggle or an arrow key, runs the search again
(`rerunSearch`), as an edit does, since the rows below it move. So does a switch
of view, as a search finds the text of the view shown.

## Details

The View tab's Details opens the right panel's Details tab
(`DetailsPanel`), which shows the row the selection ends on, the one Shift
moves. Its cells, in every column the table can show, hidden ones too, are
the engine's selection properties (`ProjectSelectionProperties.cells`), which
the shell keeps in `UIState.focusRowCells` from each selection report, only
when they change, so a peer's move doesn't redraw it. The panel heads them
with the row's ID and name and lists the rest under their columns' titles
(`COLUMN_TITLES`, or a custom field's name, which its cell carries), in the
columns' order, leaving an empty one out. It is the
table's own text, so a field reaches the panel by becoming a column. It
follows the selection, a baseline pick and a collapse, in view mode and edit
mode alike.

## Profile

`PROJECT_PROFILE`'s one tab is View, with the dropdown of views, Normal and Page
Layout, in Page Layout Paper Size, then Baseline, Columns, Format, Timescale and
Details. It has no sheet tabs, left panels or text editing, and its right panels
are Search and Details. Its view controls sit in the top toolbar, where they
cover neither pane: zoom alone in Normal, with the paged controls in Page Layout;
an embedder's placement still wins.
The editor opens a schedule view only too, as the engine's project editor
runs no commands, its strip the same View tab.

## Not yet

- **Hover in the Gantt.** A bar shows nothing more under the pointer.
- **The timescale's zoom** isn't kept: each open starts again at 20 points
  a day. There's no zoom to fit the whole project in the pane yet.
- **The panes keep in step through the store**, so they can show a frame
  apart. The engine's Project Layout doc keeps this open.
- **Search** doesn't look inside collapsed rows.
- **A baseline pick** isn't kept once the schedule closes.
- **One frame at the old offset** can show between a switch of view or a baseline
  pick and the pane's scroll back to its dates.
