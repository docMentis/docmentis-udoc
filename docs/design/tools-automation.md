# Tools Automation

How the agent works with automation in a Word document or a deck. A document
is in one of three states, as its automation part says (the engine's
Automation design): plain, a template or an instance. The agent helps in
each. In a plain document it suggests bindings by writing their tags, and
makes the document a template. In a template it edits the bindings and the
sample data. In an instance it refreshes the data.

Status: built (below): the reads, list_bindings, make_template, the guide,
bind_text, bind_rows, bind_slides, set_shape_binding, the rebind\_, option
and unbind\_ tools of each domain, set_sample_data and apply_data, for Word
documents and decks.

## Why

People ask for exactly this: "turn this into a template", "make the date a
variable too", "repeat this row for each holding", "rename `client` to
`customer`", "the fee is now 1.2%, update the proposal", "refresh this deck
with Q3's figures".

Today the tools can't do any of it. get_structure says which state a
document is in, and nothing more. The reads go straight through binding
places, so a template's variable, which holds only its placeholder, reads as
nothing (`Dear ,`), and an instance's filled values read as ordinary text. No
tool binds or fills anything.

## Three states

| State    | What the agent does                                 | Tools                                                                                                                         |
| -------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Plain    | Suggests bindings as tags, makes it a template      | the text tools, list_bindings, make_template                                                                                  |
| Template | Edits the bindings and the sample data              | bind_text, bind_rows, bind_slides, set_shape_binding, the rebind\_, option and unbind\_ tools, set_sample_data, list_bindings |
| Instance | Refreshes the data, edits around the binding places | list_bindings, apply_data, the edit tools                                                                                     |

get_structure says the state, as it does today. Going from a template to an
instance makes a new document, which is the host's job (below), so no tool
does it.

### Plain: the tags are the suggestion

1. **Read and judge.** The agent reads the document and decides what varies
   from one copy to the next: who it's for, dates, figures, the names of
   funds or products, lists that grow, sections only some readers get. That's
   the agent's judgement. No tool guesses it: the tools report facts.
2. **Write the tags.** The agent writes each value as its tag in its place,
   with replace_text or find_and_replace_text: `Alice` becomes
   `{{client.name}}`. A list keeps one item between `{{#fund in funds}}` and
   `{{/fund}}`, each tag alone in its paragraph, and an optional section goes
   between `{{#if …}}` and `{{/if}}`. The tags are text, which the person
   reads, edits, deletes or undoes, in the editor or in Office. In Word,
   written with `track`, they accept or reject each one. No new tool writes
   them.
3. **Say what they replaced.** The agent's reply names each tag and the text
   it replaced, which becomes the sample data. It also names what a tag can't
   express: a repeat of a table's rows, of slides, or a condition on a shape.
   Those are bound once the document is a template.
4. **Check.** list_bindings gives each tag as make_template will read it, and
   what's wrong with any: an unclosed pair, a closing tag that matches
   nothing, a path bound as text in one place and as a list in another.
5. **Make it a template.** The person presses Template, or asks the agent,
   which calls make_template with the sample data. Where the person pressed
   Template, the agent gives the sample data with set_sample_data when asked.

This is the engine's own path for a plain document: its report lists the tags
"so its author sees what will convert, and what is wrong, before converting"
(the engine's Automation Binding design).

### Template: the agent edits the bindings

Braces typed in a template are only text, so the agent changes the bindings
with tools of their own. bind_text adds one over text ("make the date a
variable too"). rebind_text changes one where it stands ("rename `client` to
`customer`", a default, a repeat's separators, a choice's values), as
rebind_rows and rebind_slides do rows' and slides'. unbind_text, unbind_rows
and unbind_slides take one away, keeping its content. bind_rows, bind_slides and
set_shape_binding bind what tags can't express. set_sample_data gives the sample
data. To suggest more bindings, the agent describes them in its reply, or in
Word makes them as tracked changes.

### Instance: the agent refreshes the data

An instance is an ordinary document whose binding places were filled from
data, which it keeps. A refresh fills each binding place again from new data,
keeping every edit made around them.

1. **See what's bound.** The reads show an instance's filled values in
   `<bind>` markup, so the agent knows which text comes from data.
   list_bindings gives `data`, what the instance was last filled with, and
   the `schema`.
2. **Change a value through its data.** For "the fee is now 1.2%", the agent
   changes the value in `data` and calls apply_data, rather than editing
   the text. A refresh writes each binding place again, so an edit inside one
   is lost at the next refresh. An edit around the binding places stays.
3. **Refresh with new data.** The new data comes from the person, or from a
   host tool that reads the host's data (a deal's, say, in shockwave). The
   agent doesn't make values up.

## What the engine has

All of it is built for Word documents and decks (the engine's Automation,
Automation Binding and Automation Fill designs):

- **The states and the data:** `AutomationCommand`'s `MakeTemplate`, which
  turns the tags in the text into binding places (`convert_tags`),
  `MakePlain`, `SetSampleData` (a template only) and `ApplyData`. On an
  instance, `ApplyData` refreshes it in place, one undo step, and keeps the
  data applied as its `data`.
- **Text:** `BindText` (B1 to B5: a span within a paragraph, a block across
  one, a variable's placeholder in place of what it covers), `SetMarkup` for
  a rebind, `UnbindText`, `CreateTextBindingOption`,
  `CreateTextBindingOtherwise`, `ReorderTextBindingOption`,
  `DeleteTextBindingOption` and `DeleteTextBindingOtherwise`. `BindText` and
  `UnbindText` take a `revision`.
- **Rows:** `BindRows`, `RebindRows`, `UnbindRows` and the row options.
- **A deck's shapes and slides:** `SetShapeBinding` (a condition only),
  `BindSlides`, `RebindSlides`, `UnbindSlides` and the slide options.
- **The report:** `automation.bindings()`, a `BindingReport`: the schema, and
  an entry for each binding place, or in a plain document each tag, with its
  tag, its path resolved in scope (`funds[].name`), its error and a choice's
  options. Each doc type names a binding place by its own ref: Word's `Text`
  or `Rows`, a deck's `Text`, `Shape`, `Slides` or `Rows`. A deck also has
  `slideBindingRanges()`.

Not built in the engine: a workbook's automation, image variables, a chart's
data, a choice of shapes, a binding on a Word drawing, binding places in a
Word header, footer or note, and a fill's report of the values it couldn't
use.

## Reads show binding places

In a plain document, tags are text and read as text. In a template or an
instance, a binding place is markup, as a tracked change is, so it follows
`<ins>` and `<del>`. Braces typed in a template are only text, and the agent
must be able to tell them from a binding place.

- **Within a paragraph,** `text` writes it as `<bind>` around its content,
  its binding written as its tag:
  `Dear <bind tag='{{client.name}}'/>,` in a template, where a variable holds
  only its placeholder, and `Dear <bind tag='{{client.name}}'>Alice</bind>,`
  in an instance. Pairs nest:
  `<bind tag='{{#if fund.paysDividend}}'>pays <bind tag='{{fund.dividend}}'/></bind>`.
  A choice holds each option as a `<bind>` of its own: every option in a
  template, the one its fill picked in an instance. The markup is never
  quoted, and a placeholder reads as nothing in a quote, as a deletion does.
- **Around paragraphs,** a block binding place puts `bindings` on each
  paragraph and table it holds: their tags, outermost first, a choice's
  option after it, as a PPTX mark lists them.
- **A table** gives its row binding places as `rowBindings`, each with its
  tag and the rows it holds, numbered as the table tools number them. The
  table tools count a binding place's rows as they count any other, so
  "the row after the holdings" is addressable.
- **A deck's shape** gives `binding`, its tag, beside `hidden`. read_slides
  gives each slide `bindings`, the tags of the slide binding places it's in.
- **get_editor_state** gives a selected range `bindings`, the tags of the
  binding places it's in, outermost first, for "rename this variable" or
  "where does this value come from".

The text part lives in the shared reader (`src/read.ts`), so a body, a cell, a
text box and a slide's shape read alike, in every answer an edit gives too.

## list_bindings

Word and decks, in every state. It gives the engine's report in the tools'
terms:

- `state`: `plain`, `template` or `instance`.
- `schema`, the engine's `BindingSchema` as it is: what the data must hold.
- `data`, a template's sample data or the data an instance was last filled
  with.
- `bindings`: in a template or an instance, each binding place,
  `{ id, tag, path, error? }`, and where it is: a text's `at`, `start` and
  `end`; a table's `at`, `table` and `rows`; a deck's shape by its slide's
  `at` and `shape`; a slide binding place's `slides`, by id. A choice adds
  `options`, each `{ id, tag }`, its otherwise last. The tools find a binding
  place's range by walking the text for its id, and a row binding place's
  rows by walking the table's, since the engine's entry gives neither. In a
  plain document, each tag, by its text's `at`, `start` and `end`, with its
  error.

## make_template

Plain only. `MakeTemplate`, then `SetSampleData` with `sampleData` where
it's given, as one step to undo. It answers with list_bindings' answer, so the
agent sees each binding place the tags made.

- **A template or an instance** refuses as `not_plain`.
- **A tag in a tracked change** (Word) refuses as `tracked_tags`, naming
  each tag, until its change is accepted or rejected. `convert_tags` reads the text with
  its tracked changes as if they were accepted, so a tag still to be accepted
  would become a binding place, next to the struck text it was to replace.

## Editing a template's bindings

Template only: a plain document or an instance refuses as `not_template`, as
the editor offers these only there, saying what the document is and what to
do instead. A tag the agent gives is read by the engine's own parser, and one
that doesn't read, or is of the wrong kind, refuses as `bad_tag` with the
engine's error. Each tool is one step to undo. The bind and rebind tools give
the list_bindings entry of each binding place they made or changed, so a path
that clashes with another's type shows up at once, and bind_text and
unbind_text the texts they changed, as the reads give them.

- **bind_text** (the text tools, Word and decks): `places`, each an address
  as replace_text takes it (`at`, `start`, `end`, `quote`) and a `tag`: a
  variable, or a repeat's, a condition's or a choice's opening tag, with a
  choice's first option as `option`, `{{:when "low"}}`. The agent binds every
  match find_text gave in one call. The engine decides span or block, as B1
  says. A variable takes no default unless its tag gives one: the editor makes
  the selected text the default, but then a document for Bob would say
  "Alice" wherever the data lacks a name. Each bound variable's entry gives
  `covered`, the text its placeholder replaced, for the sample data.
- **bind_rows** (Word and decks): a table by the table tools'
  address, `rows` as `{ from, to }`, numbered as the table tools number
  them, and a tag: a repeat, with no `join` or `last`, a condition, or a
  choice with its first option as `option`. `BindRows` with ids minted
  here. It answers with the table, as the table tools do.
- **bind_slides** (decks): `slides`, the first and the last of the run by
  id, and a tag, as for rows. `BindSlides` makes a choice holding
  `{{:when "a"}}`, so the tool rebinds that option to the one given, in the
  same step.
- **set_shape_binding** (decks): shapes on a slide by id, and a condition, by
  `SetShapeBinding`; a shape bound already is bound anew, and `null` takes
  its condition off. A notes page's shapes aren't bound: the engine's report
  reads only a slide's.
- **The rebind\_ and unbind\_ tools**, one for each domain, named after its
  command: rebind_text (by `SetMarkup`, the editor's RebindText),
  rebind_rows, rebind_slides, unbind_text, unbind_rows and unbind_slides,
  the slides' in decks alone. Each takes binding places by their
  list_bindings `id`, and refuses one of another domain as `no_binding`,
  naming the tool that takes it. A rebind takes a new tag of the same kind
  ("rename `client` to `customer`" in one call), and an option's id with a
  new option tag. An unbind keeps the content, and a choice in text keeps
  the option `keep` names (`bad_keep` otherwise).
- **The option tools**, one for each domain and part, named after its
  command: create_text_binding_option and create_text_binding_otherwise,
  their row and slide twins, and the delete\_ tools of the same names. A
  new option goes after the last, by the choice's id and its tag; an
  otherwise last, by the choice's id, and a choice with one refuses as
  `has_otherwise`. In text it holds its placeholder, and the answer gives
  its range, inside it, for the text the agent writes there; of rows or
  slides it holds a copy of the last option's. A delete takes the option's
  or the otherwise's id, and refuses the other part's, naming its tool. In
  Word, text's take `track`; rows' refuse as `untrackable` while tracking.
- **set_sample_data**: `data`, the whole sample data, in place of what it
  held. It answers with `missing` and `unused`, as apply_data does.

## apply_data

Instance only: `ApplyData` with `data`, the whole data, in place of what the
instance keeps, as the editor's Refresh takes it. One step to undo. A plain
document refuses as `not_instance`, and so does a template: filling a template
makes an instance of it, which is a new document. That's udoc-server's
`instances` route or the editor's Generate, offered to the agent as a host
tool where the host wants it. Filling the open template in place would turn
the person's template into an instance.

It answers with each text the refresh changed, as the reads give them, and
with what doesn't match: `missing`, each path the schema has
and the data lacks, which keeps its content; and `unused`, each path in the
data the document doesn't bind. Both are a comparison of `data` with the
engine's schema. The engine's fill doesn't report them yet.

## Track Changes

In Word, the tags in a plain document are text, so replace_text and
find_and_replace_text suggest them as tracked changes as they suggest any
text ([Tools Tracked Changes](tools-tracked-changes.md)). In a template,
bind_text and unbind_text take `track`, and are tracked while the editor
tracks changes. A tracked bind marks the binding place inserted, and a
variable's covered text deleted. rebind_text runs while tracking, as the editor's does: Word
records no change to a control's properties. make_template, set_sample_data
and apply_data run while tracking, as the editor's Template, Data panel and
Refresh do. The row, slide and shape commands record nothing, so
bind_rows and unbind_rows refuse as `untrackable` while tracking,
as the editor withholds them in review mode.

A tracked variable reads as one: its covered text as `<del>`, its placeholder
as an `<ins>` inside its `<bind>`. A tracked bind around text, a condition's
say, changes no text: the engine records the binding place's own change as a
revision range around it (Word's custom XML revision range). The engine lists
it as a group of its own, `tagInsertion`, or `tagDeletion` for a tracked
unbind, on the text the range holds, so the editor's review pane and
list_tracked_changes give it, and accept_tracked_changes and
reject_tracked_changes settle it by its id: accepting keeps the binding
place, rejecting takes it away. The reads don't mark it: they show the
`<bind>`, and list_tracked_changes says it's a suggestion.

## The guide and the briefing

A guide, `templates`, for Word and decks, follows the three states:

- what usually varies, and what doesn't (the firm's own name, boilerplate);
- the tag syntax, and where a pair's tags go;
- paths: nested by what they describe (`client.name`, `deal.fee`), a plural
  array and its singular item (`{{#fund in funds}}`);
- values are written as they should read, since a binding does no arithmetic
  or formatting;
- plain: write tags, say what each replaced, check with list_bindings, and
  make the template only when the person says to;
- template: never type tags, use the bind tools;
- instance: change a bound value through its data and apply_data, never by
  editing it, and take new data only from the person or the host.

The briefing's `about` says the reads show binding places as `<bind>`, and
its `edits` names the tools for the document's state.

## What the engine provides

Two raw exposures, free functions of the wasm module, with `BindingTag` made
tsify:

- `bindingTags(text)`, the engine's own tag parser, `binding_tags`. The tools
  use it to read the tag the agent gives the bind tools, refusing with the
  engine's `BindingError`, and to find make_template's tags in tracked
  changes.
- `bindingTag(binding)`, `Binding::tag`, a binding written as its tag. The
  reads and list_bindings write each binding place's tag with it, as the
  editor's Bind panel shows it.

Everything else is built on what the engine already exposed.

One gap the editor shares: its Template button converts a tag in a tracked
change too. make_template refuses, as above, until the engine converts only
settled text.

## What changes

In the order the agent's work needs it, each state working end to end before
the next:

1. **The reads show binding places,** in text, tables, shapes, slides and
   the selection, and **list_bindings**. This fixes every read of a template
   or an instance today, whatever the task.
2. **Plain:** make_template and the guide. "Turn this into a template" works,
   its tags written with the text tools.
3. **Template:** bind_text, rebind_text, unbind_text and set_sample_data.
4. **Instance:** apply_data.
5. **Template:** bind_rows, bind_slides and set_shape_binding.
6. **Template:** the option tools, and the rebind\_ and unbind\_ tools of rows
   and slides. (`track` on bind_text and unbind_text, once in this step, came
   with step 3.)

Each step is built, and tested live on the real engine, but for a deck's
table's rows, which the sample deck hasn't, and which run the table tools'
path.

## Not covered

- **Workbooks, images and charts**, until the engine binds them.
- **A preview filled with data.** That's the host's, in a copy of its own.
  The agent sees the template's prompts in its renders.
- **Generating an instance**, which is the host's (above).
