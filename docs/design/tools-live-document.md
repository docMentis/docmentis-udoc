# Tools Live Document

How udoc-tools answers on a live document: one whose parts load as they're
needed, whose layout composes on demand and again as fonts and pictures
arrive, and which others edit as the agent works. What each tool gives is in
[Tools Inspection](tools-inspection.md).

Status: proposed. Built so far: `version` on every answer, the settled
layout and `substitutions`, in render_slides and in get_structure in a Word
document.

## The rule

Every answer is complete, settled, and of one version of the document. The
agent never handles a provisional state: it can't tell one from a final one,
and acting on one is how it gets a page, a fit or a look wrong.

## Lazy loading

- A tool loads every part its answer needs and waits for them. "Not loaded" is
  never an answer.
- A part that fails to load, missing or corrupt, is a fact about its item: the
  slide or the sheet says it couldn't be read, and why, and the rest of the
  answer comes back.
- A tool's description states its cost: that it reads every slide, or lays out
  the document up to the page it's asked for. The agent picks narrow reads from
  that.

## Settled layout

A layout read or a rendering depends on its pages being composed, and on every
font and picture those pages ask for.

- It waits until those pages are settled: composed, with each font and picture
  they ask for arrived or known to be missing.
- In a flow document, a Word document or a sheet's printed pages, a page's
  facts need every page before it, so the tool lays out to there.
- A font known to be missing is a fact the answer gives:
  `substitutions: [{ "font": "Brand Sans", "with": "Arial", "sameMetrics": false }]`.
  A box's fit measured in Arial isn't its fit in Brand Sans, and the agent
  must know which one it got. `sameMetrics` says the stand-in is made to the
  font's measure, as Carlito is to Calibri's, so the fit is the font's.
- The host waits for the fonts: udoc-tools gives a tool `settle`, which the
  host fulfills from its font pump. In the browser the call steps aside on
  the worker while it waits, so a scroll or a keystroke never waits behind a
  download.
- Past a time limit, the tool fails with `layout_not_ready`, naming what it's
  waiting for, so the agent can call it again. It never gives a partial answer.
- The engine composes the tools' layout ahead in the background from the
  moment the document opens, so a settled page is mostly there when a tool
  asks for it, a whole Word document's for get_structure among them.

## The agent's own layout

What the agent measures is the document's, not the person's view.

- The tools read a layout of their own, apart from every viewer's, at the
  document's own settings: as it prints.
- Nothing about a view changes it: zoom, formatting marks, a sheet in Normal or
  Page Layout view, the notes pane's width, how tracked changes show.
- That holds in shared mode too. The agent shares the person's selection and
  what's in view, which get_editor_state gives, not their view's settings.
- Where a viewer's settings match the document's, the engine can share its
  composed pages with the tools' layout.

## One version

- Every answer carries `version`, a short token for the state of the document
  it reflects: the engine's frontier, the last edit of each line of edits in
  it, such as `86656d29297f1ebb.3`.
- An answer is put together after all its waiting, from one state: never half
  from before an edit and half from after it.
- Every item has its id, which stays the same as others edit, and its number as
  people see it now: slide 4, page 12, `B7`. The agent edits by id and talks to
  the person by number.
- Ids go to the agent as the engine has them, with no aliases. They're
  short already: `0-f8` for what the file brought, some 19 characters for
  what an edit made. A layer of aliases would cost more than it saves.

## Others' edits

- **what_changed** takes a version and lists what changed since: the slides,
  shapes, text ranges, cells and sheets, and who changed each. The agent reads
  again what it's working on when that changed, rather than the whole
  document.
- An edit takes `basedOn`, the version its target was read at, beside the
  quote it takes today. An edit whose target changed since is refused, naming
  what changed. One whose target didn't change goes through, even where others
  changed the document elsewhere.
- An edit's result gives the new version and the settled layout of what it
  touched: whether the shape's text still fits, the page the paragraph is on
  now. That checks an edit without another call.

## What it costs

- **Waiting.** A read of page 200 of a Word document lays out the 200 pages
  before it, and a first read waits for fonts to download. Composing ahead
  hides most of it.
- **A second layout.** The tools' layout composes only what tools ask for, in
  memory beside the viewers', except where the two share pages.
- **Edits.** An edit's result waits for its layout to settle.

## What the engine provides

- A settle call: compose these pages of the tools' layout and wait for every
  font and picture they ask for, up to a time limit, giving the substitutions.
- A layout apart from every viewer's, at the document's own settings.
- A version token for the state a read sees, and what changed between two
  versions, by object and by author.
- A check that an edit's target is unchanged since a version.

## Open questions

- **Tracked changes in the tools' layout.** Word lays a document out
  differently with markup shown and without, and pages move between the two.
  Which one the tools' layout shows decides which pages the agent reports.
- **The time limit**, and whether a long document's first get_structure should
  start laying out before the agent asks for it.
- **what_changed's grain in a long text**: the paragraph, or the range.
- **Missing or slow.** Whether the answer tells a font the host can't fetch
  at all apart from one that's slow to arrive.
