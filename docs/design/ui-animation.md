# UI Animation

Edit mode's Animation tab and the Animation Pane it opens: how a person sets a
slide's transition and animates its shapes. **Both are built.** What the edits do to
the deck is the engine's design, Presentation Animation Editing.

## The Animation tab

A deck's strip gets one tab for both, after Shape and before Automation. PowerPoint
splits them over two; one short band has room for both, since a slide has one
transition and its settings go in a menu.

| Group      | Controls                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------- |
| Transition | **Transition**, a menu with None first; **Transition Options**, a menu                        |
| Effect     | **Animation**, a gallery with None first; **Effect Options**; **Add Animation**, that gallery |
| Timing     | **Start** (On Click, With or After Previous, Trigger); **Duration** and **Delay**, in seconds |
| Pane       | **Animation Pane**, a toggle; **Preview**, Present's own command                              |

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
- **Transition Options** holds the effect's options in a fly-out, its duration,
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
- **Animation switches, Add Animation adds**, as in PowerPoint. Of animations picked, a
  pick of Animation changes those alone; of shapes selected, each plays the pick in place
  of all it had, from where its first stood (`ReplaceAnimations`), and one that had none
  gets it on a click. What they play is marked where it is one, and None takes it away.
  A text stays built as it was.
- **Add Animation needs shapes selected**, and is greyed without. It adds an animation
  beside those a shape has, on a click, the shapes after the first with it, and picks what
  it added.
- **The other controls act on the animations picked**, in the pane or by their marks, or
  else on those of the shapes selected (`actedAnimations`). Animations that differ leave
  a field empty, as the font size field does, and Start says its own name.
- **Effect Options** lists the color, where each of those acted on brings one, then the
  ways the preset comes, where they share one, then Reverse Path for a motion path, then
  how a text plays it, then Repeat. Spin and Grow/Shrink have two things to choose,
  and a pick of one keeps the other.
- **Color** shows the one they bring under its icon, the engine's hex for it on this
  slide (`ShownAnimations.colors`), and opens the palette Fill and Line have, with the
  theme's colors, the standard ones, the recent ones Fill shares and More Colors. It is
  a menu row that fills its own fly-out (`MenuItem.panel`). That fly-out stays open until
  another row is pointed at, where a list closes as the pointer leaves it, so a color
  being mixed isn't lost.
- **A text plays As One Object, All at Once or By Paragraph**, PowerPoint's Sequence, by
  the paragraphs of the first level. The choice is the whole text's, whichever of its
  paragraphs is picked. One whose animations were taken apart has none.
- **Trigger**, a fly-out of Start, names each shape standing on the slide, for its click
  to play the animations, and None. PowerPoint has it beside the pane's button; here
  it is with the other answers to what starts one.
- **Duration is greyed for an animation over as it starts**, as Appear is.
- **It stays open** over any selection on the deck once picked, as Automation does,
  since animating is selecting one shape after another. No selection opens it.
- **Its controls are greyed** in the Slide Master and Notes Page views: neither shows
  a slide's own shapes to animate.

## The Animation Pane

A tab of the right panel, listing a slide's animations in the order they play
(`components/AnimationPane.ts`):

- **A row** shows the click that starts it (0 before the first, none for one with or
  after another), its class by icon and color, its shape's name over its preset's, and
  With or After Previous where it starts so.
- **Picking a row** selects its shape on the slide, and picking a shape marks its
  rows. Ctrl/Cmd and Shift pick several. The picks go once other shapes are selected.
- **Dragging rows** reorders them within their sequence; a row's menu, the shell's own
  context menu, holds what Start does and Remove.
- **A paragraph has a row of its own**, saying which it is.
- **The list keeps the keyboard**, as a list box: the arrows pick, with Alt they move,
  and Delete removes the animations, never the shapes selected with them.
- **An animation on a trigger** is under a heading naming the shape that is clicked.
  That click is the first of its sequence, whatever the first animation starts on.
- **A custom animation** says Custom. A slide whose animations the engine can't edit
  shows its rows greyed, with Remove All.

**The slide in hand** is that of the shapes selected while it is in view, else the
current one, so the tab, the pane and the marks agree where several slides show. Its
animations are read in one request (`slideAnimations`), at each edit, selection and
slide shown while the tab or the pane is open, and kept in edit mode's state.

While either is open, each animated shape carries the numbers of its clicks at its
top-left corner, a bolt for those on a trigger, in an overlay
(`udoc:animation-marks`). Pressing one picks its animations. The paths they move along
are drawn too ([UI Motion Paths](ui-motion-paths.md)).

**The seam.** The right panel's tabs are the shell's own, and the viewer has no use for
this one, or for the [Format panel](ui-format-panel.md). So an extension of the shell offers its own with `rightPanels(docType, mode)`:
each an id, a label and `create()`, which builds what it shows, with its `sync` and
`destroy`. The shell shows, sizes and closes it as it does its own, closing it in a mode
or for a document that doesn't offer it, and the extension's command toggles it.

## Preview as you choose

Choosing a transition, an animation or its options plays it once where the slide shows,
through the preview's canvas, and it alone rather than the whole slide
(`PREVIEW_TRANSITION`, `PREVIEW_ANIMATIONS`), leaving the view as it is. A press or a key stops it, as it
stops Preview. With the system's reduced motion on, it plays only when Preview is
pressed.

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
2. Add Animation, Effect Options and Timing; the panel seam, the pane and the marks.
   Built.
3. By paragraph and triggers, in Effect Options, Start and the pane. Built.
4. Animation, which switches what is played. Built.

Motion paths, seen, changed and drawn on the slide, have their own design ([UI Motion
Paths](ui-motion-paths.md)).

Later: folding a text's paragraphs into one row of the pane.
