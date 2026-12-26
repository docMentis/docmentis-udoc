# UI Motion Paths

How a person sees the paths a slide's shapes move along, changes them on the slide, and
draws their own. **Proposed.** It extends the Animation tab ([UI Animation](ui-animation.md));
what an edit writes is the engine's design, Presentation Motion Paths.

## On the slide

While the Animation tab or the Animation Pane is open, each path of the slide in hand is
drawn over it, beside the click marks: a dashed line from the shape's middle, a dot where
it starts and an arrow where it ends. It is an overlay of the editor's own
(`udoc:motion-paths`), so udoc-ui changes nothing. Pressing a path picks its animation, as
its mark does.

A path picked has handles, and an outline of the shape where the path leaves it:

- **An open path has one at its end.** Dragging it turns and stretches the whole path
  about its start, so one drag sets both how far and which way, for a line, an arc or a
  wave alike. Shift keeps it to steps of 45 degrees.
- **A closed path has a box**, whose handles make it larger or smaller about its start.
- **The start stays on the shape.** A path that starts off it makes the shape jump as it
  plays. One a file starts so keeps its start.
- The path follows the pointer, and letting go writes it, one undo step, and plays it
  once. Escape puts it back.

**Effect Options** gets **Reverse Path**: the same way, walked from its end, so the shape
starts out there and comes home. A path that was turned marks none of its directions,
and picking one gives it that one, as long as it first was.

## Drawing one

**Custom Path** heads Motion Paths in Animation and Add Animation, with three kinds:

| Kind     | Drawn by                                                                  |
| -------- | ------------------------------------------------------------------------- |
| Line     | a click, or a drag, to where the shape should go                          |
| Curve    | a click for each point, the curve passing through them all                |
| Freeform | a click for each corner, or the button held down to draw by hand, or both |

PowerPoint has a fourth, Scribble, which is Freeform held down.

- **It starts at the shape**, and the line to the pointer shows from the first move. With
  several shapes picked it is drawn from the first, and each goes the same way from where
  it stands.
- **A double click or Enter ends it**, a click on its start closes it, Backspace takes the
  last point back, and Escape gives up. Nothing is written until it ends; then the
  animation and its path are one undo step, played once.
- **An overlay over the slide takes the presses while it lasts**, as cropping an image
  does. The canvas's own click-by-click tools draw a PDF's annotations alone.
- A line drawn by hand is thinned to the points it needs.

## The geometry

Turning, stretching, reversing and drawing are functions of a path and points, with no
page, in udoc-tools beside the names (`motion-path.ts`). The agent's tools need them too,
and the editor takes them through `@docmentis/udoc-tools/internal`.

## The agent's tools

`create_animations`, `replace_animations` and `patch_animations` take a `path`: its
`points` in points from where the shape stands, as `moves` is read, and whether it is
`curved`, `closed` or walked `backwards`. `read_animations` gives a custom one back the
same way. So an agent can send a picture just as far as the slide has room, which it
could only avoid until now.

## Order

1. The engine's path, its patch and Custom Path.
2. The paths on the slide, their handles and Reverse Path.
3. Drawing.
4. The agent's tools.

Later: moving a path's points one by one (PowerPoint's Edit Points), turning a closed
path, locking a path to the slide, and changing a path by keyboard.

## Tests

- The geometry, on its own: each drag and drawing, and reversing twice giving the first.
- In Chrome: each handle and each kind drawn, at several zooms, with a turned page and by
  touch; undone; Escape at every step; several shapes at once.
- `npm run e2e -- mcp`: a path given over MCP, saved, opened and read back.
- By agents: a picture sent to a place named in words, staying on the slide.
