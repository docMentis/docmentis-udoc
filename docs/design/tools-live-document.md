# Tools Live Document

How udoc-tools answers on a live document: one whose parts load as they're
needed, whose layout composes on demand and again as fonts and pictures
arrive, and which others edit as the agent works. What each tool gives is in
[Tools Inspection](tools-inspection.md).

Status: proposed. Built so far: `version` on every answer, the settled
layout and `substitutions`, in the render tools, read_slides, in a Word
document get_structure and read_text's read of the body, and in what an edit
of text, a table or shapes answers with. An edit of slides, and undo and redo,
don't give their layout yet. what_changed and `basedOn` are deferred, as
[Others' edits](#others-edits) tells.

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
  An edit's says the edit is made, so the agent reads what it changed rather
  than make it again.
- The engine composes the layout ahead in the background from the moment
  the document opens, so a settled page is mostly there when a tool asks for
  it, a whole Word document's for get_structure among them.

## The layout the tools read

A session has one layout, the viewer's, and the tools read it in both modes.

- A read names the plane and the page it reads, as an export does, or the
  sheet a range is on, and lays them out where they aren't. That moves no
  view: render_range renders a sheet no one shows, and the view stays where
  it was.
- A view's settings are the layout's, so the tools see what they set: a sheet
  in Page Layout view renders on its printed pages, a deck in Notes Page view as
  its notes pages, and a Word document's pages are those of the view it shows in,
  one page in Pageless view. An export leaves formatting marks out,
  as a print does.
- Where a tool needs the view itself, it drives the viewer. In shared mode
  that's the person's, the two at one keyboard and mouse: the agent moving to
  a sheet or a page is how they work together, and get_editor_state says
  where the view is. In dedicated mode the viewer is the agent's own, and
  nothing it does there reaches the person's.

## One version

- Every answer carries `version`, a short token for the state of the document
  it reflects: the engine's frontier, the last edit of each line of edits in
  it, such as `86656d29297f1ebb.3`.
- An answer is put together after all its waiting, from one state: never half
  from before an edit and half from after it.
- Every item has its id, which stays the same as others edit, and its number as
  people see it now: slide 4, page 12, `B7`. The agent edits by id and talks to
  the person by number. A slide's is its place in the deck, counted from 1, and
  get_structure says so where people see another: a deck may number its first
  slide 5.
- Ids go to the agent as the engine has them, with no aliases. They're
  short already: `0-f8` for what the file brought, some 19 characters for
  what an edit made. A layer of aliases would cost more than it saves.

## Others' edits

The agent keeps current by reading again what it's about to change, not by
asking what changed:

- Every read gives the document as it is now, and the agent reads what it
  changes just before it changes it, a slide or a range at a time.
- Ids stay the same as others edit, so an edit by id reaches its target
  wherever others moved it.
- A text edit takes `quote`, found again where others' edits moved it, and
  refused as `stale` where it changed: a check of the content, which is what
  the agent read.
- What others are working on now is their selection, which get_editor_state
  gives.
- An edit's result gives the new version and the settled layout of what it
  touched: whether the shape's text still fits, the page the paragraph is on
  now, read as the read tools read it ([Tools Reads](tools-reads.md#edits)).
  That checks an edit without another call.

An edit of anything but text has no check yet: a cell set by number moves
with an inserted row. That's closed the way text is, with a quote of the
cell's text (the open question in [Tools Selection](tools-selection.md)), not
with versions.

### Deferred: what_changed and basedOn

what_changed was to list what changed since a version, and who changed each;
`basedOn`, on every edit, to refuse one whose target changed since the version
it was read at. Neither earns its cost yet:

- Who changed something decides nothing the agent does.
- Reading again what it acts on costs the agent a narrow read, and spares an
  engine read in every doc type.
- `basedOn` adds a parameter to every edit tool and asks the model to keep
  versions, bookkeeping models do poorly. Two people changing one shape at
  once is collaboration the CRDT merges, for an agent as for a person.
- The engine records no author. A change carries its peer's id, and a name
  lives in presence only while its peer is connected. In shared mode the agent
  and the person edit through one session, as one peer.

They come back when agents are seen acting on stale reads, in the `stale`
refusals and the edits over others' work the demo's AI panel shows. The
engine has what they'd need: its log names the containers each peer's edits
touched between two versions, which lead to model ids as the diff decode
routes a peer's edit, and its diff between two versions says what is
different, an edit that was undone being no change.

## What it costs

- **Waiting.** A read of page 200 of a Word document lays out the 200 pages
  before it, and a first read waits for fonts to download. Composing ahead
  hides most of it.
- **Edits.** An edit's result waits for its layout to settle.

## What the engine provides

- A settle call: compose these pages and wait for every font and picture
  they ask for, up to a time limit, giving the substitutions.
- A range's place measured on its own sheet, shown or not: cellRects.
- A version token for the state a read sees: the frontier.

## Open questions

- **Tracked changes.** Word lays a document out differently with markup
  shown and without, and pages move between the two. The tools report the
  pages as the view shows them; whether an answer should say which it is
  stays open.
- **The time limit**, and whether a long document's first get_structure should
  start laying out before the agent asks for it.
- **Missing or slow.** Whether the answer tells a font the host can't fetch
  at all apart from one that's slow to arrive.
