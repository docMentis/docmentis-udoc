# UI Pages and Printing

**Steps 1 to 3 are built: the rule for every doc type, the view to print, `setPrintSetup`, a deck's
notes pages on paper, project's Page Layout and its resource view, a worksheet's
paper as a plane of its own, and the sheets to print. Handouts and project's views
past those are designed.**

Which pages each call of the viewer, the editor and the Node hosts means, and
which pages go on paper.

## The rule

Every page is on a plane, one scrollable surface of pages (the engine's Core
Layout doc). A call uses one of two:

- **The current plane**, the one on screen. Everything about a page is this
  plane's: `pageCount`, `currentPage`, `goToPage`, `renderPage` and
  `exportPageToBytes`, so `renderPage(currentPage)` draws the page the reader is
  looking at. A layout for paper is one more plane, which its view shows.
- **The print plane**, the one whose pages print what a plane shows, which the
  engine names for each plane (its Core Print Plane doc). `print` and
  `exportToBytes("pdf")` use it. Where a document has more than one, the call's
  options say which, [a workbook's sheets](#the-calls) or
  [a view](#the-view-to-print), and not what's on screen.

| Doc type   | On screen                                  | On paper                                  |
| ---------- | ------------------------------------------ | ----------------------------------------- |
| PDF, image | Its pages                                  | The same                                  |
| Word       | Pages, Pageless                            | Pages                                     |
| PowerPoint | Normal (slides), Notes Page, Slide Master  | The slides, the notes pages or handouts   |
| Excel      | Normal (grid), Page Layout, for each sheet | Each sheet's Page Layout                  |
| Project    | Normal, Page Layout, for each view         | The tasks' Page Layout, or another view's |

A workbook has a print plane for each sheet, so `print` and a PDF take **which
sheets to print**: `{ sheets: [0, 2] }`, by index, in the order printed, and every
sheet, the hidden ones too, when it's left out. Of a deck and a schedule, they take
[a view](#the-view-to-print).

## Switching the current plane

Only the view's own settings switch it, from the API or the View menu (a
schedule's View tools) and the sheet tabs, and no call names a plane:

| Doc type   | Switched by                                                                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PDF, image | Nothing: there is one plane                                                                                                                                           |
| Word       | `setWordprocessingView("pages" or "pageless")`                                                                                                                        |
| PowerPoint | `setPresentationView("normal", "notesPage" or "slideMaster")`                                                                                                         |
| Excel      | `goToSheet`, and `setSheetView("normal" or "pageLayout")`                                                                                                             |
| Project    | `setProjectView("task", "taskUsage", "resource", "resourceUsage", "resourceHistogram", "networkDiagram" or "calendar")`, `setProjectLayout("normal" or "pageLayout")` |

Going to a search match or a comment on another sheet shows that sheet, which
switches it too.

So to draw a page of another view, a host shows that view first, and the page
calls follow. They take no `view` or `plane` of their own: no call that reads a
page does, and plane numbers change, as a worksheet's paper got a plane of its
own.

A sheet is the exception, because a hidden one can't be shown first: `renderPage`
and `exportPageToBytes` take a `sheet`, and draw it in the view `goToSheet` would
show it in. The sheet on screen stays. `goToSheet` still rejects for a hidden
sheet, as Excel shows one only once unhidden.

Nothing about printing switches the current plane: the view named to a print and
[the print setup](#the-print-setup) pick what prints, not what shows.

## The calls

- **`renderPage` draws a grid's used area**, as `exportPageToBytes` does: the
  whole grid is too large for an image.
- **`exportPageToBytes` takes a `rect`**, a `PageRect`, in the page's own space as
  every rect in the API is. The engine takes one as the page shows, so the worker
  turns it (`shownRect` in `worker.ts`). `renderPage` takes none: the engine's
  unencoded render draws whole pages only.
- **`print` waits for fonts** as the exports do, so it and a PDF break pages
  alike (`composeSettled` in `shell.ts`).
- **`print`'s `pages` count the pages printed**, through all the sheets that
  `sheets` names. An index past the last rejects with the count, and so does a
  sheet there isn't.
- **The dialog offers a workbook's current sheet or all of them**, opening on the
  current one, as Excel's does, and passes `sheets`. All of them are those with a
  tab. The choice is the print's, not the document's, so it isn't kept.
- **It offers a schedule's views** alike, as its View, opening on
  the one shown, as MS Project prints it, and passes `view`.
- **`printPageCount` isn't public.** The print dialog is what needs it.
- **The dialog offers Current Page** only while it's one of those printed. For
  a deck printing slides or notes pages it offers the current slide in any view:
  in Slide Master view, the one it was entered from, as now. Handouts have none.
- **A page subset** names slides, and their notes pages with them. So
  `renderPage` doesn't check it against Slide Master view's pages, and handouts
  hold only the slides it names.

## A worksheet's two planes

A workbook of `n` sheets has `2n` planes: each sheet's grid, in tab order, then
each sheet's paper in the same order. So a sheet's index is its grid's plane. A
chartsheet's two planes are both its chart's page.

- **The current plane says both the sheet and its view.** `setSheetView` goes to
  the sheet's other plane, and `currentSheetOf` and `sheetViewOf` (`state.ts`)
  read them back.
- **Each sheet comes back as it was last shown**, so the store keeps the plane
  each shows on (`sheetPlanes`). A sheet saved in Page Layout opens there, which
  is known once it loads. Going to a sheet that hasn't loaded shows its grid's
  plane until then, with no view picked.
- **A cell is edited on either plane.** Both draw the one sheet, so an edit on one
  shows on the other.
- **`print` prints the papers' planes** without showing them, from either view.

## Project's Page Layout

`setProjectLayout("normal" | "pageLayout")`, with `projectLayout` and
`"projectLayout:changed"`, works as `setSheetView` does, and names the two as it
does: it rejects with no schedule open, or for a layout there isn't, and each
schedule opens in `"normal"`. The View tab has Normal and Page Layout, named as a
worksheet's are.

- **Normal** is the view's table, the tasks' beside the Gantt. Its current plane
  is the table's, so `pageCount` is 1 and `renderPage(0)` draws the table.
- **Page Layout** is the sheets the view prints on, in the canvas alone. The Gantt pane and the divider hide, and so does the
  band of column titles, as each sheet draws its own. The canvas shows its own
  vertical bar, which in Normal is the Gantt pane's. The view controls add the
  pages to go to and to fit, as they do for a worksheet's paper (`showsPaper`).

The sheets stand as a worksheet's paper does, in the rows and columns they cut the
schedule into. So the rows line up across them, and a bar that runs on carries on
beside where it was cut. They're counted down and then across, the order they
print in, and the next page after a column's last is the top of the one beside it.

At first Page Layout is for looking: rows are selected and collapsed in Normal,
and the arrow keys scroll. What's picked for the schedule (columns, formats,
baseline, rows collapsed) shows on the sheets, and Columns, Format and Baseline
work in either layout. A pick that lays the sheets out again, the print setup's
too, has the worker compose ahead afterwards (`scheduleLaidOutAgain`), which is
how the host learns the new page count.

The View tab sets the print setup in this layout, so a pick there and one in the
print dialog are the same pick:

- **Paper Size** shows in this layout alone, next to the layouts, and sets `paper`.
- **Timescale** lists Fit to One Page Wide first, marked as the schedule opens,
  then Normal's Hours to Years. Fit sets `timescale` to `"fitted"`. A unit zooms
  the Gantt to show it, as in Normal, and sets `"asShown"`, so the sheets run on
  across at that scale. The dialog's As Shown isn't listed, as what's on screen
  here is the paper. The zoom is the one Normal shows, which goes back to the
  dates it was on ([UI Gantt Pane](ui-gantt-pane.md)).

The store keeps the setup (`printSetup`) for the menus to mark and the dialog to
open on, taken from each reply that sets it (`applyPrintSetup`).

The zoom is one for both layouts, but a fit is for pages: Normal goes back to the
zoom under it, and Page Layout fits again. A worksheet does the same.

## Project's views

Which view of a schedule shows is a choice of its own, apart from the layout, as
which sheet shows is apart from a sheet's view. `setProjectView` picks it, with
`projectView` and `"projectView:changed"`. It rejects with no schedule open, or
for a view there isn't.

**Built: seven views**, `"task"`, the table beside the Gantt, which each schedule
opens on, `"resource"`, the resources in a table, `"taskUsage"` and
`"resourceUsage"`, the tasks and the resources on each, or the resources and their
tasks, beside their hours of work over time, `"resourceHistogram"`, the
resources beside theirs as bars, `"networkDiagram"`, the tasks in boxes joined
by their dependencies, and `"calendar"`, the tasks as bars over the days of each
month
([UI Gantt Pane](ui-gantt-pane.md#the-other-views)). A view is named for its
rows, as "Gantt" is the pane beside the table. The View tab picks one in a
dropdown before the layouts, its button wearing the view shown: a segment button
of seven would leave no room for the rest of the tab. Of any of them:

- **The layout holds** as the view switches: from the tasks' paper to the
  resources'. Each shows from its top.
- **Columns and collapsed rows are each view's own**, as their rows aren't the
  same. The formats are the schedule's.
- **`print` and a PDF** take the tasks, or the view [`view`](#the-view-to-print)
  names. Its views show one schedule, where a workbook's sheets each hold their
  own part, so a PDF of them all isn't what a reader asks for.
- **The timescale's zoom** is one for the views that have one, and their pane
  keeps its dates from one to the other.
- **One print setup** serves them all. `timescale` does nothing to a view without
  one, so the print dialog doesn't ask for it there.
- **Node's session** switches the view with `setProjectView` too.

Each view has planes of its own, its paper too, and which they are is fixed: the
task view's are 0, with the Gantt on 1, and 2, its paper; the resource view's are
3, and 4, its paper; the resource usage view's are 5, with the hours of work on 6,
and 7, its paper; the task usage view's are 8, 9 and 10, the same; the
resource histogram's are 11, with its bars on 12, and 13, its paper; the
network diagram's are 14, and 15, its paper; and the calendar's are 16, and 17,
its paper
(`PROJECT_PLANES` in `state.ts`). So the current plane
says both the view and the layout, which `projectViewOf` and `projectLayoutOf`
read back, as a worksheet's does its sheet and view. How each goes on paper is in
the engine's Project Printing doc.

## The view to print

A view is what a reader sees, and a layout is how it's laid out. Paper is the one
layout a print has, so `print` and `exportToBytes` take a `view` and no layout, in
the words of the call that shows it:

| Doc type   | `view`                                                                                                            | Left out   | Shown by              |
| ---------- | ----------------------------------------------------------------------------------------------------------------- | ---------- | --------------------- |
| PowerPoint | `"normal"`, `"notesPage"`                                                                                         | The slides | `setPresentationView` |
| Project    | `"task"`, `"taskUsage"`, `"resource"`, `"resourceUsage"`, `"resourceHistogram"`, `"networkDiagram"`, `"calendar"` | The tasks  | `setProjectView`      |

- **It's the call's alone**, as a workbook's `sheets` are, and the view on screen
  stays as it is: `print({ view: "notesPage" })`.
- **Left out, it's the same whichever view shows**: a deck's slides, as PowerPoint
  prints, and a schedule's tasks. So a call prints the same pages wherever the
  reader is, and one that names `projectView` prints what shows.
- **A view its doc type doesn't print rejects**, a deck's `"slideMaster"` too, and
  a document with no view to pick ignores it.
- **The shell puts it in the engine's words** (`printedBy` in `shell.ts`): a deck's
  as its `PresentationPrintSetup`, a schedule's as its plane to print or the
  export's `view`, the tasks' when the call names none, as the engine's own default
  is the view shown. The engine's export takes a view as going to its plane and
  back would start the reader at the top.
- **The dialog's Print Layout** picks a deck's, in PowerPoint's words, opening on
  the slides. Like Sheets, it's that print's.

## The print setup

Some of how a schedule prints isn't in its file but is the reader's pick. The open
document has one setup for that, which `print`, a PDF and project's Page Layout
all read. `setPrintSetup` sets the fields it's given, `print` and `exportToBytes`
take the same fields for one call, and any other document ignores them:

| Field       | Values                                                                     |
| ----------- | -------------------------------------------------------------------------- |
| `paper`     | `"letter"`, `"tabloid"`, `"a4"` or `"a3"`; opens by the browser's language |
| `timescale` | `"fitted"`, as it opens, or `"asShown"`                                    |

- **A pick in the print dialog sets it** at once, and Cancel keeps it, as Excel's
  print settings do. So the sheets project shows are the ones that would print,
  and a PDF exported next is laid out as the last print was.
- **A field given to `print` or `exportToBytes` is that call's alone**:
  `print({ paper: "a3" })`. One left out is as the setup has it. The worker
  prints by it for each of the call's requests and goes back to the setup before
  it paints (`printingBy` in `worker.ts`), so a schedule shown in Page Layout
  doesn't move. The dialog passes neither, as its picks set the setup.
- **`renderPage` and `exportPageToBytes` take none**: they draw what shows.

## A deck's notes pages and handouts

- **Notes pages** are Notes Page view's: one for each slide, its notes under it,
  at the size the file gives them.
- **Handouts** are pages of slides, up to nine to a page, under the handout
  master's header and footer, at the same size. With three to a page, each slide
  has lines for notes beside it. No view shows them: they're for `print` and a
  PDF, as PowerPoint has only its print preview for them.
- **`slidesPerPage` prints handouts**, of 1, 2, 3, 4, 6 or 9 slides, in place of a
  `view`, as they're of none.
- **The dialog's Print Layout** picks between them, as PowerPoint's does, with
  Slides per Page for handouts. It counts and names pages again: slides and notes
  pages go by slide, handouts by page.
- **`pages` names handout pages** when handouts print, where PowerPoint's range
  names the slides to put on them. A page subset does that here.

## Node hosts

The rule is the same one. The current plane is the one the document opened on:
the view its file was saved in, or a Markdown file's one tall page. So
`pageCount` and `exportPageToBytes` are the same pages a browser shows as it
opens, and not the printed ones.

- **udoc-node's session switches it** with `goToSheet`, `setSheetView`,
  `setPresentationView`, `setWordprocessingView`, `setProjectView` and
  `setProjectLayout`, named as the browser's are. To draw a deck's notes page, show
  Notes Page first.
- **`exportToBytes` takes what to print and how**, as one request of a server's
  says it: `sheets`, the `view` of a deck or a schedule and a schedule's `paper`,
  as the CLI does `--sheets` (from 1), `--view` (`notes-page`) and `--paper` and
  the server's `pages.pdf` `?sheets=` (from 0), `?view=` and `?paper=`.
  `slidesPerPage` joins them with handouts. Requests to a server share one session,
  so each names its own.
- **udoc-mcp's `export_document` takes the same** for a PDF: `sheets` (from 1, as
  its `page` is), `view` and `paper`.
- **The CLI, the server and udoc-mcp draw the opening view alone.** None switches
  it, so a notes page, a schedule's resources or a page of a sheet's paper comes
  from them only in a PDF.

## The agent's tools

They're the agent's eyes, so they draw the view shown, in a browser and in Node:

- **Excel**: `render_range` draws a sheet in the view it shows in, whichever sheet
  is shown.
- **Word**: `render_pages`, `render_rect` and the page each read gives are the
  current plane's. Pageless view is one page, so the agent sees a long Markdown
  file small, and looks closer with `render_rect`.
- **PowerPoint**: `render_slides` and `render_rect` draw the notes pages in Notes
  Page view. They name slides, which Slide Master view has none of, so there they
  draw the slides. The tools for one shape or text draw it on its slide in any
  view.

## What a host notices

- In Pageless view, `renderPage(0)` draws the one tall page, not the first
  printed page. A bitmap or PNG holds 65,535 pixels a side, so a long document
  rejects there: show its Pages, or export a PDF.
- In Notes Page and Slide Master views, the page calls draw those pages, not the
  slides.
- In a workbook, they draw the current sheet, not the first. In Node that's the
  sheet it was saved on.
- `print` with options prints every sheet of a workbook, where it printed the
  current one. `print({ sheets: [currentSheet] })` prints that one.
- Printing from Pageless view, or a Markdown file as it opens, prints every page.

## Steps

1. **Built: the rule**, for every doc type, the view to print, and the print
   setup, the document's and one call's.
2. **Built: project's Page Layout.**
3. **Built: a worksheet's paper plane**, the sheets to print, and Node on the view
   a document opens in.
4. **Handouts.**
5. **Project's views.** The tasks and the resources are built.

## Open

- **Search on paper**, a schedule's and a worksheet's. Matches are placed on the
  table or the grid, and going to one switches to the plane it's on, so it shows
  Normal, as going to a worksheet's comment does. Staying on paper needs the
  engine to place them on the sheets of paper.
