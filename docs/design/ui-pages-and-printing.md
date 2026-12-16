# UI Pages and Printing

**Steps 1 to 3 are built: the rule for every doc type, `setPrintSetup`, a deck's
notes pages on paper, project's Page Layout view, and a worksheet's paper as a
plane of its own. Handouts are designed.**

Which pages each call of the viewer, the editor and the Node hosts means, and
which pages go on paper.

## The rule

Every page is on a plane, one scrollable surface of pages (the engine's Core
Layout doc). A call uses one of two:

- **The current plane**, the one on screen. `pageCount`, `currentPage`,
  `goToPage`, `renderPage` and `exportPageToBytes` all use it, so
  `renderPage(currentPage)` draws the page the reader is looking at.
- **The print plane**, the one that goes on paper. `print` and
  `exportToBytes("pdf")` use it, whatever is on screen. The engine names it for
  each doc type (its Core Print Plane doc). Where a doc type can print more than
  one, as a deck can, [the print setup](#the-print-setup) picks.

| Doc type   | On screen                                  | On paper                                |
| ---------- | ------------------------------------------ | --------------------------------------- |
| PDF, image | Its pages                                  | The same                                |
| Word       | Pages, Pageless                            | Pages                                   |
| PowerPoint | Normal (slides), Notes Page, Slide Master  | The slides, the notes pages or handouts |
| Excel      | Normal (grid), Page Layout, for each sheet | Each sheet's Page Layout                |
| Project    | Normal (table and Gantt), Page Layout      | Page Layout                             |

`print` takes the current sheet of a workbook, as Excel does; a PDF takes every
sheet.

## Switching the current plane

Only the view's own settings switch it, from the API or the View tab and the
sheet tabs, and no call names a plane:

| Doc type   | Switched by                                                   |
| ---------- | ------------------------------------------------------------- |
| PDF, image | Nothing: there is one plane                                   |
| Word       | `setWordprocessingView("pages" or "pageless")`                |
| PowerPoint | `setPresentationView("normal", "notesPage" or "slideMaster")` |
| Excel      | `goToSheet`, and `setSheetView("normal" or "pageLayout")`     |
| Project    | `setProjectView("normal" or "pageLayout")`                    |

Going to a search match or a comment on another sheet shows that sheet, which
switches it too.

So to draw a page of another view, a host shows that view first, and the page
calls follow. They take no `view`, `plane` or `sheet` of their own: no call that
reads a page does, and plane numbers change, as a worksheet's paper got a plane
of its own.

[The print setup](#the-print-setup) never switches the current plane. It picks
what prints, not what shows.

## The calls

- **`renderPage` draws a grid's used area**, as `exportPageToBytes` does: the
  whole grid is too large for an image.
- **`print` waits for fonts** as the exports do, so it and a PDF break pages
  alike (`composeSettled` in `shell.ts`).
- **`print`'s `pages` count the print plane's pages.** That is `pageCount` while
  the paper is on screen. An index past the last rejects with the count.
- **`printPageCount` isn't public.** The print dialog is what needs it.
- **The dialog offers Current Page** only while the print plane is on screen. For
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
- **`print` prints the paper's plane** without showing it, from either view.

## Project's Page Layout view

`setProjectView("normal" | "pageLayout")`, with `projectView` and
`"projectView:changed"`, works as `setSheetView` does: it rejects with no
schedule open, and each schedule opens in Normal. The View tab has Normal and
Page Layout.

- **Normal** is the table beside the Gantt. Its current plane is the table's, so
  `pageCount` is 1 and `renderPage(0)` draws the table.
- **Page Layout** is the sheets it prints on, in the canvas alone
  (`PROJECT_PAPER_PLANE`). The Gantt pane and the divider hide, and so does the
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
work in either view. A pick that lays the sheets out again, the print setup's
too, has the worker compose ahead afterwards (`scheduleLaidOutAgain`), which is
how the host learns the new page count.

The View tab sets the print setup in this view, so a pick there and one in the
print dialog are the same pick:

- **Paper Size** shows in this view alone, next to the views, and sets `paper`.
- **Timescale** lists Fit to One Page Wide first, marked as the schedule opens,
  then Normal's Hours to Years. Fit sets `timescale` to `"fitted"`. A unit zooms
  the Gantt to show it, as in Normal, and sets `"asShown"`, so the sheets run on
  across at that scale. The dialog's As Shown isn't listed, as what's on screen
  here is the paper. The zoom is the one Normal shows, which goes back to the
  dates it was on ([UI Gantt Pane](ui-gantt-pane.md)).

The store keeps the setup (`printSetup`) for the menus to mark and the dialog to
open on, taken from each reply that sets it (`applyPrintSetup`).

The zoom is one for both views, but a fit is for pages: Normal goes back to the
zoom under it, and Page Layout fits again. A worksheet does the same.

## The print setup

Some of how a document prints isn't in its file but is the reader's pick. The open
document has one setup for that, which `print`, a PDF and project's Page Layout
all read. `setPrintSetup` sets the fields it's given, and a field of another doc
type is ignored:

| Doc type   | Field           | Values                                                                     |
| ---------- | --------------- | -------------------------------------------------------------------------- |
| PowerPoint | `layout`        | `"slides"`, as it opens, `"notesPages"` or `"handouts"`                    |
|            | `slidesPerPage` | On a handout: 1, 2, 3, 4, 6, as it opens, or 9                             |
| Project    | `paper`         | `"letter"`, `"tabloid"`, `"a4"` or `"a3"`; opens by the browser's language |
|            | `timescale`     | `"fitted"`, as it opens, or `"asShown"`                                    |

- **A pick in the print dialog sets it** at once, and Cancel keeps it, as Excel's
  print settings do. So the sheets project shows are the ones that would print,
  and a PDF exported next is laid out as the last print was.
- **No call takes these as options**: not `print`, `exportToBytes`, `renderPage`
  or `exportPageToBytes`.

## A deck's notes pages and handouts

- **Notes pages** are Notes Page view's: one for each slide, its notes under it,
  at the size the file gives them.
- **Handouts** are pages of slides, up to nine to a page, under the handout
  master's header and footer, at the same size. With three to a page, each slide
  has lines for notes beside it. No view shows them: they're for `print` and a
  PDF, as PowerPoint has only its print preview for them.
- **The dialog's Print Layout** picks between them, as PowerPoint's does, with
  Slides per Page for handouts. It counts and names pages again: slides and notes
  pages go by slide, handouts by page.
- **`pages` names handout pages** when handouts print, where PowerPoint's range
  names the slides to put on them. A page subset does that here.

## Node hosts

Nothing is on screen, so the page calls are the print plane's: the session's
viewer goes to it for each request, and back after (`onPages` in udoc-node's
`worker.ts`). Markdown, which opens pageless in a browser, has its pages here.

`pageCount`, `exportPageToBytes` and `exportToBytes` keep taking the setup as an
option, a deck's `layout` and a schedule's `paper`, as the CLI does `--layout`
and `--paper` and the server `?layout=` and `?paper=`. `slidesPerPage` joins them
with handouts. Requests to a server share one session, so
each has to carry its own, and its pages are those of the plane its setup prints.

A workbook's page calls are its first sheet's paper, so `udoc` and the server draw
the pages that sheet prints on, not its used area. Its PDF has every sheet's.

## What a host notices

- In Pageless view, `renderPage(0)` draws the one tall page, not the first
  printed page. A bitmap or PNG holds 65,535 pixels a side, so a long document
  rejects there: show its Pages, or export a PDF.
- In Notes Page and Slide Master views, the page calls draw those pages, not the
  slides.
- In a workbook, they draw the current sheet, not the first. In Node they draw the
  first sheet's paper, not its grid as one page.
- Printing from Pageless view, or a Markdown file as it opens, prints every page.

## Steps

1. **Built: the rule**, for every doc type, and `setPrintSetup`, with no option on
   a call in the browser. A deck prints its slides or its notes pages.
2. **Built: project's Page Layout view.**
3. **Built: a worksheet's paper plane**, and Node's workbooks on paper.
4. **Handouts.**

## Open

- **Search in Page Layout**, a schedule's and a worksheet's. Matches are placed on
  the table or the grid, and going to one switches to the plane it's on, so it
  shows Normal, as going to a worksheet's comment does. Staying in Page Layout
  needs the engine to place them on the sheets of paper.
