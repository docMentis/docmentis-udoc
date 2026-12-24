# UI Animation

Edit mode's Animation tab and the Animation Pane it opens: how a person sets a
slide's transition and animates its shapes. **Designed, not built.** What the edits
do to the deck is the engine's design, Presentation Animation Editing.

## The Animation tab

A deck's strip gets one tab for both, after Shape and before Automation. PowerPoint
splits them over two; one short band has room for both, since a slide has one
transition and its settings go in a menu.

| Group      | Controls                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------- |
| Transition | **Transition**, a gallery with None first; **Transition Options**, a menu                     |
| Effect     | **Add Animation**, a gallery of Entrance, Emphasis, Exit and Motion Paths; **Effect Options** |
| Timing     | **Start** (On Click, With Previous, After Previous); **Duration** and **Delay**, in seconds   |
| Pane       | **Animation Pane**, a toggle; **Preview**, Present's own command                              |

- **Transition Options** holds the effect's directions, its duration, On Mouse
  Click, After a time, and Apply to All Slides.
- **A transition goes to the slides Layout goes to**: those picked in the
  thumbnails, or else the current one (`layoutTargets`).
- **Add Animation needs shapes selected**, and is greyed without. It adds an animation
  beside those a shape has, as PowerPoint's does.
- **Effect Options and Timing act on the animations picked in the pane**, or else on
  those of the shapes selected. Animations that differ leave a field empty, as the font
  size field does.
- **It stays open** over any selection on the deck once picked, as Automation does,
  since animating is selecting one shape after another. No selection opens it.
- **Its controls are greyed** in the Slide Master and Notes Page views: neither shows
  a slide's own shapes to animate.

## The Animation Pane

A tab of the right panel, listing the current slide's animations in the order they
play:

- **A row** shows the click that starts it (none for with and after), its class by
  icon and color, its shape's name and its preset's.
- **Picking a row** selects its shape on the slide, and picking a shape marks its
  rows. Ctrl/Cmd and Shift pick several.
- **Dragging rows** reorders them; Delete removes them; a row's menu holds its three
  starts and Remove.
- **An animation on a trigger** is under a heading naming the shape that is clicked.
- **A custom animation** says Custom. A slide whose animations the engine can't edit
  shows its rows greyed, with Remove All.
- It reads the list again at each open, edit and slide shown, as Preview's own
  gate (`currentSlidePlays`) is read.

While the tab or the pane is open, each animated shape carries the number of its
click at its top-left corner, in an overlay (`udoc:animation-marks`). Pressing one
picks its animations.

**The seam.** The right panel's tabs are the shell's own, a fixed union, and the
viewer has no use for this one. So `UIExtension` gains `rightPanels(docType, mode)`:
each an id, a label and a factory given the host, returning the element with its
`sync` and `destroy`. The shell shows, sizes and closes it as it does its own, and
the extension's command toggles it.

## Preview as you choose

Choosing a transition, an animation or its options plays it once where the slide shows,
through the preview's canvas, and it alone rather than the whole slide. A press or
a key stops it, as it stops Preview. With the system's reduced motion on, it plays
only when Preview is pressed.

## Words

Every transition, preset and option has a name in each language pack, keyed by the engine's
stable name (`animation.flyIn`, `animation.fromBottom`), so a pack missing one fails
the typecheck. PowerPoint's own names in each language are the ones used.

## Order

1. The tab with Transition, Transition Options and Preview.
2. Add Animation, Effect Options and Timing; the panel seam, the pane and the marks.
3. By paragraph, motion paths and triggers, in Effect Options and the pane.

Each step gets a line in the changelog, and the last the guide for editing a deck.
