# UI Motion Paths

How a person sees the paths a slide's shapes move along, changes them on the slide, and
draws their own, and how an agent does. It extends the Animation tab
([UI Animation](ui-animation.md)); what an edit writes is the engine's design,
Presentation Motion Paths.

## On the slide

While the Animation tab or the Animation Panel is open, each path of the slide in hand is
drawn over it, under the click marks: a dashed line from the shape's middle, a dot where
it starts and an arrow where it ends. It is an overlay of the editor's own
(`motion-paths.ts`, `udoc:motion-paths`). Those of one click that go the same way from
one shape, as a text's paragraphs do, are one path. Pressing a path picks its
animations, as their mark does. Where it crosses its own shape a press is the shape's,
but for a path that never leaves it.

A path picked has handles, and an outline of the shape where the path takes it. The
paths of a shape that is only selected are marked, and leave its own handles clear:

- **An open path has one at its end.** Dragging it turns and stretches the whole path
  about its start, so one drag sets both how far and which way, for a line, an arc or a
  wave alike. Shift keeps it to steps of 45 degrees. A path that comes home to its shape
  is held by where it sets out instead, and turns about the shape.
- **A closed path has a box**, whose handles make it larger or smaller about its start:
  those of the sides that stand off it, as a side the start is on has nowhere to go.
  Dragged past the start it is the other way round. Shift keeps its proportions.
- **The start stays on the shape.** A path that starts off it makes the shape jump as it
  plays. One a file starts so keeps its start.
- The path follows the pointer, and letting go writes it, one undo step, and plays it
  once. Escape puts it back, and so does an edit that takes the animation away.

**Effect Options** has **Reverse Path**, where all of those acted on go along one: the
same way, walked from its end, so the shape starts out there and comes home. A path that
was turned marks none of its directions, and picking one gives it that one, as long as it
first was.

## Drawing one

**Custom Path** heads Motion Paths in Animation and Add Animation, with three kinds
(`path-drawing.ts`):

| Kind     | Drawn by                                                                  |
| -------- | ------------------------------------------------------------------------- |
| Line     | a click, or a drag, to where the shape should go                          |
| Curve    | a click for each point, the curve passing through them all                |
| Freeform | a click for each corner, or the button held down to draw by hand, or both |

PowerPoint has a fourth, Scribble, which is Freeform held down.

- **It starts at the shape**, and the line to the pointer shows from the first move, the
  slide's other paths faint under it. With several shapes picked it is drawn from the
  first, and each goes the same way from where it stands. Shift keeps the next point in
  one of eight directions from the last.
- **A double click or Enter ends it**, a click on its start closes it, Backspace takes the
  last point back, or the whole of a line drawn by hand, and Escape gives up. So does
  picking other shapes, another animation or another tab.
- **A second press where the last point is ends it**, which is what a double click makes,
  and two taps of a finger. Where one click ends a path, it is written a moment later:
  the second click of someone who doubles it would stop it playing.
- **Nothing is written until it ends.** Then the animation and its path are one undo step,
  played once: `editAnimations` takes a path for whatever its commands make, whose ids
  only the worker has in time.
- **An overlay over the slide takes the presses while it lasts** (`udoc:path-drawing`), as
  cropping an image does. The canvas's own click-by-click tools draw a PDF's annotations
  alone.
- A curve is a centripetal Catmull-Rom spline, which neither loops nor overshoots where
  points stand unevenly. A line drawn by hand is thinned to the points it needs.

## The geometry

Turning, stretching, reversing and drawing are functions of a path and points, with no
page, in udoc-tools beside the names (`motion-path.ts`). They reckon on the slide's own
width and height, as a path's fractions of them are not the same across as down. The
agent's tools need them too, and the editor takes them through
`@docmentis/udoc-tools/internal`. How a path looks, one drawn or one the slide has, is
`path-line.ts`.

## The agent's tools

`create_animations`, `replace_animations` and `patch_animations` take a `path`: its
`points` in points from where the shape stands, as `moves` is read, whether it is
`curved`, `closed` or walked `backwards`, and where it starts, `from`, if not where the
shape stands. The editor draws none that starts elsewhere, though it keeps the start of
one that does. `read_animations` gives a custom one back the same way
([Tools Animations](tools-animations.md)). So an agent can send a picture just as far as
the slide has room, which it could only avoid until then.

## Order

1. The engine's path, its patch and Custom Path. Built.
2. The paths on the slide, their handles and Reverse Path. Built.
3. Drawing. Built.
4. The agent's tools. Built.

Later: moving a path's points one by one (PowerPoint's Edit Points), turning a closed
path, locking a path to the slide, and changing a path by keyboard.

## Tests

- The geometry, on its own: each drag and drawing, and reversing twice giving the first.
- In Chrome: each handle and each kind drawn, at several zooms and by touch; undone;
  Escape at every step; several shapes at once; the animation taken away meanwhile. What
  the slide shows after each is what the saved file has.
- `npm run e2e -- mcp`: a path given over MCP, saved, opened and read back.
- By agents: a picture sent to a place named in words, staying on the slide.
