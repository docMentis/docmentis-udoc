# Gaps

What building shockwave found the udoc packages lacking, or doing other than
it needed, through their public API: one entry each, with what was needed,
what the API offers, and the workaround, if any. An entry stays once it's
fixed, and then says which commit fixed it.

## udoc-server is driven only over HTTP

**Needed.** The backend records an asset for each document it imports, under
the id udoc-server mints, so it imports the upload itself, then records it;
and it deletes a file's document when the file is deleted.

**Offered.** `createUDocServer` answers requests; importing is its
`POST /documents` route, and deleting its `DELETE /documents/:id`, with
nothing an embedder calls in its own process. Its `DocumentStore` is public,
so an embedder could import by hand, opening the upload with `UDocNode` and
putting its package in the store, but that copies the route: its refusal of
a package, its password, the form of its ids. And deleting from the store
alone leaves the server's open session and collaboration on the document.

**Workaround.** The backend asks its own `/udoc/documents` routes, over
loopback, with a per-process token its gate admits and the tenant it's for
(`server/udoc.ts`). It reads an upload's body once more and makes a second HTTP
round trip.

## Importing a small document takes over half a second

**Seen.** With the 0.8.15 engine, importing took 0.55 to 0.6 s a time on a
quiet machine, the same for a 60 KB PPTX, a 152 KB DOCX and a 583 KB PDF: a
cost of the import itself, not of the bytes. The backend's own work beside it
is one database insert. Why isn't looked into yet: the import opens the
upload, a session that asks for a permit, and saves it as a checkpoint.
Before, with an earlier engine, it was about 2.5 s.

## A workbook's first page is all of its first sheet

**Needed.** A thumbnail of each file in the library's grid: its first page,
as an image.

**Offered.** udoc-server's `GET /documents/:id/layout/pages/0.png` renders
page 0, and a workbook's page 0 is the whole of its first sheet: a sample
schedule's is 1.47 million points wide, so its PNG is refused, "output width
736527 exceeds u16", and its SVG is 58 MB. The print pages
`layout/pages.pdf` exports aren't rendered one at a time, and no route
renders a part of a page.

**Workaround.** A workbook is kept as having no thumbnail, and its card
shows its type's badge.

## A page's image is rendered again on each request

**Needed.** A file's thumbnail, shown at once each time the grid shows the
file.

**Offered.** udoc-server renders a page's image on each request, and answers
with no `Cache-Control`, `ETag` or `Last-Modified`, so a browser asks again
each time. The first answer for a document took 0.8 to 1.3 s, which opens it;
later ones, while udoc-server kept it open, 5 to 25 ms.

**Workaround.** The backend renders each page of each version once, as it's
uploaded or saved; keeps them in its database; and serves each from
`/api/thumbnails/:assetId/:number/:page`, for a browser to keep, asking each time
that it may still read it (`server/routes/thumbnails.ts`).

## A page at an IPv6 address can't verify free usage

**Needed.** The viewer opening a document on a page served at an IPv6
address, as `http://[::1]:5290`, an instance tested beside another whose
cookies, at `localhost`, it mustn't touch.

**Offered.** The browser packages send the page's `window.location.hostname`
as its domain (udoc-ui's `sessionConfigOf`), which keeps an IPv6 address's
brackets, `[::1]`; the permit comes back issued for `::1`, without them; and
the engine compared the two as they were, so every open there failed: "Cannot
verify free usage: permit issued for '::1', not '[::1]'". A page at a host
name opened as it should.

**Workaround.** None needed since the engine's `dc84f673d`, which compares a
page's host without its brackets. Before it, a second instance was tested at
`shockwave.localhost` instead, a name, whose cookies are its own too.

## A background changed on the fly isn't painted until the theme changes

**Needed.** The viewer's background changed while it's open, the preview in
the brand settings showing it as it's chosen.

**Offered.** The engine paints the background around the pages, and the
viewer hands it `--udoc-canvas-background` only as it applies a theme, when
it opens and when its theme changes. The toolbar's and the primary's colors,
which the browser paints, show at once; the background stays as it was.

**Workaround.** When the background changes, `DocumentViewer` sets the
viewer's theme to one that looks the same, the system's or the one the
system shows, and its own again, a microtask apart, so that it hands the
engine the background again.

## Nothing says a client's edits have reached the server

**Needed.** A version that holds every edit made before it was saved.

**Offered.** The editor sends an edit as it's made, over its collaboration
socket, with nothing to wait on: no call or event says the server has merged
it, and `requestRemoteCheckpoint` doesn't wait for it either. A checkpoint taken
just after an edit may be taken before that edit lands.

**Workaround.** Saving a version goes through a dialog, which takes longer than
an edit takes to arrive, and is refused while the editor isn't joined. On a slow
enough connection, an edit made just before saving could still land in the next
version.

## Drawing markup is a PDF's alone

**Needed.** A reviewer marking up what they're reviewing, whatever its format:
most of what's reviewed here is decks and word documents.

**Offered.** The viewer writes a Word, Excel or PowerPoint document's comment
threads, on its text, a shape, a slide or a cell, as it writes a PDF's, in this
checkout's packages, not yet released. But the Annotate tab, which draws a
highlight, ink or a shape over the page, and `addPageAnnotation` work on a PDF
alone.

**Workaround.** A reviewer comments on a deck, a word document or a workbook,
and draws only on a PDF.

## Only the browser keeps a reviewer out of edit mode

**Needed.** A reviewer who suggests changes and comments, and changes nothing
outright: in a Word document, each of their edits a tracked change under their
name.

**Offered.** The editor's `allowedModes`, `["review", "view"]`, leaves edit mode
out, so its toolbar records each edit a reviewer makes as a tracked change. But
that's the browser's choice. udoc-server's collaboration takes whatever edit a
client joined to it sends, and neither it nor a gate in front of it can tell a
tracked change or a comment from any other edit, as a merge can't either
([Node Branches](../../docs/design/node-branches.md)).

**Workaround.** The reviewer's editor allows review and view mode alone, and the
gate lets them write in the version's review branch alone, while it waits on them.
What they write reaches the working copy only when someone who edits the file
brings it in, having seen it there first (`web/src/FileWorkspace.tsx`).

## A new upload can't become a version of a document

**Needed.** A revised file, edited in PowerPoint on someone's own computer,
uploaded as the next version of the file it revises.

**Offered.** `POST /documents` always keeps an upload as a new document, with a
new id. A checkpoint is only ever of the session's own edits, so no route adds
an upload to a document's line of checkpoints.

**Workaround.** None yet: a file is revised in the editor.

## A checkpoint's pages have no images

**Needed.** A thumbnail of each version, and a card that flips through the pages
of the version published.

**Offered.** `layout/pages/:index` renders the document as it is now, and has no
form for a checkpoint. A checkpoint opens in the viewer, and copies through
`file.:format`, but its pages can't be asked for as images.

**Workaround.** Saving a version renders each of its pages as they are then, and
keeps them as that version's thumbnails, so every card flips through its own
version's pages, a published one's too. An edit someone makes between the
checkpoint and the rendering shows in them. Every version keeps an image of each
of its pages, and saving one waits for them all to render.

## A document can't be copied

**Needed.** A deal room's own copy of a version the library published, to edit apart
from it, with the same pages.

**Offered.** udoc-server has no route that copies a document or forks a checkpoint.
`checkpoints/:version/file.udoc` answers a package, but `POST /documents` turns it down:
"a udoc package is not a document to import".

**Workaround.** The backend saves the checkpoint in its own format, through
`checkpoints/:version/file.:format`, and imports that; for a format udoc-server can't
save, it imports the original (`server/udoc.ts`). Each copy costs a save and an import,
each a session that asks for a permit. Measured once, through the upload route, whose
import then also rendered a first page: a 19 KB word document took 0.5 s to save and 1.5 s to
import, and an 82 MB deck 0.7 s and 3.9 s. The copy has no history of its own, and the
bytes kept aren't the upload's.

## Coming back past a cut fails on a page both sides first edited

**Needed.** A reviewer's comments, made in a branch of the version submitted,
merged into the working copy however its log, or the branch's, was cut
meanwhile. And an editor left open across a cut coming back with what it
hadn't sent.

**Offered.** After a cut, a page's first edit copies the page into the log,
under ids every editor on that cut writes alike, so two first edits there
are one. Made on two different cuts, one page's copies have those ids with
other dependencies, and `catchUp` refused a log holding the other one,
`malformed`, "Every op id should be unique", before it moved the editor's own
edits onto that log, which would copy the page again. So a merge failed with
`422` when the reviewer first edited a slide after the branch's log was cut,
and the working copy's editors first edited it on theirs. With no branch at
all, an editor behind a cut, holding an unsent first edit on a slide, couldn't
come back once someone had first edited that slide on the cut log. Seen on a
deck, with the engine built from its checkout on 2026-11-12. The Word
document, workbook and PDF runs of `npm run e2e -- branches` didn't meet it,
since there the two sides never first edited one page on two cuts.

**Workaround.** None needed since the engine's `623a35f98`: `catchUp` takes
the log's copy of such a page in place of the editor's own, then moves the
editor's edits onto it. `npm run e2e -- branches` merges the deck whichever
logs are cut.

## What only a deleted PDF page used is kept by some saves and not others

**Needed.** One document, whichever session saves it: a reviewer's note on a
page the working copy deleted meanwhile, merged, and the document then
comparing equal however it is opened or saved.

**Offered.** Sessions disagreed about the parts only a deleted page used. An
editor that deleted the page saved without its image, while the server's save
of the same document kept it. A note added to the page while another editor
deleted it was kept by the server's save of the whole document, but left out of
a fresh open and of a checkpoint opened on its own. Seen with two live editors
and no branch or cut, so it wasn't theirs.

**Workaround.** None needed since the engine's `b6cce3636`: a PDF's save writes
only the parts the document reaches, so every save leaves out what only a
deleted page used. `npm run e2e -- branches` puts a note on a page the working
copy deletes, and the document compares equal however it's opened.

## A comment on what was deleted lands differently in each format

**Needed.** A reviewer's comment whose place the working copy deleted
meanwhile, shown to whoever picks the comments up.

**Offered.** Each format keeps such a comment its own way, as it does between
two live editors. A Word comment stays where its text was, its range empty. A
deck's goes on naming the shape it was on, which is gone. A workbook's model
keeps it, but a workbook saved from it leaves it out. A PDF note is on no page,
and every save leaves it out (above). What the Comments panel shows for the deck's
and the workbook's isn't looked into yet.

**Workaround.** None yet.

## A buyer can read a deck's notes and hidden slides

**Needed.** A deck shown to a buyer as its slides, so that what a seller wrote for
themselves in its speaker notes, and slides they hid, stay theirs.

**Offered.** A viewer shows a package as it is. A deck's notes show in the View tab's
Notes and at the notes panel's edge, which a reader drags open, and a hidden slide
shows among the others, in a deck of three with one hidden, as the second of three.
No option leaves either out: `showToolbar: false` would take the tab away, not the
panel's edge. And the package the browser reads holds them, whatever the viewer shows.

**Workaround.** None. A file goes on a frontstage with whatever its deck holds, so it's
on whoever prepares it to clear them first. What's needed is a copy of a version with
them left out.

## A slide show doesn't say which slide it's on

**Needed.** How long a buyer spends on each slide, in a slide show as out of one.

**Offered.** `slideShow:changed` says when a show starts and ends. `currentPage:changed`
doesn't fire during one, and fires once as it ends, for the page it ended on, so a
show through six slides reads as time on its first.

**Workaround.** Time in a slide show isn't counted on any page: it would be counted on
the wrong one.

## A rounded clip around the editor shows old frames among new ones

**Needed.** The editor in a card with rounded corners, clipped to them.

**Offered.** With `overflow: hidden` and a `border-radius` on an element around
the editor, Chrome on a Mac showed old and new frames in turn for a few seconds
after the selection changed, in step with the caret's blink: a click on other
text showed the caret there, then the previous selection again, then the caret;
the ruler's markers went back and forth with it. The page's elements and the
engine's reports held the right values throughout, and the same steps showed
nothing while Chrome's screencast was running. A square clip, or a caret that
didn't blink, showed none of it. The caret blinked by opacity, with a backdrop
filter.

**Workaround.** None needed here: udoc-ui's caret now blinks by visibility, which
this checkout's packages have and the next release will bring.

## A viewer in a form submits it

**Needed.** The upload dialog's preview, a viewer on the file, beside the
fields that name it.

**Offered.** The viewer's buttons have no `type`, so in a form each is a
submit button: going to a page, zooming or choosing a tool submits it, as
Enter in its page or zoom number does.

**Workaround.** The dialog's form holds its fields alone, the preview beside
it.

## A viewer's skip link shows outside it until something clips it

**Needed.** A viewer in a dialog, with nothing above it hidden.

**Offered.** The viewer's "Skip to document" link waits 100 pixels above
the viewer until it's focused, hidden only when something around the viewer
clips it; over a dialog's scrim, it shows.

**Workaround.** The upload dialog's preview clips its viewer, as the file's
page and the brand settings do theirs.

## An exported PDF carries its fonts whole

**Needed.** Larchmere's fact sheets and commentary as PDFs, made from the Word
documents the generator writes (`seed/generate/`), small enough to keep in the
repo and to send a buyer.

**Offered.** udoc-node's `exportToBytes("pdf")` embeds each font it uses whole,
not the glyphs the document uses: a two-page fact sheet came to 720 KB, nearly
all of it Carlito and Caladea, each embedded in full (`pdffonts` says embedded,
not subset), and the commentary, two pages with an italic too, to 1 MB.

**Workaround.** Word saves them as PDF instead, as Larchmere's marketing would,
embedding only the glyphs they use: 250 to 270 KB a fact sheet.

## A formula with no stored value shows empty

**Needed.** Larchmere's performance workbook, generated with openpyxl, its
figures formulas over the monthly returns, so that a reader can follow them.

**Offered.** A workbook's formula cell keeps its formula and the value it last
came to. openpyxl, like other libraries that write formulas, keeps no value,
and udoc-node renders such a cell empty: udoc doesn't work it out. Excel
calculates it on opening.

**Workaround.** The generator works out each formula's value itself and keeps
it beside the formula, as Excel does when it saves (`seed/generate/workbook.py`).

## A template is told from a plain document only by opening it

**Needed.** Personalize, in a deal room, lists the published decks and Word
documents that are templates, each with the sample data its author previews it
with.

**Offered.** udoc-server's `GET …/checkpoints/:version/automation` answers a
version's automation part, and so whether it's a template, but reads it in a
session of its own, which asks for a permit; nothing kept beside the version,
or in its description, says so.

**Workaround.** The backend reads each published version's automation once and
keeps it in memory, by document and checkpoint, since a checkpoint never
changes (`server/udoc.ts`). The first list after a start still opens a session
for each published deck and Word document in a collection.

## A preview's filled copy is kept like any document

**Needed.** A template's Preview, in the editor, on a copy the server fills
with its sample data, which only the author previewing reads, and which goes
when the preview does.

**Offered.** udoc-server's `POST …/instances` keeps the filled copy as a
document of its own, imported as an upload is, with nothing to say it's
temporary or whose it is: it stays until it's deleted. The editor deletes it
when the preview goes.

**Workaround.** The gate notes who made each document made through it, in
memory: that user alone reads it and deletes it (`server/udoc.ts`). A copy whose
preview never ended — its tab closed, or the backend stopped — stays in the
store.
