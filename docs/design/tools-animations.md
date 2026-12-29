# Tools Animations

How the agent reads and edits the transition each slide arrives by and the
animations it plays. It has what the editor's Animation tab and Animation Panel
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
  `delay`, `duration`, `easing`, `autoReverse`, `repeats`, `rewind`, `textUnit`, `afterEffect`, `color`, `setting` and
  `textBuild`, each left out
  where it says nothing: no delay, played once, no color of its own. More is worked out than the panel shows, as an
  agent can't watch the slide:
    - `n`, its place in its sequence, which `reorder_animations` takes;
    - `click`, the click it plays at, counted as the marks on the slide count them;
    - `at`, how long after that it starts. Agents left to add up starts, delays and
      durations got it wrong, a caption's delay added to its photo's;
    - `lasts`, how long it plays in all, where that isn't its `duration`: a long text played
      by letter takes many times that;
    - `moves`, of one along a path: how far from where the shape stands the path
      ends, in points, and `offSlide` where it takes some of the shape off the
      slide, for good or on its way. Agents sent a picture off it unknowing;
    - `path`, of one along a path of its own, as the editing tools take it.
- **`list_animation_presets`** lists the presets of a class or of all four, each
  with its options, the first the one it plays unless told, what it plays on, and for
  the eleven emphases that bring a color, which it brings unless given another. The six set
  to a value have it as their `setting`.

Transitions have no such list. Their names are in `patch_slide_transition`'s
schema, and an option there is none of is refused with those there are.

## Editing

Each tool runs the engine command it is named after, one step to undo:

| Tool                       | What it does                                                                |
| -------------------------- | --------------------------------------------------------------------------- |
| `patch_slide_transition`   | the effect and its option, duration, and what moves the show on, on slides  |
| `patch_slide_show`         | whether the show starts again after its last slide                          |
| `create_animations`        | an animation on each shape, beside those it has                             |
| `replace_animations`       | the shapes play this one and nothing else                                   |
| `set_animation_preset`     | another preset, or another option, on animations                            |
| `patch_animations`         | start, delay, duration, easing, repeats, text unit, color, setting and more |
| `set_animation_trigger`    | a click on a shape plays them, or the show does                             |
| `set_animation_text_build` | the shape's text whole, all at once, or by paragraph                        |
| `reorder_animations`       | where they play in their sequence                                           |
| `delete_animations`        | takes them away                                                             |

- **An effect picked takes its own time**, as in the gallery, unless `duration` is
  given with it.
- **`create_animations` takes the timing, the color and the text build too**, as inserting a
  shape takes its fill: bullets that come in one by one are one call. It then runs
  `PatchAnimations` and `SetAnimationTextBuild` in the same step.
- **A text built `byParagraph` has a `textLevel`**, how many levels of paragraphs wait for a
  click each, and `textBackwards`, for its last paragraph to come first. With
  `textAdvanceAfter`, seconds as every time here is, they wait for none. `textWithShape`
  false leaves the shape's own fill and line out of it, for points that come in over a panel
  there already. It is read where the shape has either.
- **A `setting` is the value an effect is set to**, under the one key its preset has:
  `font`, `fontSize`, `fontStyle`, `scale`, `rotation` or `transparency`, sizes and
  transparency in percent as Effect Options has them (`settings.ts`). `create_animations`
  and `patch_animations` take it. A file's own can be past what they take, and is read as
  it is.
- **An `easing` is in percent of the duration**, not in seconds as the other times are:
  one call can ease animations of several lengths. `{}` is one even pace. Its `bounce`
  takes the place of its `end`, for an animation that moves, turns or sizes its shape.
- **`repeats` is one choice**: a number of plays, `{ seconds }` to play again and again for, or
  until the next click or the slide's end. A file's count and time together are read as the
  first of the two to end.
- **A `textUnit` plays a text `by` word or letter**, each starting `percent` of the time it
  takes after the one before, or `seconds` after it, the last first where it goes
  `backwards`. The engine's own delay is what it has
  unless given, and one there at once takes seconds alone.
- **`autoReverse` and `rewind` are read where they are on.** A `duration` is one way, and
  `moves` is nothing for a shape that comes back by either.
- **An `afterEffect` is what becomes of the shape after it**: `{ dim }`, a color it turns on
  the next click, `hide`, as the animation ends, `hideOnNextClick`, or `stay`, which is not
  read. Points already talked through dim that way, in one call with the build.
- **A path of one's own is the preset `custom` with a `path`**, in `create_animations`
  and `replace_animations`: the `points` it goes through, in points from where the shape
  stands, as `moves` is read, and whether it is `curved`, `closed` or walked `backwards`,
  from its last point. It starts where the shape stands, or at `from`: at one click a box
  goes to where another is, and at the next on from there. The geometry is
  `motion-path.ts`, which the editor draws with too ([UI Motion Paths](ui-motion-paths.md)).
- **`patch_animations` gives a path to an animation that moves its shape already.** It is
  `custom` from then on, so its name stays true, and takes as long as it did.
  `set_animation_preset` has no `path`, so it refuses `custom` and names those that do.
- **Any path reads as points.** One drawn through points gives those back. Another, a
  file's own curves, gives enough, fifty at most, to go as it does: the custom paths of
  the decks tried stray less than a point. One in pieces, which jumps, has `moves`
  alone.
- **Each answers with the animations it made or changed**, as `read_animations`
  gives them now, so the agent sees their ids and the clicks they play at.
- **What can't be is refused before anything runs**: `no_shape`, `no_animation`,
  `no_preset` naming those there are, `no_part` for a preset that plays on text, a
  fill or a line the shape hasn't, `no_text` for a `textUnit` where there is no text,
  `no_bounce` for a `bounce` given to what can't, `no_color` for a color given to what
  brings none,
  `no_setting` for a setting that isn't the preset's, naming the one it has,
  `no_path` for a `path` missing, going nowhere or given to what goes its own way, and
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
person to play the slide. Choosing sounds and building a chart by its parts, the
editor doesn't do either.

## What it costs

Measured as the Claude API takes them, name, description and input schema, the
twelve tools are 31,400 characters, some 7,900 tokens, cached after the first call.
They take a presentation's 117 other tools from 202,100 to 233,600. The preset is
most of three of them, and a `path` is some 1,300 in each that takes one, a `setting`
1,200. The names of all 185 presets would add 2,000 characters to each, so
`list_animation_presets` gives them instead, in 6,900.

## Tests

- The names: every transition and option has its own, and reads back as itself; the
  editor's gallery words each as the tools call it.
- Each tool on a stand-in session: the command it runs, what it refuses, and what
  it answers.
- By agents: headless Claude, a small model and a large one, with `udoc-mcp`'s tools
  alone, asked in a person's words for bullets one by one, a deck that runs by
  itself, an answer at a click on its question, boxes one after another, a picture
  along a path, to a corner and in from one, a box over onto another, one that runs off
  the slide kept on it, one that goes on at a second click, a box or a text that turns a color; and for a show in a lobby, which should loop, a talk, which
  shouldn't, and one that jumps back to its start, to be made to end. Not kept as a
  suite: each run costs, and is read by a person.
- `npm run e2e -- mcp`, on the engine: a slide given a transition and animations
  over MCP, saved, opened again and read back the same.
