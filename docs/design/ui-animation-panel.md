# UI Animation Panel

A tab of the right panel, listing a slide's animations in the order they play
(`components/AnimationPanel.ts`), opened from the Animation tab ([UI
Animation](ui-animation.md)). The tab says what plays on the thing selected; the panel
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
- **Picking a row selects that animation**, and a shape selected marks no row. Ctrl/Cmd
  and Shift pick several, of one shape or more.
- **Play, Add Animation and Remove** stand beside the title. Play plays those picked, or
  the slide with none picked, and stops what plays. Add Animation is the tab's own, and
  Remove takes those picked.
- **Dragging a row moves it**, within its sequence. Its menu and Alt with the arrows do
  too, so the order has no buttons.
- **Timing, under the list, sets when those picked play**, a field for each setting
  (`components/AnimationTiming.ts`), and goes while none is picked. The list scrolls above
  it.
- **A row's menu**, the shell's own context menu as Add Animation's is, holds what there
  is to do to it: Play, Effect Options, the moves and Remove. It has no timing: opening it
  picks its row, so the fields under the list already show that, to set there.
- **A paragraph has a row of its own**, saying its text.
- **The list keeps the keyboard**, as a list box: the arrows pick, with Alt they move,
  and Delete removes the animations marked, never a shape.
- **An animation on a trigger** is under a heading naming the shape that is clicked.
  That click is the first of its sequence, whatever the first animation starts on.
- **A custom animation** says Custom. A slide whose animations the engine can't edit
  shows its rows greyed, with Remove All.

**The slide in hand** is that of what is selected while it is in view, else the current
one, so the tab, the panel and the marks agree where several slides show. Its
animations are read in one request (`slideAnimations`), at each edit, selection and
slide shown while the tab or the panel is open, and kept in edit mode's state.

## An animation selected

The engine's selection is of shapes or of animations, never both, so there is one answer
to what Delete, Undo, a co-editor's outline and an agent's `get_editor_state` go by. The
panel keeps no list of its own: it shows what the engine has selected, read with the
slide's animations (`ShownAnimations.picked`), and a pick is shown at once and confirmed
by the engine's answer.

- **The shape an animation plays on has a hairline around it, with no handles.** It isn't
  selected: a press on it selects it, to move or edit.
- **Delete takes the animations alone**, wherever the keyboard is, and leaves nothing
  selected, so a second press does nothing.
- **Undoing the animations just added selects their shapes**, there to add others to.
- **Leaving the tab and the panel selects their shapes in their place**, since nothing
  there shows an animation to be selected. The tab opened stays open, rather than give way
  to Shape. Leaving edit mode selects nothing.

## The numbers on the slide

While the panel or the tab is open, each animated shape carries the numbers of its clicks
at its top-left corner, a bolt for those on a trigger, in an overlay
(`udoc:animation-marks`). A paragraph's stand level with its first line, and the whole
shape's beside them. Pressing one selects its animations, so a bullet's is picked on
the slide by its number. The paths they move along are drawn too ([UI Motion
Paths](ui-motion-paths.md)).

## The seam

The right panel's tabs are the shell's own, and the viewer has no use for this one, or for
the [Format panel](ui-format-panel.md). So an extension of the shell offers its own with
`rightPanels(docType, mode)`: each an id, a label and `create()`, which builds what it shows
and the buttons beside its title, with its `sync` and `destroy`. The shell shows, sizes and
closes it as it does its own, closing it in a mode or for a document that doesn't offer it,
and the extension's command toggles it.

## Later

Folding a text's paragraphs into one row, and the thumbnails beside the panel, which one
side panel at a time rules out now.
