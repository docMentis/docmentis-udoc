# UI Animation Pane

A tab of the right panel, listing a slide's animations in the order they play
(`components/AnimationPane.ts`), opened from the Animation tab ([UI
Animation](ui-animation.md)). The tab says what plays on the thing selected; the pane
says when, in what order, and beside what.

## The list

- **A row** shows the click that starts it (0 before the first, none for one with or
  after another), its class by icon and color, and what it plays on, over its preset's
  name, With or After Previous where it starts so, and how long it takes.
- **What it plays on is called by its text** (`animation-labels.ts`), which is what
  someone looking at the slide knows it by: "Revenue is up", not "Rectangle 14". One with
  no text has its name, and one with neither its kind. The name is in the tooltip, and
  after the text where shapes of different names say the same.
- **A bar under it says when it plays** after its click, delay and repeats counted, all
  the slide's to one scale, of a second at least (`animationSpans`). One that only a
  click or the slide's end stops fades out. The times are the engine's (`begin`), so one
  that waits on another starts where that one ends; an animation the engine can't edit
  has none.
- **Picking a row** selects its shape on the slide, and picking a shape marks its
  rows. Ctrl/Cmd and Shift pick several. The picks go once other shapes are selected.
- **Play, Move Earlier and Move Later** stand beside the title. Play plays those picked,
  or the slide with none picked, and stops what plays. Dragging a row moves it too, all
  within its sequence.
- **Timing, under the list, sets when those picked play**, a field for each setting
  (`components/AnimationTiming.ts`), and goes while none is picked. The list scrolls above
  it.
- **A row's menu**, the shell's own context menu, holds all there is to do to it: Play,
  its timing, Effect Options, the moves and Remove.
- **A paragraph has a row of its own**, saying its text.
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

## The numbers on the slide

While the pane or the tab is open, each animated shape carries the numbers of its clicks
at its top-left corner, a bolt for those on a trigger, in an overlay
(`udoc:animation-marks`). A paragraph's stand level with its first line, and the whole
shape's beside them. Pressing one picks its animations, so a bullet is picked on the
slide by its number. The paths they move along are drawn too ([UI Motion
Paths](ui-motion-paths.md)).

## The seam

The right panel's tabs are the shell's own, and the viewer has no use for this one, or for
the [Format panel](ui-format-panel.md). So an extension of the shell offers its own with `rightPanels(docType, mode)`: each an id, a
label and `create()`, which builds what it shows and the buttons beside its title, with
its `sync` and `destroy`. The shell shows, sizes and closes it as it does its own, closing it in a mode
or for a document that doesn't offer it, and the extension's command toggles it.

## Later

Folding a text's paragraphs into one row, and the thumbnails beside the pane, which one
side panel at a time rules out now.
