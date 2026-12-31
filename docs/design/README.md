# Design docs

Index of architecture & design documents for `docmentis-udoc`.
See [CLAUDE.md](../../CLAUDE.md#design-docs) for conventions.

The engine's own design — its core, doc types, facade and the wasm boundary
the packages here call through — is documented with the engine, not here.

## Topics

### UI

- [UI Editor](ui-editor.md) — the web UI's architecture: udoc-ui, the shared
  core the viewer and the editor are built on, neither reaching the other;
  the ported framework primitives (store/selectors/component), the
  fixed-canvas dirty-rect render model with synthetic scrolling, and the
  main-thread, worker-ready `DocumentEngine` seam.
- [UI Extension](ui-extension.md) — the one object udoc-editor adds edit mode
  through: what the shell lends it, what the shell asks it (its mode, tab
  strips and commands, ribbon controls, menu actions, context menu, guide band,
  place tools, selection chrome and canvas gestures), and its worker requests.
- [UI Extension Document](ui-extension-document.md) — a kind of document the
  engine doesn't read, which the viewer and the editor open view only: the
  `ExtensionDocument` a host registers (its `docType`, `formats`, `canOpen`
  and `open`), asked after the license gate and before the engine, the
  `<div>` it renders into, the `ExtensionDocumentViewer` an open hands back
  and the optional members that grow it; the built-in media document on
  Video.js 10, the web page document, and Canva and Google, which frame their
  own read-only pages; thumbnails in Node.
- [UI Thumbnail Panel](ui-thumbnail-panel.md) — the left-panel page/slide
  navigator: engine-raster previews over a new `render_page_to_rgba` wasm
  entry, the yield-gated render priority the autonomous viewport forces, the
  LRU bitmap cache, virtual scrolling, and the slide-navigator future.
- [UI Gantt Pane](ui-gantt-pane.md) — a schedule shown as its table in the
  canvas beside its Gantt, a second viewer on the Gantt's plane: the splitter,
  one vertical scroll shared through the store while each pane scrolls
  sideways on its own, Ctrl+wheel zooming the timescale about the pointer,
  where the Gantt opens, the dates it keeps, the column and timescale bands, its
  resources in a table that has the canvas to itself, the usage of both beside a
  grid of their hours of work, the resources' histogram, the network diagram, the
  calendar, and the View tab's Baseline.
- [UI Animation](ui-animation.md) — edit mode's Animation tab: a slide's
  transition and its options, its shapes' animations on the same band, and
  playing a choice once as it is made; a text's paragraphs one by one, and a
  click on a shape as the trigger.
- [UI Animation Panel](ui-animation-panel.md) — the slide's animations in the
  order they play, by the text of what they play on, with a bar of when; the
  fields that set it, the click numbers over the shapes, and the right-panel
  seam an extension offers it by.
- [UI Format Panel](ui-format-panel.md) — edit mode's panel for the fill, line,
  effects and 3-D of what is selected: its sections and their one pattern, changes made
  as they are picked with a drag one undo step, and several shapes that differ.
- [UI Motion Paths](ui-motion-paths.md) — the paths a slide's shapes move along, drawn
  over it: dragging one longer or another way, reversing it, and drawing one of your
  own.
- [UI Pages and Printing](ui-pages-and-printing.md) — which pages each
  call means: the page calls the plane on screen, `print` and a PDF the print
  plane; the view of a deck or a schedule a print names; the one print setup a
  document has, which picks a schedule's paper;
  a worksheet's two planes, its grid and its paper; the pages Node hosts take,
  project's Page Layout and its views, its tasks, its resources, the usage of both,
  the resources' histogram, the network diagram and the calendar, and what a host
  notices (**built**); and a deck's handouts (**designed**).
- [UI Background Work](ui-background-work.md) — how the engine worker fits
  compose-ahead, thumbnails, a workbook's other sheets and web fonts around the
  reader: a lane of requests ahead of prioritized background tasks, each handing
  out a slice at a time once no frame is pending and the reader's inputs have
  paused.
- [UI Controls](ui-controls.md) — the select, the stepper in a number's field, and
  where a menu opens from its button and the keys it has, one of each for the
  panels, the dialogs and the menus.
- [UI Color System](ui-color-system.md) — the chrome's neutral color roles
  (`--udoc-color-*`, M3 names, hand-set light/dark values, lighter is raised)
  and the component tokens over them (region fills, marks on the document),
  states as four opacities composed as fill + overlay, the engine read-back via
  a probe element, and host customization.

### Node

- [Node Hosts](node-hosts.md) — the engine outside a browser: `udoc-node` (the
  embeddable library), the `udoc` CLI and `udoc-server`, all on the one wasm build
  through the one `startSession` door; why wasm and not a native addon, one document
  per worker thread (the event loop, the trap that poisons an instance, the session
  that is already one document), what a Node host declares for licensing, and the
  server's two pieces — each document kept as its original and its udoc package,
  and a pool of sessions caching what is kept — that streaming and co-editing
  hang on.
- [Node Streaming](node-streaming.md) — a browser or a Node host opening a kept
  document part by part: the server's `package` routes (kinds as kebab-case plurals,
  blobs by content key, the edit log), what the server maps and the client fetches,
  and why versions wait.
- [Node Collaboration](node-collaboration.md) — clients editing a kept document
  together: the collaboration a pooled session held open, the edit log kept apart
  from the package and merged from the empty frontier, the WebSocket channel's
  join / patch / presence messages, a presence refreshed while joined and withdrawn
  on leaving, the close codes and which a client rejoins after, and why there is no
  REST fallback.
- [Node Log Cut](node-log-cut.md) — dropping the history before
  a checkpoint from a document's edit log, to bound what every open loads. A cut only
  when an idle session closes, apart from checkpoints; what the store keeps and the
  routes it adds; how an editor left open across a cut catches up; and its limits.
- [Node Branches](node-branches.md) — a kept document's branches and versions: `main`
  from the import, a branch started at any version and merged into another, versions
  numbered across the document; the routes, the store's layout and reads along a
  version's ancestry, a merge through cuts of either line, and why one moved merges no
  more.
- [Node Authorization](node-authorization.md) — `authorize`, the option by which
  udoc-server asks its host whether a request may do what it asks, and why not a gate
  in front; the access each route asks for, the typed answer, refused where the
  server doesn't wholly understand it, and how a refusal reaches a request and a
  collaboration; the command's, which keeps other sites' pages from writing; its
  limits; and, not built, what redaction by who is reading needs.

### Tools

- [Tools Selection](tools-selection.md) — what udoc-tools tells an agent is
  selected, which `get_editor_state` reports: each doc type's selection
  mirroring the engine's, variant for variant and level for level, with the
  text, table and shape levels shared; ids for what holds things and positions
  inside them, a human fact beside each id and the text selected at the
  innermost level; where it says less than the engine holds, and why; a
  selection as what the agent understands the person to mean, never how it
  points, which is by citation; the path above it giving the address the
  editing tools take; the defects in the flat report it replaced, and the order
  it lands in.
- [Tools Addresses](tools-addresses.md) — how the editing tools are told where
  to act: `at`, a path a step a level, each step one level of the command the
  tool runs, found in the one before, in the vocabulary the reads and a
  selection use, its order in the tool's schema; text at any depth reachable, a
  table in a cell or a text box in one; what the reads give, what it costs in
  tool definitions, measured, and why not the selection's own nested form;
  first steps for a Word document's body, header, footer and note, a section
  by its number, and every range a tool gives taken as given.
- [Tools Inspection](tools-inspection.md) — how an agent comes to understand
  a document: the model, the layout and the rendering, joined by id, read in
  the order it works (context, orient, locate, read, properties, geometry,
  see, keep current); each doc type's tools and the facets each gives;
  rendering whole pages, elements by id and rects of a page, with marks and
  grids; the verbs the names use; the order the tools land in, by what the
  agent can do once each does; and the reads of the layout the engine is to
  provide.
- [Tools Properties](tools-properties.md) — how the agent reads the
  properties the editing tools set: `read_text_properties` and
  `read_shape_properties` give the patch tools' fields, as they take them,
  each value in effect and whether it's set on the text or the shape itself;
  then `list_styles` and `read_sheet_cell_properties`.
- [Tools Animations](tools-animations.md) — how the agent reads and edits the
  transition each slide arrives by and the animations it plays: PowerPoint's
  names, which the editor's gallery shares, seconds, a tool per engine command,
  and each edit answered with the animations as they now play.
- [Tools Rendering](tools-rendering.md) — how the agent sees a part of a
  document by the ids and addresses the reads give: `render_shapes` and
  `render_text`, each cropped to what it paints or to the lines the range runs
  through, with a margin of what's beside it; their names, the engine's reads
  under them, and what waits: `alone`, `marks`, `grid` and a workbook's
  drawings.
- [Tools Tracked Changes](tools-tracked-changes.md) — how the agent suggests
  edits to a Word document as tracked changes under its name: recorded where
  a call asks (`track`) and always while the editor tracks changes, the tools
  Track Changes can't record refusing then; a replace writing only what
  differs, tracked or not; `list_revisions`, and `accept_revisions`
  and `reject_revisions` by a group's id, or all of them; and
  the one engine read it needs.
- [Tools Automation](tools-automation.md) — how the agent helps in each of
  a document's three states: in a plain document it suggests bindings as tags
  written with the text tools, checked by `list_bindings` and turned by
  `make_template` (refused while a tag is in a tracked change); in a template
  it edits them, `bind_text` and the row, slide and shape binds, the
  `rebind_` and `unbind_` tools and the option tools of each domain, named
  after their commands, and the sample data; in an instance it
  changes a bound value through its data and `apply_data`. The reads show
  binding places as `<bind>` markup; the `templates` guide; and the engine's
  tag parser, its one raw exposure.
- [Tools Reads](tools-reads.md) — how the reads give text, tables and shapes,
  the sub-domains the engine shares, alike in every doc type: a text as its
  `at` and its blocks, a paragraph's text read alike everywhere, a table's
  cells each a text, a shape what it is, then where it stands in its doc
  type's terms, then what it holds; what each read gave before, and what the
  ranges cost in room.
- [Tools Live Document](tools-live-document.md) — how the tools answer on a
  document that loads lazily, lays out on demand and is co-edited: every
  answer complete, settled and of one version; parts loaded and waited for; a
  layout settled with its fonts and pictures, or `layout_not_ready`, and the
  fonts substituted named; the session's one layout, read through the viewer
  in both modes; versions, and keeping current by reading again,
  `what_changed` and `basedOn` deferred.
- [Tools MCP](tools-mcp.md) — the tools to an agent outside docMentis:
  `@docmentis/udoc-mcp`, a stdio server and a mountable handler on udoc-node,
  with its MCP App in the same package; a fixed list of eleven tools, as MCP's
  2026-07-28 revision asks, through which a document's own are named, described
  and run by its handle; the host tools and what they refuse to do to a
  person's files, the briefing and the results; the udoc-server it imports
  each document to, whose package the agent and the person both open and edit
  together, and when each takes in the other's edits; proposed, the same
  remotely.
- [Tools MCP App](tools-mcp-app.md) — the document shown in the chat as the
  agent works on it: the editor, joined to the document for the person to edit,
  save and download too, one view of a document at a time, which goes on in a
  chat come back to; a file's card in ChatGPT; the app-only tools it asks, a
  chunk at a time; what the person points at, told to the model; the pages as
  pictures first, and where the engine can't start; the sandboxes Claude
  Desktop, VS Code and ChatGPT were measured to give it, the one CSP
  declaration that works on all three, and which clients let a page reach a
  local server; its licensing, and udoc-ui's two fixes the probe found.
- [Tools MCP Link](tools-mcp-link.md) — the document in the person's browser,
  for a client that shows no apps: `show_document`'s link to the app's own page,
  served on loopback; what the agent does with it and how it learns what they
  point at; who can use the address, and for how long.
- [Tools MCP Kept Documents](tools-mcp-kept-documents.md) — what outlasts the
  server on a person's computer: the package of each document they were shown,
  with every edit, saved or not, where, and for how long; a document opened
  again under its handle, for a view in an older chat and for the agent; its
  being open in one copy of the server at a time; what isn't kept.

### Examples

- [Examples Shockwave](examples-shockwave.md) — the sales enablement app in
  `examples/shockwave/`, with an imaginary asset manager, Larchmere, as its
  tenant: a showcase of the packages doing a real job, and dogfooding them
  through their public API alone, each gap logged; what a sales enablement
  platform has to provide, where docMentis fits and what makes it unique
  there; the app's sections, content moving from the Library through
  Collections to Deal Rooms and a buyer, and who sees which; a React frontend
  and a Fastify backend embedding udoc-server behind a tenant gate, SQLite
  keeping the app's own data; the narrator beside it,
  guiding a visitor through each persona's steps and highlighting the
  technology behind what just happened, off moments the product announces;
  and run against this checkout's packages by `file:` links.

### Release

- [Releasing](releasing.md) — the published packages at one version, released
  together on the major and minor of the engine they pin, with a patch of their
  own; `npm run release` tagging a release and the Release workflow publishing
  it, from CI only, as a linked engine checkout may not be the engine pinned;
  and the placeholder and trusted publisher a new package needs first.
