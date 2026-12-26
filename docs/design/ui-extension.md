# UI Extension

udoc-editor reaches the shell through one object, `UIExtension`
(`extension.ts`), handed to `createAs`; udoc-viewer hands none, so what the
shell does on its own is all a viewer does. Each member exists for a piece of
edit mode: its mode and its tab strips, the page controls and the mode switch,
the formatting marks, a deck's Slide tab, an image's Image tab, a PDF's Page tab, the Text,
Shape and Object tabs' tools, the context menu and the clipboard, the ruler, shape placement,
the rotation and geometry grips, a word document's drawing drags, and the
Search panel's Replace.

## What the shell lends

The shell mounts the extension once its own chrome is built, lending it a
`UIShellHost`: its root, the toolbar's mode slot, its store and worker client,
`commit` for an edit, `hold` for the busy hold, whether the selection holds
annotations, its own delete and typing verbs, following a text link as a click
does, the canvas's hidden text input
the clipboard events fire on, the page overlays, the hovered page and the
selection's keep-out. It lays the extension's `styles` after its own sheet.

The extension's own state rides the shell's store as `UIState.extension`,
starting from its `initialState`, so its controls re-render as the shell's do,
and a command's predicates read it from `CommandContext.extension`. Its words
are udoc-ui's packs with its own laid over each, built from the same `locale`
and `translations`: udoc-ui's `createI18n` takes the packs of the message set
it speaks, and the extension hands the shell its `messages`, so the shell names
its tabs and commands too.

## What the shell asks

Where the extension decides in the shell's place, the shell asks it:

- `spacing` — the page spacing its page chrome needs, or none for the shell's.
- `keydown` — its own keys.
- `menuAction` — a menu row whose action is the extension's own
  (`{ kind: "extension" }`), as the Arrange and paragraph menus' rows are.
- `contextMenu` — a right-click in edit mode, once the canvas has settled the
  selection it acts on.
- `guideBand` — a band the canvas reserves around the pages and the extension
  draws, with controls of its own in a layer over each strip and what they
  draw across the pages in one over the content pane, as edit mode's ruler is
  with its margin edges, indent markers and tab stops, and a drag's guide line.
- `placedShape` / `placePreview` / `place` — a place tool of the extension's
  (`{ kind: "extension", tool }`) is dragged out as the shape `placedShape`
  names and handed to `place` on release, as a PDF's Text Box and Shapes are.
  `placePreview` draws the shape as it will land, half transparent, latest-wins
  as the pointer moves; a tool it doesn't draw, as a text box, is sketched.
- `selectionChrome` — chrome of its own on the selection, beside the shell's
  resize handles: edit mode's rotation and geometry grips.
- `pressCanvas` / `canvasCursor` — a select-pointer press offered ahead of the
  canvas's own routing, returning the `CanvasGesture` the extension runs on
  the captured pointer, and the resting cursor over its chrome.
- `pressSelection` — a plain press on the selection's body, off any text in
  it, offered ahead of the canvas's move or text gesture: edit mode's drag of a
  word document's drawing, through its text or across the page.
- `doubleClickText` — a double-click on text, once it has selected the word
  under it, or the equation: edit mode opens an equation in its dialog.
- `slideShowLoop` / `setSlideShowLoop` — whether the open deck's slide show loops,
  which Set Up Presentation asks about where the extension can change it, and the
  answer to write.
- `replacesSearchMatches` / `replaceSearchMatches` — whether the Search panel
  shows its Replace row, which it asks in a mode other than view with no
  checkpoint open, and the replacement typed over the matches its Replace and
  Replace All hand it, one undo step. The shell waits for a search an edit
  set off to finish first, so the matches are the document's as it is; the
  extension replaces back to front in one worker message, which an undo
  group, the engine's, makes one step.

## Modes

The shell knows view mode alone. The extension adds one mode of its own —
`mode`, its `id` and the `feature` a session needs to be in it — and says which
the shell opens in (`initialMode`); in any mode but view the canvas edits the
document's objects. Which modes a host allows, the switch between them and
`setMode` are the editor's.

## Tab strips and commands

A doc type's profile carries the strip view mode shows, and `tabs(docType)` the
one edit mode does, so the reducer, the ribbon and the toolbar read a mode's
strip through one source. A tab names its commands by id, looked up in the
shell's catalog and then in the extension's `commands`:

- a `toggle` command mirrors a setting of the extension's and presses it, as
  Show Formatting Marks does;
- an `action` command runs the extension's own code, as New Slide does;
- an `armPicker` carries the options its picker offers, as a PDF's Page ▸ Shapes
  and Annotate ▸ Stamp do;
- a `gallery` carries a panel of icon cells, each pressing with its tool and
  arming nothing, as Change Shape does;
- a `control` command builds a ribbon control of the extension's — the font
  picker, the size field, the character toggles, the list split buttons, the
  color dropdowns — which the ribbon places, syncs on each render, closes and
  destroys; `cluster` bunches it with its neighbours as the shell's toggles
  and color dropdowns bunch.

A strip opens folded, its tabs alone showing, unless a tab's `opensOnEntry` has it
open on that tab, as a PDF's Page tab and a word document's Text tab do. A tab's `opensFor` names the
selection it is for, and the reducer opens the first tab of the strip that
holds for a selection as the selection becomes one — a caret in text the Text
tab, a picked shape the Shape tab — and leaves the tab where it is while the
selection stays that kind, so a caret moving never takes back a tab picked
since. A `staysOpen` tab keeps the ribbon over a selection it holds for, ahead
of the tabs before it: the Table tab, where a caret in a cell would otherwise
open Text. A `contextual` tab shows only the commands the selection can take, as
an image's Image tab trades its page commands for crop mode's controls.

A `menu` tab isn't on the strip: the toolbar shows it as a dropdown of its
commands — View, whose settings are of how the window shows the document, at its
left, between the side-panel button and the page and zoom controls docked there,
and Present, the ways to start the show, on its right, before Search.
`tabMenuItems` makes the commands the rows: a group with a heading in
`ROW_HEADINGS` (Views, Scrolling, Page Layout, Rotate) one row of segments under
it, the rows' segments lined up in one column, another toggle a switch, an
action a row and any other menu its rows in place. A schedule's View tab is
`tabless` instead: its views, columns and timescale are changed as the schedule
is read, so its tools always show under the toolbar, with no tab to fold them.

## Worker

Each product serves its own render worker: udoc-ui's engine worker is a
library, and udoc-editor's entry adds edit mode's request handlers to it, sent
through `EditClient` — so a viewer's worker carries no edit request. See
[UI Editor](ui-editor.md#threading-wasm-owns-the-session-in-a-worker).
