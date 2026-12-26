# Tools Animations

How the agent reads and edits the transition each slide arrives by and the
animations it plays. It has what the editor's Animation tab and Animation Pane
have, on the same engine commands (the engine repo's Presentation Animation
Editing design).

Status: built.

## What people call them

The tools take PowerPoint's names, in camel case, as the gallery shows them:
`flyIn`, `sinkDown`, `pageCurl`. The engine names a preset otherwise in some
places, an exit by its entrance's name, and a transition by what the file
writes, an uncover as a `pull` and a cube, a box, a rotate and an orbit all as a
`prism`. The agent talks to a person who sees the gallery's names, so it reads
and writes those.

The names are one table each, `transitions.ts` and `animations.ts` in udoc-tools,
which the editor's gallery words in its languages. It takes them through
`@docmentis/udoc-tools/internal`, which udoc-ui's `internal` passes on. The table
of the transitions also holds what each option writes and how long it takes. Which
animations there are, their options and what each plays on stay the engine's,
`presentation.animationPresets`.

Times are in seconds, as PowerPoint's fields are. The engine's are milliseconds.

## Reading

- **`read_slides`** gives each slide's `transition`, as `patch_slide_transition`
  takes it: the one the slide arrives by, its layout's or master's where it has
  none of its own. A slide that arrives at once and moves on at a click has none.
  It gives how many `animations` the slide plays, too, so the agent knows to ask.
- **`get_structure`** says `loops` of a presentation whose slide show starts again
  after its last slide, nothing of one that ends.
- **`read_animations`** gives them for slides `from` to `to`, a slide that plays
  none left out. An animation has its `id`, `shape` and the shape's name, the
  `paragraphs` it plays on where not the whole shape, its `preset`, `start`,
  `delay`, `duration`, `repeats`, `color` and `textBuild`, each left out where it says
  nothing: no delay, played once, no color of its own. More is worked out than the pane shows, as an
  agent can't watch the slide:
    - `n`, its place in its sequence, which `reorder_animations` takes;
    - `click`, the click it plays at, counted as the marks on the slide count them;
    - `at`, how long after that it starts. Agents left to add up starts, delays and
      durations got it wrong, a caption's delay added to its photo's;
    - `moves`, of one along a path: how far from where the shape stands the path
      ends, in points, and `offSlide` where it takes some of the shape off the
      slide, for good or on its way. Agents sent a picture off it unknowing.
- **`list_animation_presets`** lists the presets of a class or of all four, each
  with its options, the first the one it plays unless told, what it plays on, and for
  the eleven emphases that bring a color, which it brings unless given another.

Transitions have no such list. Their names are in `patch_slide_transition`'s
schema, and an option there is none of is refused with those there are.

## Editing

Each tool runs the engine command it is named after, one step to undo:

| Tool                       | What it does                                                               |
| -------------------------- | -------------------------------------------------------------------------- |
| `patch_slide_transition`   | the effect and its option, duration, and what moves the show on, on slides |
| `patch_slide_show`         | whether the show starts again after its last slide                         |
| `create_animations`        | an animation on each shape, beside those it has                            |
| `replace_animations`       | the shapes play this one and nothing else                                  |
| `set_animation_preset`     | another preset, or another option, on animations                           |
| `patch_animations`         | start, delay, duration, repeats, color                                     |
| `set_animation_trigger`    | a click on a shape plays them, or the show does                            |
| `set_animation_text_build` | the shape's text whole, all at once, or by paragraph                       |
| `reorder_animations`       | where they play in their sequence                                          |
| `delete_animations`        | takes them away                                                            |

- **An effect picked takes its own time**, as in the gallery, unless `duration` is
  given with it.
- **`create_animations` takes the timing, the color and the text build too**, as inserting a
  shape takes its fill: bullets that come in one by one are one call. It then runs
  `PatchAnimations` and `SetAnimationTextBuild` in the same step.
- **Each answers with the animations it made or changed**, as `read_animations`
  gives them now, so the agent sees their ids and the clicks they play at.
- **What can't be is refused before anything runs**: `no_shape`, `no_animation`,
  `no_preset` naming those there are, `no_part` for a preset that plays on text, a
  fill or a line the shape hasn't, `no_color` for a color given to what brings none, and
  `not_editable` for a slide whose animations
  aren't built as a list. Those can only be deleted, all together.
- **`patch_slide_show` refuses to end a show at a kiosk**, `kiosk`, which starts again
  whatever the file says of looping.
- Notes, layouts and masters take none, so the tools take a `slide`, as the
  comment tools do, not `at`. A shape in a group stands for its outermost group,
  which PowerPoint animates; the answer names that one.

## What the agent can't do

It can't see an animation play: a rendering is the slide with everything on it.
The `animations` guide says so, with how to animate sparingly, and has it tell the
person to play the slide. It can't draw a path or turn one around, so one that
leaves the slide is one to replace, or to tell the person about. Drawing a motion
path, choosing sounds and building a chart by its parts, the editor doesn't do
either.

## What it costs

Measured as the Claude API takes them, name, description and input schema, the
twelve tools are 17,900 characters, some 4,500 tokens, cached after the first call.
They take a presentation's 117 other tools from 202,100 to 220,000. The preset is
most of three of them. The names of all 185 presets would add 2,000 characters to
each, so `list_animation_presets` gives them instead, in 6,700.

## Tests

- The names: every transition and option has its own, and reads back as itself; the
  editor's gallery words each as the tools call it.
- Each tool on a stand-in session: the command it runs, what it refuses, and what
  it answers.
- By agents: headless Claude, a small model and a large one, with `udoc-mcp`'s tools
  alone, asked in a person's words for bullets one by one, a deck that runs by
  itself, an answer at a click on its question, boxes one after another, a picture
  along a path, a box or a text that turns a color; and for a show in a lobby, which should loop, a talk, which
  shouldn't, and one that jumps back to its start, to be made to end. Not kept as a
  suite: each run costs, and is read by a person.
- `npm run e2e -- mcp`, on the engine: a slide given a transition and animations
  over MCP, saved, opened again and read back the same.
