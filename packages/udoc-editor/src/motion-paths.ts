// The paths a slide's shapes move along, while the Animation tab or the Animation
// Pane is open: each a line over the slide from the middle of its shape, with a dot
// where it starts and an arrow where it ends. Pressing one picks its animations, as
// their mark does, and one picked has handles: an open path one at the end away from
// its shape, which turns and stretches it, a closed one those of a box, which make
// it larger or smaller.
import type { AnimationId, Path, Point, Rect } from "@docmentis/udoc-wasm";
import {
    comesHome,
    DRAG_THRESHOLD,
    pathBounds,
    pathCloses,
    pathEnd,
    pathHandles,
    pathStart,
    stretchedPath,
    subscribeSelector,
    turnedPath,
} from "@docmentis/udoc-ui/internal";
import type { PathHandle } from "@docmentis/udoc-ui/internal";
import type { OverlayFrame, OverlayItem } from "@docmentis/udoc-ui";
import { actedAnimations, motionPaths } from "./animation-edits.js";
import type { DrawnPath } from "./animation-edits.js";
import { animationLabel } from "./animation-gallery.js";
import { animationTarget } from "./animation-labels.js";
import type { EditHost } from "./edit-client.js";
import type { I18n } from "./i18n/index.js";
import { createPathLine, offsetAt, pathLayer, pathPlace, placed, ring, svg } from "./path-line.js";
import type { PathPlace } from "./path-line.js";
import type { SlideAnimations } from "./slide-animations.js";
import { editState } from "./state.js";

const OVERLAY_ID = "udoc:motion-paths";

/** A handle's radius, or half its side, and how far from it a press still takes it,
 *  in CSS px. The selection's own are as large. */
const HANDLE = 4;
const HANDLE_HIT = 12;

/** What a drag takes hold of: a path's far end, or a handle of its box. */
type Grip = "end" | PathHandle;

const CURSORS: Readonly<Record<Grip, string>> = {
    end: "move",
    nw: "nwse-resize",
    n: "ns-resize",
    ne: "nesw-resize",
    e: "ew-resize",
    se: "nwse-resize",
    s: "ns-resize",
    sw: "nesw-resize",
    w: "ew-resize",
};

/** What of a path is held, and where to, as an offset it goes. */
interface Held {
    readonly grip: Grip;
    at: Point;
}

/** A path being dragged, or let go and on its way into the document. */
interface Drag extends Held {
    readonly ids: readonly AnimationId[];
    path: Path;
    dropped: boolean;
    /** Let the pointer go, where it is still held. */
    release(): void;
}

/** What a path is drawn from in one frame. */
interface Shown {
    readonly path: Path;
    readonly place: PathPlace;
    readonly acted: boolean;
    readonly picked: boolean;
    /** What of it is held, while it is dragged. */
    readonly held: Held | null;
    readonly title: string;
}

/** The elements of one path. */
interface Drawn {
    readonly el: SVGGElement;
    /** The animations a press on it picks. */
    ids: readonly AnimationId[];
    shown: Shown;
    show(shown: Shown): void;
}

/** Whether `point` is within `corners`, those of a box, turned or not. */
function within(point: Point, corners: readonly Point[]): boolean {
    const sides = corners.map((a, index) => {
        const b = corners[(index + 1) % corners.length]!;
        return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
    });
    return sides.every((side) => side >= 0) || sides.every((side) => side <= 0);
}

/** The corners of `box`, round from the top left. */
const cornersOf = ({ x0, y0, x1, y1 }: Rect): Point[] => [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
];

/** Round more than any slide shows. */
const EVERYWHERE = cornersOf({ x0: -1e5, y0: -1e5, x1: 1e5, y1: 1e5 });

/** Where `grip` of `path` is, as an offset the path goes: one `held`, which a drag
 *  past the start puts on the other side, on the side it is held to. */
function gripAt(path: Path, grip: Grip, held: Held | null = null): Point {
    if (grip === "end") {
        const [start, end] = [pathStart(path), pathEnd(path)];
        if (!held) return comesHome(path) ? start : end;
        const off = ({ x, y }: Point): number => Math.hypot(x - held.at.x, y - held.at.y);
        return off(start) < off(end) ? start : end;
    }
    const { x0, y0, x1, y1 } = pathBounds(path);
    const side = (
        before: number,
        after: number,
        said: "w" | "e" | "n" | "s" | null,
        at: number | undefined,
    ): number => {
        if (!said) return (before + after) / 2;
        const first = at === undefined ? said === "w" || said === "n" : Math.abs(at - before) < Math.abs(at - after);
        return first ? before : after;
    };
    return {
        x: side(x0, x1, grip.includes("w") ? "w" : grip.includes("e") ? "e" : null, held?.at.x),
        y: side(y0, y1, grip.includes("n") ? "n" : grip.includes("s") ? "s" : null, held?.at.y),
    };
}

/** Keep the paths drawn over the slide, each changed by `write`, which says whether
 *  it was. Returns the teardown. */
export function mountMotionPaths(
    host: EditHost,
    i18n: I18n,
    animations: SlideAnimations,
    write: (ids: readonly AnimationId[], path: Path) => Promise<boolean>,
): () => void {
    const { store } = host;
    let drag: Drag | null = null;
    /** The layer they are drawn in, and each by the first of its animations. */
    let layer: SVGSVGElement | null = null;
    const drawn = new Map<AnimationId, Drawn>();
    let clips = 0;

    const redraw = (): void => {
        // Beside the marks and under them: registered whenever they are.
        const shown = editState(store.getState()).slideAnimations;
        if (shown && shown.list.length > 0) host.setOverlay(OVERLAY_ID, items, { aboveSelection: true });
        else host.removeOverlay(OVERLAY_ID);
    };

    function items(frame: OverlayFrame): OverlayItem[] {
        const { slideAnimations: shown, pickedAnimations: picked } = editState(store.getState());
        const view = frame.views.find(({ index }) => index === shown?.index);
        if (!shown || !view) return [];
        const paths = motionPaths(shown.list).filter(({ shape }) => shown.outlines[shape]);
        if (paths.length === 0) return [];
        const acted = new Set(actedAnimations(shown, picked).map(({ id }) => id));
        const names = new Map(shown.list.map((animation) => [animation.id, animation]));
        const drawing = paths.map((path): [DrawnPath, Shown] => {
            const dragged = drag?.ids[0] === path.ids[0] ? drag : null;
            return [
                path,
                {
                    path: dragged?.path ?? path.path,
                    place: pathPlace(shown.outlines[path.shape]!, view, frame.scale),
                    acted: path.ids.some((id) => acted.has(id)),
                    picked: shown.editable && path.ids.some((id) => picked.includes(id)),
                    held: dragged && { grip: dragged.grip, at: dragged.at },
                    title: path.ids
                        .flatMap((id) => names.get(id) ?? [])
                        .map(
                            (animation) =>
                                `${animationTarget(shown, animation, i18n)}, ${animationLabel(animation, i18n)}`,
                        )
                        .join("\n"),
                },
            ];
        });
        return [
            {
                key: "paths",
                x: view.x,
                y: view.y,
                create: () => {
                    drawn.clear();
                    layer = pathLayer();
                    return layer as Element as HTMLElement;
                },
                update: () => draw(drawing),
            },
        ];
    }

    /** Draw `paths`, those picked over the others. */
    function draw(paths: readonly [DrawnPath, Shown][]): void {
        const gone = new Set(drawn.keys());
        for (const [{ ids }, shown] of paths) {
            const key = ids[0]!;
            gone.delete(key);
            const one = drawn.get(key) ?? createPath(shown);
            drawn.set(key, one);
            one.ids = ids;
            one.show(shown);
        }
        for (const key of gone) {
            drawn.get(key)!.el.remove();
            drawn.delete(key);
        }
        const over = ({ shown }: Drawn): number => (shown.picked ? 2 : shown.acted ? 1 : 0);
        const order = paths.map(([{ ids }]) => drawn.get(ids[0]!)!).sort((a, b) => over(a) - over(b));
        // One moved in the page lets go of the pointer that holds it.
        if (order.some(({ el }, index) => layer!.children[index] !== el)) layer!.append(...order.map(({ el }) => el));
    }

    function createPath(first: Shown): Drawn {
        const el = svg("g", "udoc-motion-path");
        const title = svg("title", "");
        const clip = `udoc-motion-path-${++clips}`;
        const clipping = svg("path", "", { "clip-rule": "evenodd" });
        const clipPath = svg("clipPath", "", { id: clip });
        clipPath.append(clipping);
        const line = createPathLine();
        const hit = svg("path", "udoc-motion-path__hit", { "clip-path": `url(#${clip})` });
        const box = svg("path", "udoc-motion-path__box");
        const grips = svg("g", "");
        el.append(title, clipPath, box, ...line.els, hit, grips);
        const own: Drawn = { el, ids: [], shown: first, show };
        const handles = new Map<Grip, SVGGElement>();

        // Down on a path is no press on the slide under it.
        hit.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            e.stopPropagation();
        });
        hit.addEventListener("click", (e) => {
            e.stopPropagation();
            animations.pick(own.ids);
        });

        /** The handle `grip`, dragged by a press on it. */
        function handle(grip: Grip): SVGGElement {
            const made = svg("g", "udoc-motion-path__handle");
            made.style.cursor = CURSORS[grip];
            const size = {
                x: String(-HANDLE),
                y: String(-HANDLE),
                width: String(2 * HANDLE),
                height: String(2 * HANDLE),
            };
            made.append(
                svg("circle", "udoc-motion-path__handle-hit", { r: String(HANDLE_HIT) }),
                grip === "end"
                    ? svg("circle", "udoc-motion-path__knob", { r: String(HANDLE + 1) })
                    : svg("rect", "udoc-motion-path__knob", { ...size, rx: "1" }),
            );
            made.addEventListener("pointerdown", (e) => press(e, made, own, grip));
            return made;
        }

        let said = "";
        function show(shown: Shown): void {
            own.shown = shown;
            const now = JSON.stringify(shown);
            if (now === said) return;
            said = now;
            const { path, place, picked, held } = shown;
            // One held stays as it was taken hold of, whatever it passes on the way.
            const closes = held ? held.grip !== "end" : pathCloses(path);
            el.classList.toggle("udoc-motion-path--selected", shown.acted);
            title.textContent = shown.title;
            // Where the shape is at the end it is held by.
            const ghost = picked && !closes ? gripAt(path, "end", held) : null;
            hit.setAttribute("d", line.show(path, place, { held: ghost !== null && !comesHome(path), ghost }));
            // Over its shape a press is the shape's, which is dragged by it, but for
            // a path that never leaves it.
            const around = cornersOf(pathBounds(path)).map((corner) => placed(place, corner));
            const covered = around.every((corner) => within(corner, place.outline));
            clipping.setAttribute("d", ring(EVERYWHERE) + (covered ? "" : ring(place.outline)));
            const wanted: readonly Grip[] = held ? [held.grip] : !picked ? [] : closes ? pathHandles(path) : ["end"];
            box.setAttribute("d", picked && closes ? ring(around) : "");
            for (const [grip, made] of handles) {
                if (wanted.includes(grip)) continue;
                made.remove();
                handles.delete(grip);
            }
            for (const grip of wanted) {
                const made = handles.get(grip) ?? handle(grip);
                if (!handles.has(grip)) grips.append(made);
                handles.set(grip, made);
                const { x, y } = placed(place, gripAt(path, grip, held));
                made.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
            }
        }
        return own;
    }

    /** Drag `grip` of `own` from the press `e` on `el`, its handle, until the pointer
     *  lets go, which writes the path, or Escape gives up. */
    function press(e: PointerEvent, el: SVGGElement, own: Drawn, grip: Grip): void {
        e.preventDefault();
        e.stopPropagation();
        if (e.button !== 0 || (drag && !drag.dropped)) return;
        if (drag) cancel(drag);
        const { ids } = own;
        const { path } = own.shown;
        const from = { x: e.clientX, y: e.clientY };
        const offset = (at: PointerEvent): Point => offsetAt(layer!, own.shown.place, at);
        const [was, held] = [gripAt(path, grip), offset(e)];
        let moved = false;
        // It follows the pointer from here on by the window, wherever that goes.
        const dragged: Drag = { ids, grip, at: was, path, dropped: false, release };
        drag = dragged;

        const move = (ev: PointerEvent): void => {
            if (ev.pointerId !== e.pointerId) return;
            moved ||= Math.hypot(ev.clientX - from.x, ev.clientY - from.y) >= DRAG_THRESHOLD;
            if (!moved) return;
            const { x, y } = offset(ev);
            const to = { x: was.x + x - held.x, y: was.y + y - held.y };
            const { slide } = own.shown.place;
            const next =
                grip === "end"
                    ? turnedPath(path, to, slide, ev.shiftKey)
                    : stretchedPath(path, grip, to, slide, ev.shiftKey);
            if (!next) return;
            dragged.path = next;
            dragged.at = to;
            redraw();
        };
        const up = (ev: PointerEvent): void => {
            if (ev.pointerId !== e.pointerId) return;
            release();
            if (JSON.stringify(dragged.path) === JSON.stringify(path)) return cancel(dragged);
            // Shown where it was let go until the document has it.
            dragged.dropped = true;
            write(ids, dragged.path).then(
                (written) => {
                    if (!written) cancel(dragged);
                },
                () => cancel(dragged),
            );
        };
        const lost = (ev: PointerEvent): void => {
            if (ev.pointerId === e.pointerId) cancel(dragged);
        };
        const key = (ev: KeyboardEvent): void => {
            if (ev.key !== "Escape") return;
            ev.preventDefault();
            ev.stopPropagation();
            cancel(dragged);
        };
        function release(): void {
            globalThis.removeEventListener("pointermove", move, true);
            globalThis.removeEventListener("pointerup", up, true);
            globalThis.removeEventListener("pointercancel", lost, true);
            globalThis.removeEventListener("keydown", key, true);
            if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
        }
        el.setPointerCapture(e.pointerId);
        globalThis.addEventListener("pointermove", move, true);
        globalThis.addEventListener("pointerup", up, true);
        globalThis.addEventListener("pointercancel", lost, true);
        globalThis.addEventListener("keydown", key, true);
    }

    /** Put the path of `dragged` back as the document has it. */
    function cancel(dragged: Drag): void {
        if (drag !== dragged) return;
        drag = null;
        dragged.release();
        redraw();
    }

    const unsubs = [
        subscribeSelector(
            store,
            (s) => editState(s).slideAnimations,
            (shown) => {
                // What was let go is in the document now, and what is dragged may be
                // gone from it.
                const stands = drag?.ids.every((id) => shown?.list.some((animation) => animation.id === id));
                if (drag && (drag.dropped || !stands)) cancel(drag);
                else redraw();
            },
        ),
        subscribeSelector(store, (s) => editState(s).pickedAnimations, redraw),
    ];
    redraw();
    return () => {
        for (const unsub of unsubs) unsub();
        drag?.release();
        drag = null;
        host.removeOverlay(OVERLAY_ID);
    };
}
