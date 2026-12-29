# UI Animation

Edit mode's Animation tab: how a person sets a slide's transition and animates its
shapes. **It is built**, and so is the panel it opens. What the edits do to the deck is the
engine's design, Presentation Animation Editing.

## The Animation tab

A deck's strip gets one tab for both, after Shape and before Automation. PowerPoint
splits them over two; one short band has room for both, since a slide has one
transition and its settings go in a menu.

| Group      | Controls                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------- |
| Transition | **Transition**, a menu with None first; **Transition Options**, a menu                   |
| Animation  | **Animation**, a gallery with None first; **Effect Options**, a menu; **Timing**, a menu |
| Panel      | **Add Animation**, the gallery again; **Animation Panel**, a toggle                      |
| Preview    | **Preview**, Present's own command                                                       |

**The tab says what plays on the thing selected; the panel says when, in what order, and
beside what.** So the order is the panel's alone. Adding is in both, and so is when
something plays: in the panel's open fields, and in one Timing menu for whoever works
without the panel. A setting of an animation added later
goes in the panel, so the tab stays one band at 1024 px.

- **The galleries and the panel are named; the rest are icons**: sliders for the options, a
  clock for Timing, each beside the gallery it goes with, and Preview's play triangle.
- **No button wears what is set**, as Number Format does: Transition and Animation would
  both say Fade, and the buttons after them would shift at each selection. The menu marks
  it, and the panel lists it.
- **Transition lists names**, in a fly-out for each of PowerPoint's headings
  (`transition-gallery.ts`): the icon sets have no picture of each, and the chrome
  draws none of its own. The names, what each writes and how long it takes are
  udoc-tools', which an agent's tools go by too ([Tools Animations](tools-animations.md)).
  The slide's is marked, and so is the row its fly-out opens
  from. It is matched back to its name and option by its attributes, defaults filled
  in; one PowerPoint doesn't offer marks none.
- **A pick writes the effect as PowerPoint first picks it, and its own duration**, so
  a transition starts at the speed meant for it. So does an option, over any time
  set before: Fade takes 0.7 s, and 1 s through black. As in PowerPoint, the slide's
  own transition picked again starts over, and its own option keeps its time. The
  durations were read off its Transitions tab, every option picked in turn.
- **Transition Options** lists the effect's options, eight at most, then its duration,
  Advance on Click, Advance After with its time, and Apply to All Slides, which writes
  all of those on every slide.
- **Both are made of the shared menu's rows** (`buildMenuInto`): a switch turns a row
  on or off, and a time is a row's field with its unit in it
  (`.udoc-toolbar__menu-field`), as a group added here later has them.
- **A transition goes to the slides Layout goes to** (`targetSlides`): those picked in
  the thumbnails, or else the current one. The controls show the first one's, its own
  or inherited, kept in edit mode's state (`slideTransition`).
- **The gallery** is a fly-out for each of Entrance, Emphasis, Exit and Motion Paths: what PowerPoint's own shows, then every preset
  under its More Effects headings (`animation-gallery.ts`). A preset of a text, a fill or
  a line the shapes don't have is greyed.
- **Selecting a shape selects only the shape**, none of its animations. Those are selected
  in the panel or by their marks, and are all the other controls act on
  (`pickedAnimations`). A shape is only what an animation is added to, so nothing done to
  one of its animations reaches the others.
- **Animation changes the animations selected, or adds one to the shapes selected**
  (`pickCommand`). One changed keeps its place, its start and its text's build, and what
  it plays is marked in the gallery. One added starts on a click, the shapes after the
  first with it, whatever the shape has.
- **Add Animation always adds**, on the shapes of the animations selected too. It is the
  gallery without None or marks, here and in the panel.
- **What was added is then selected**, so Animation tries another in its place, and Add
  Animation goes on to the exit that follows an entrance.
- **None takes away the animations selected.** It is greyed for a shape, as the other
  controls are, and all of them with nothing selected.
- **Animations selected that differ leave a field empty**, as the font size field does.
- **Effect Options** lists the color, where each of those picked brings one, then the
  value the effect is set to, or the ways the preset comes, then Reverse Path for a motion
  path, then Smooth Start, Smooth End, Bounce End and Auto-Reverse, then After Animation, then Animate Text and how a text plays it. It is greyed for an
  animation with none of these, as Appear on a picture is.
- **Six emphases are set to a value** (`animation-parameters.ts`), which the engine gives
  as the animation's `parameter`. A font is picked in a fly-out of the font box's own list
  (`FontList.ts`), which takes any name too. Bold, italic and underline are a switch each.
  A size, a turn or a transparency has the steps PowerPoint names, then **Custom**, a field
  for any other: 1% to 1000%, 1° to 3600°, 0% to 100%.
- **A pick changes one thing of a value and keeps the rest**: which way Spin turns keeps how
  far, and Grow/Shrink's Horizontal its size. Of several picked, each keeps its own. It is
  worked out as it is picked, not as the menu opens, so a number just typed counts.
- **Smooth Start and Smooth End** are how long it speeds up and slows down for, in seconds
  as PowerPoint has them, for any animation that takes time (`easedOver`). The engine keeps
  them as parts of the duration, so a longer one is eased for longer. Each is all of it at
  most, and the other gives way: a path, eased for half its time at each end, can be eased
  for all of it at one.
- **Bounce End** is how long it bounces for as it ends, for one that moves, turns or sizes
  its shape: the engine says which can (`takesBounce`). It takes the place of Smooth End,
  as Smooth End does its, so that an animation slows down or bounces, and Smooth Start
  gives way to either.
- **Auto-Reverse is a switch**, for the same animations. Duration stays one way, as
  PowerPoint's does, and the bar in the panel is drawn there and back (`animationSpans`),
  for as long as the engine says it plays in all (`totalDuration`).
- **After Animation** is what becomes of the shape once it has played, PowerPoint's four
  choices (`afterEffectRows`): Don't Dim, Hide After Animation, Hide on Next Click, and Dim
  to Color, the palette Color opens, which marks the color it has (`ShownAnimations.dims`).
  It shows for any animation on a shape, so only a sound's or a video's lacks it. A preview
  has no next click, so it plays only Hide After Animation.
- **Animate Text** is All at Once, By Word or By Letter, for an animation on a shape with
  text or on paragraphs of one (`textUnitRows`). Played by one, it has a field for the delay
  between them, in percent of the time each takes, or in seconds for one there at once, as
  Appear is, and a check, In Reverse Order, which has the last come first. Going from words
  to letters keeps both. PowerPoint plays that and has no check for it: its own In reverse
  order turns a text's paragraphs round, as ours under By Paragraph does.
- **A number is typed on a row of the menu** (`MenuItem.field`), as Repeat's Custom is.
  Enter and leaving the field set it, brought within its range. Escape lets it go, in every
  field of a menu: the menu says `cancel` to the field before it closes.
- **Timing** holds what the panel's fields do, in their order: the three starts, Duration,
  Delay, Repeat, Rewind When Done Playing and Trigger. A start picked keeps it open, as a duration often follows.
  Repeat has PowerPoint's counts, a Custom one up to 1000, then For, a time in seconds that
  PowerPoint has in its scripting alone, and until the next click or the slide's end: one
  choice, so typing either number takes the place of what was picked. What starts after one
  that repeats for a time starts after a play of it, as in PowerPoint, and as after one that
  repeats until a click. The panel's field lists
  what is set, but none is typed there. A row says both times, `2s for 7s`. Rewind is a
  switch here and a checkbox there, greyed for a sound or a video.
- **Color** shows the one they bring under its icon, the engine's hex for it on this
  slide (`ShownAnimations.colors`), and opens the palette Fill and Line have, with the
  theme's colors, the standard ones, the recent ones Fill shares and More Colors. It is
  a menu row that fills its own fly-out (`MenuItem.panel`). That fly-out stays open until
  another row is pointed at, where a list closes as the pointer leaves it, so a color
  being mixed isn't lost.
- **A text plays As One Object, All at Once or By Paragraph**, PowerPoint's Sequence, by
  the paragraphs of the first level. The choice is the whole text's, whichever of its
  paragraphs is picked. One whose animations were taken apart has none. By paragraph, it
  has rows of its own (`paragraphRows`):
    - **Group Text**, 1st Level to 5th Level, for how deep a paragraph still comes in on its
      own. A file's can be deeper, and marks none.
    - **In Reverse Order**, a switch, for its last paragraph to come first.
    - **Advance Automatically**, a switch, for each to follow the ones before it without a
      click. It brings the delay between them, typed below it. PowerPoint has both in one,
      Automatically after, on Windows alone.
- **Animate Attached Shape** is a switch, as in PowerPoint, under By Paragraph and All at
  Once: whether the shape's own fill and line come in ahead of its text (`textShapeRows`).
  It shows only where there is something to come in, which the engine says of each
  animation (`withShape`): most bulleted text has neither, and its shape would take a click
  that shows nothing.
- **Trigger** names each shape standing on the slide, for its click to play the
  animations, and None. PowerPoint has it beside the panel's button; here it is with the
  other answers to when one plays.
- **Duration is greyed for an animation over as it starts**, as Appear is.
- **It stays open** over any selection on the deck once picked, as Automation does,
  since animating is selecting one shape after another. No selection opens it.
- **Its controls are greyed** in the Slide Master and Notes Page views: neither shows
  a slide's own shapes to animate.

The panel, and the click numbers over the slide's shapes while it or the tab is open, are
[UI Animation Panel](ui-animation-panel.md)'s.

## Preview as you choose

Choosing a transition, an animation or its options plays it once where the slide shows,
through the preview's canvas, and it alone rather than the whole slide
(`PREVIEW_TRANSITION`, `PREVIEW_ANIMATIONS`), leaving the view as it is. A press or a key stops it, as it
stops Preview. With the system's reduced motion on, it plays only when Preview or the
panel's Play is pressed.

## Looping

Whether the show starts again after its last slide is asked in the Present tab's Set Up
Presentation, as **Loop continuously**, where PowerPoint's Set Up Slide Show has it. The
dialog's other settings are this browser's, how it shows any document. This one is the
file's: OK writes it only where it was changed, as one undo step, and it goes to everyone
on the deck.

- **Only where it can be written**, a deck in edit mode. View mode and a PDF leave it out
  rather than show it greyed.
- **On and greyed for a show at a kiosk**, which always starts again.
- **The document has the keyboard once the dialog closes**, and once a show does that
  was started from the menu, so Cmd+Z undoes it. The menu row pressed is gone by then.
- **The seam** is a pair the shell asks the extension, `slideShowLoop` and
  `setSlideShowLoop`, since udoc-ui edits no deck ([UI Extension](ui-extension.md)).

## Words

Every transition, preset and option has a name in each language pack
(`transition.push`, `transitionOption.fromBottom`, `animation.flyIn`), so a pack missing
one fails the typecheck. PowerPoint's own names in each language are the ones used, but
for a few that name two things alike or say something else, as French's Fall Over does.

## Order

1. The tab with Transition, Transition Options and Preview. Built.
2. Animation, Effect Options and Timing; the panel seam, the panel and the marks. Built.
3. By paragraph and triggers, in Effect Options, Timing and the panel. Built.
4. Another preset for an animation there is, and Add Animation. Built.
5. The panel's labels, bars, buttons and fields, and Timing in one menu. Built.

Motion paths, seen, changed and drawn on the slide, have their own design ([UI Motion
Paths](ui-motion-paths.md)).
