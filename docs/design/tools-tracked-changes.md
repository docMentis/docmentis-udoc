# Tools Tracked Changes

How the agent suggests edits to a Word document as tracked changes, for the
person to accept or reject, and how it lists and settles them when asked.

The tools call them revisions, as the engine does (`trackRevisions`,
AcceptRevisions): `list_revisions`, `accept_revisions` and the like,
get_editor_state's `trackRevisions` and get_structure's `revisions` count.
Their descriptions say both words, revision and tracked change, as people
say the second.

Status: built.

## Why

read_text shows a document's tracked changes as `<ins>` and `<del>`, but no
tool makes one or settles one. People ask for exactly that: "suggest edits",
"redline this contract", "tighten it, but let me approve each change",
"accept Dana's changes", "drop your suggestion about the date".

The tools also break Track Changes today. They build their commands without a
`revision`, so with the person's editor in `review` mode, the agent's edits
land as plain edits. That's the one thing review mode promises won't happen.

## What the engine has

All of it is built (the engine's Wordprocessing Revisions):

- **Recording.** Each command Track Changes can record takes
  `revision: { author, date }` and makes its records from it:
  `replaceText`, the character and paragraph property commands,
  `applyParagraphStyle`, `indentParagraphs`, `insertRows`, `deleteRows`, the
  row, cell and table property commands, and those in a cell's or a text box's
  text. Its rules are Word's. Deleting your own insertion removes it outright,
  deleting someone else's nests a deletion in it, and typing beside your own
  insertion in the same minute extends it.
- **What a command carries is what it records.** The editor's flag
  (`setTrackRevisions`, which `review` mode sets) only fills the `revision` of
  the editor's own selection edits. The tools run commands, so the tools
  decide.
- **Where it landed.** `execute` answers a `replaceText` with
  `textReplaced { inserted, struck, deleted }`. A tracked replace strikes the
  range and puts the new text after it.
- **Listing and settling.** `wordprocessing.revisions()` lists the changes
  the way Word's Reviewing pane groups them, each group with its record
  `ids`. It covers each section's body, its tables and its text boxes, which
  are exactly what the editing tools reach. `acceptRevisions` and
  `rejectRevisions` settle records by id, and `acceptAllRevisions` and
  `rejectAllRevisions` settle all of them.

## When an edit is tracked

- **While the editor tracks changes, every edit is tracked.** The tools read
  the session's flag. In shared mode, that flag is the person's Track
  Changes: two people at one keyboard, so neither can type around it. In
  dedicated mode, it's the agent's own editor's flag, which the host sets. A
  host that lets the agent only suggest turns it on there.
- **Otherwise the agent chooses per call.** Each Word editing tool that can
  record takes `track: true`: "suggest this edit as a tracked change, rather
  than make it". This leaves the person's mode alone. A tool that switched
  Track Changes on would, in shared mode, start recording the person's own
  typing behind an editor whose mode (owned by the editor's JS) still says
  `edit`. It would also stay on if the agent's session ended.
- **The answer says so.** An edit that was recorded answers `tracked: true`,
  whether `track` asked for it or the editor did. Its text, as read_text gives
  it, shows the agent's change as `<ins by="Claude">` and
  `<del by="Claude">`.
- **Signed as the agent.** The author is `agentName`, `AI` where the host
  gives none, as a comment is signed. That lets the person tell suggestions
  apart and reject all of one author's. The engine's "own" rule is by author,
  so the agent revises its own suggestion outright and never removes the
  person's insertion. The date is the minute, local time with its offset, as
  the editor dates its own records.

## Which tools record

| Tool                                                                                             | Records                                              |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| insert_text, replace_text, delete_text, find_and_replace_text                                    | `w:ins`, `w:del`                                     |
| patch_character_properties, clear_character_properties                                           | `w:rPrChange`                                        |
| patch_paragraph_properties, clear_paragraph_properties, indent_paragraphs, apply_paragraph_style | `w:pPrChange`                                        |
| insert_table_rows, delete_table_rows                                                             | `w:trPr/w:ins`, `w:trPr/w:del`, with the cells' text |
| set_table_cells                                                                                  | `w:ins`, `w:del` in each cell's text                 |
| patch_table_cell_character_properties, patch_table_cell_paragraph_properties                     | `w:rPrChange`, `w:pPrChange`                         |
| delete_shapes                                                                                    | `w:del` around the drawing's place in the text       |

- **The text tools are defined once** for presentations and Word documents.
  `track` is in Word's alone, as `style` is: a presentation has no tracked
  changes.
- **What Track Changes can't record isn't tracked silently.** These tools are
  insert_table_columns, delete_table_columns, set_shape_fill, set_shape_line,
  set_shape_geometry, set_shape_hidden and
  patch_shape_text_body_properties. DrawingML has no
  record, and Word's record of a column leaves the column on a reject. They
  take no `track`. While the editor tracks changes, each refuses with
  `untrackable` before changing anything, naming the command it can't
  record, just as the editor doesn't offer them in `review` mode.
- **Comments, undo and redo** are unchanged. A comment isn't a tracked change,
  and undoing a tracked edit takes its records with it.

## A replace writes what differs

A tracked "type over" strikes the whole range and inserts the whole new text.
The agent rewrites a paragraph at a time (replace_text's description tells it
to, with its quote), so the person would review a struck paragraph beside a
new one, one change to take or leave whole.

So replace_text, find_and_replace_text, set_table_cells and a rewrite of a
whole text write only what differs:

- **Tokens, then a diff.** The tools compare the range's text as it reads
  (what the quote is checked against, a tracked deletion reading as nothing)
  with the new text, as tokens. A token is a word, a character of a script
  written without spaces (Chinese, Japanese, Thai), or any other single
  character: a space, a punctuation mark, a paragraph's end. Each stretch
  that differs becomes one `replaceText`, and two that only spaces and
  punctuation part are one, so a rewritten phrase reads as one change. They
  run last first, so the offsets before each one hold. The final text is
  exactly what the tool was given.
- **Unchanged text stays as it is**, its runs and all they hold: its format,
  links, comment ranges, bookmarks and fields. A field whose result changes
  is changed whole, and a table or a drawing goes where text is written
  around it. New text takes the format where it lands, as typing there does,
  each new paragraph that of the paragraph in its place, the last the last's,
  as a rewrite of all of a text always took it. A paragraph's `style` is put
  on the paragraphs written, placed by where each replace landed.
- **One path, tracked or not, in every doc type.** An untracked replace keeps
  all of that too, and a collaborator's edit to text the replace leaves alone
  survives the merge, where typing over the range would take it. So
  replace_text stops being "as typing over it does" and becomes "as editing
  what changed does". Its `start` and `end` answer the stretch it changed,
  struck text included.

## list_revisions

Word's alone. It lists the revisions in a range of the body, `revisions`, in
reading order, as the Reviewing pane groups them: adjacent records of one
kind and author, a move whole, and a row's records as one.

- **Input**: `at`, `start` and `end`, as read_text takes them, all of the
  body where none is given; and `author`, to list one person's changes.
- **Each revision**: `{ id, kind, author, date, text, at, start, end }`.
    - `id` is its first record's id, which the settle tools take.
    - `kind` is the engine's, as it is: `insertion`, `deletion`, `move`,
      `formatting`, `paragraphFormatting`, `rowInsertion`, `rowDeletion`,
      `cellInsertion`, `cellDeletion`, `cellMerge`, `tableFormatting`,
      `tagInsertion`, `tagDeletion` (a binding place's or a content
      control's tag put around text or taken off it).
    - `text` is the text it's on, as written: what it inserted, deleted or
      reformatted, or what a tag's range holds.
    - `at`, `start` and `end` are where it is, as the editing tools take them,
      found by walking the model for its records' ids as read_text counts
      offsets. A row's change names the text its table is in, the table's
      `start` and `end`, and `row`, numbered as the table tools number rows. A
      cell's change adds `column`.
    - One command's records share an id: a row's deletion and its cells' text,
      or one style set on two paragraphs, which the engine lists as two
      changes. A change is placed in the outermost text its records are in,
      from the paragraph the engine says it starts in up to where the next
      change sharing its id starts.
- **A range is read_text's.** A change is listed with the block it starts
  in, so `start` and `end` take in the blocks read_text would read, and a
  long list never stops inside a block, which its `next` starts with.
- **A long list stops short** past 20,000 characters of JSON, and `next`
  says where to go on, as read_text does.

## accept_revisions, reject_revisions, accept_all_revisions, reject_all_revisions

Word's alone, each named after the engine command it runs.
accept_revisions and reject_revisions take `ids` from list_revisions;
accept_all_revisions and reject_all_revisions take nothing and settle every
tracked change, as Accept All and Reject All do. The all tools settle every
record, not only those the editor's view shows (the commands' `shownOnly`
stays false): the agent can't see what the view hides.

- **An id settles its whole group, as the group is now.** The tool finds the
  group that holds the record and settles all of the group's records: every
  group that holds it, where one command's records share it. An id no group
  holds any longer, because someone settled it meanwhile, fails as
  `no_revision`, before anything changes, naming the ids.
- **One step to undo**, and never tracked itself, as in the editor.
- **It answers like find_and_replace_text**: `{ settled, texts, more }`,
  where `texts` is each text it changed, as read_text gives it now, laid out.
- **Settling is the person's call.** The briefing says to settle someone
  else's change only when the person asks. The agent withdraws its own
  suggestion by rejecting it.

## get_editor_state

Word's adds `trackRevisions: true` where the editor records edits as tracked
changes. In shared mode that's the person's Track Changes; in dedicated mode,
the agent's own editor's. It's absent otherwise. It sits beside `mode`, not in
`editor`, which exists only in shared mode.

## The briefing

Word's `about` says list_revisions lists the changes read_text shows,
as a read-only agent can too. Its `edits` stops listing "accept or reject
tracked changes" among what the agent can't do. It adds that the agent can suggest any of its edits as a
tracked change under its name with `track`, and should when the person asks
for suggestions, a redline or changes to approve. While the editor tracks
changes, as get_editor_state says, every edit is one. Columns and a drawing's
fill, outline and visibility can't be tracked. The accept and reject tools
settle them: another's only when the person asks, and
the agent's own suggestion withdrawn by rejecting it.

## What the engine provides

One read, raw: `wordprocessing.trackRevisions()`, the session's Track
Changes, `WordprocessingEditor::track_revisions` as it is, beside
`setTrackRevisions`. Everything else is built.

## What changes

In the order the agent's work needs it:

1. **Recording.** The engine read; `track`, the flag, `tracked` and
   `untrackable` on the tools above; the written range taken from the
   outcome's `inserted`, and the style commands placed by it.
2. **A replace writes what differs**, in every doc type.
3. **get_editor_state's `trackRevisions`** and the briefing.
4. **list_revisions and the accept and reject tools.**

Tests, for each recording tool: it records under the agent's name with
`track`, and when the session's flag is on without it; it extends its own
insertion and nests a deletion in another author's; the untrackable tools
refuse while tracking and run plainly otherwise; a replace's diff leaves
unchanged runs, a comment range and a field in place; settling a group by
one id, and `no_revision`.

## Not covered

- **Notes.** The editing tools don't reach a note's text yet, so there's
  nothing to record there. A header's and a footer's edits are recorded as
  the body's are, and `list_revisions` lists them after the body's.
- **Moves.** A move is recorded as a deletion and an insertion, as the engine
  records one. No tool moves text.
- **The person's mode in dedicated mode.** A peer's flag is its own, so the
  agent's editor doesn't learn the person's. The host decides. Once the host
  reads the file's `w:trackRevisions`, which the engine holds but the host
  doesn't read yet, a dedicated editor can open tracking where the file asks,
  as any open does.
