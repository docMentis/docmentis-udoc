// Drawing a motion path on its slide: a line by a click or a drag to where the shape
// should go, a curve by a click for each point, and a free form by a click for each
// corner, the button held to draw by hand, or both. It starts at the shape and runs
// on to the pointer; a second click where the last one was, or Enter, ends it, one on
// its start closes it, Backspace takes the last point back and Escape gives up. While
// it lasts an overlay over the slide takes the presses, as cropping an image does,
// and nothing is written until it ends.
import type { Path, Point } from "@docmentis/udoc-wasm";
import {
    DRAG_THRESHOLD,
    pathEnd,
    pathThrough,
    steppedTo,
    subscribeSelector,
    thinned,
} from "@docmentis/udoc-ui/internal";
import type { UIState } from "@docmentis/udoc-ui/internal";
import type { OverlayFrame, OverlayItem } from "@docmentis/udoc-ui";
import { drawnFor } from "./animation-edits.js";
import type { GalleryMenu } from "./animation-edits.js";
import type { EditHost } from "./edit-client.js";
import { createPathLine, offsetAt, pathLayer, pathPlace, placed, svg } from "./path-line.js";
import type { PathLine, PathPlace } from "./path-line.js";
import { editState } from "./state.js";

const OVERLAY_ID = "udoc:path-drawing";

/** The way a path is drawn. */
export type DrawnKind = "line" | "curve" | "freeform";

/** Drawing a path, mounted into a shell. */
export interface PathDrawing {
    /** Draw a path of `kind` for what `menu` acts on. */
    start(kind: DrawnKind, menu: GalleryMenu): void;
    /** Give up the one being drawn, if one is. */
    cancel(): void;
}

/** How near a point a press is on it, in CSS px, a finger's less exact. */
const NEAR = { mouse: 7, touch: 16 } as const;

/** How far a line drawn by hand may be from where the pointer went, in CSS px. */
const THINNED = 1;

/** How long after the one click that ends a path it is written, in milliseconds: a
 *  second click of the same is over by then, and none on the slide. */
const SETTLED = 350;

/** How long a path written is left drawn at most, in milliseconds, where the slide
 *  doesn't come to have it. */
const WRITTEN = 1000;

/** Round more than any slide shows. */
const EVERYWHERE = { x: "-100000", y: "-100000", width: "200000", height: "200000" } as const;

const START: Point = { x: 0, y: 0 };

/** The button, or the finger, down while a path is drawn. */
interface Press {
    readonly pointer: number;
    /** Where it went down, on the page, and as an offset the path goes. */
    readonly from: { readonly x: number; readonly y: number };
    readonly at: Point;
    /** Where it has been since it began to draw by hand. */
    hand: Point[] | null;
}

/** A path being drawn. */
interface Drawing {
    readonly kind: DrawnKind;
    readonly menu: GalleryMenu;
    /** The shape it is drawn from, and what it depends on ({@link drawnFor}). */
    readonly shape: string;
    readonly said: string;
    /** The points put down, those of each click or of each line drawn by hand
     *  together, for Backspace to take back. */
    readonly steps: (readonly Point[])[];
    /** The pointer, where it is over the slide. */
    at: Point | null;
    /** Whether a press where the pointer is closes it. */
    closing: boolean;
    press: Press | null;
    /** The path, once it is ended, and whether it is being written. */
    ended: Path | null;
    writing: boolean;
    timer: ReturnType<typeof setTimeout> | null;
    unsubscribe(): void;
}

/** What has the slide to itself, and leaves none to draw on. */
const busy = (s: UIState): boolean => s.slidePreviewing || s.slideShowPlaying || s.pointerMode.kind === "place";

/** Draw paths over the slide, each ended one given to `write`. */
export function createPathDrawing(
    host: EditHost,
    write: (menu: GalleryMenu, path: Path) => Promise<void>,
): PathDrawing {
    const { store } = host;
    let drawing: Drawing | null = null;
    /** What it is drawn in, and where from, as of the last frame. */
    let layer: SVGSVGElement | null = null;
    let line: PathLine | null = null;
    let knobs: SVGGElement | null = null;
    let place: PathPlace | null = null;

    const redraw = (): void => {
        if (drawing) host.setOverlay(OVERLAY_ID, items, { aboveSelection: true });
    };

    function items(frame: OverlayFrame): OverlayItem[] {
        const shown = editState(store.getState()).slideAnimations;
        const view = frame.views.find(({ index }) => index === shown?.index);
        const outline = drawing && shown?.outlines[drawing.shape];
        if (!view || !outline) return [];
        const from = pathPlace(outline, view, frame.scale);
        return [{ key: "path", x: view.x, y: view.y, create, update: () => draw(from) }];
    }

    function create(): HTMLElement {
        layer = pathLayer();
        const el = svg("g", "udoc-motion-path udoc-motion-path--selected");
        line = createPathLine();
        knobs = svg("g", "");
        const cover = svg("rect", "udoc-motion-paths__cover", EVERYWHERE);
        cover.addEventListener("pointerdown", (e) => down(e, cover));
        cover.addEventListener("pointermove", move);
        cover.addEventListener("pointerup", up);
        cover.addEventListener("pointercancel", lost);
        for (const type of ["click", "dblclick", "contextmenu"]) {
            cover.addEventListener(type, (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
        }
        el.append(...line.els, knobs);
        layer.append(el, cover);
        return layer as Element as HTMLElement;
    }

    function draw(from: PathPlace): void {
        place = from;
        if (!drawing) return;
        const { steps, at, press, ended, closing } = drawing;
        const path = ended ?? through([...(press?.hand ?? []), ...(at && !closing ? [at] : [])], closing);
        line!.show(path, place, { held: false, ghost: path && !closing ? pathEnd(path) : null });
        // One at each point clicked and at the end of each line drawn by hand, and
        // one on the start while a press there closes it.
        const points = ended ? [] : [...(closing ? [START] : []), ...steps.map((step) => step.at(-1)!)];
        knobs!.replaceChildren(
            ...points.map((point) => {
                const { x, y } = placed(from, point);
                const [cx, cy] = [x.toFixed(2), y.toFixed(2)];
                return svg("circle", "udoc-motion-path__knob", { cx, cy, r: point === START ? "5" : "3" });
            }),
        );
    }

    /** The path through what is put down and `more`, null where it goes nowhere. */
    function through(more: readonly Point[], closed: boolean): Path | null {
        const { kind, steps } = drawing!;
        return pathThrough([START, ...steps.flat(), ...more], place!.slide, { curved: kind === "curve", closed });
    }

    /** Whether the points `a` and `b` are as good as one to the pointer of `e`. */
    function near(a: Point, b: Point, e: PointerEvent): boolean {
        const { width, height } = place!.slide;
        const within = e.pointerType === "touch" ? NEAR.touch : NEAR.mouse;
        return Math.hypot((a.x - b.x) * width, (a.y - b.y) * height) <= within;
    }

    const last = (): Point => drawing!.steps.at(-1)?.at(-1) ?? START;

    /** The offset the pointer of `e` is at: with Shift, one of the eight directions
     *  from the last point. */
    function pointed(e: PointerEvent): Point {
        const at = offsetAt(layer!, place!, e);
        return e.shiftKey && !drawing!.press?.hand ? steppedTo(last(), at, place!.slide) : at;
    }

    function down(e: PointerEvent, cover: SVGRectElement): void {
        // It is no press on the slide.
        e.preventDefault();
        e.stopPropagation();
        if (!drawing || drawing.ended || drawing.press || e.button !== 0) return;
        cover.setPointerCapture(e.pointerId);
        const at = offsetAt(layer!, place!, e);
        drawing.press = { pointer: e.pointerId, from: { x: e.clientX, y: e.clientY }, at, hand: null };
        follow(e);
    }

    function move(e: PointerEvent): void {
        e.stopPropagation();
        if (!drawing || drawing.ended) return;
        const { press, kind } = drawing;
        if (press && press.pointer !== e.pointerId) return;
        if (press && kind === "freeform") {
            const gone = Math.hypot(e.clientX - press.from.x, e.clientY - press.from.y) >= DRAG_THRESHOLD;
            // Begun on the point the last ended at, it goes on from there.
            if (gone) press.hand ??= near(press.at, last(), e) ? [] : [press.at];
            if (press.hand) {
                const events = e.getCoalescedEvents();
                press.hand.push(...(events.length > 0 ? events : [e]).map((one) => offsetAt(layer!, place!, one)));
            }
        }
        follow(e);
    }

    /** Have the path go on to the pointer of `e`. */
    function follow(e: PointerEvent): void {
        const { press, kind, steps } = drawing!;
        const at = offsetAt(layer!, place!, e);
        const away = press?.hand?.some((point) => !near(point, START, e)) ?? steps.length > 0;
        drawing!.closing = kind !== "line" && away && near(at, START, e);
        drawing!.at = pointed(e);
        redraw();
    }

    function up(e: PointerEvent): void {
        e.stopPropagation();
        const press = drawing?.press;
        if (!drawing || !press || press.pointer !== e.pointerId) return;
        follow(e);
        const { kind, steps, closing } = drawing;
        const at = drawing.at!;
        drawing.press = null;
        // A finger lifted is nowhere until it is down again.
        if (e.pointerType === "touch") drawing.at = null;
        if (press.hand) {
            const [, ...hand] = thinned([last(), ...press.hand], place!.slide, THINNED);
            // Closed, it goes home from where it comes near.
            while (closing && hand.length > 1 && near(hand.at(-1)!, START, e)) hand.pop();
            if (hand.length > 0) steps.push(hand);
        } else if (kind === "line") {
            if (near(at, START, e)) return redraw();
            steps.push([at]);
            return end(false, near(press.at, at, e));
        } else if (!closing) {
            const where = offsetAt(layer!, place!, e);
            // The second click of a double one, but where a line drawn by hand ends.
            if (steps.length > 0 && near(where, last(), e)) return end(false, steps.at(-1)!.length > 1);
            if (!near(where, START, e)) steps.push([at]);
        }
        if (closing) end(true, !press.hand);
        else redraw();
    }

    function lost(e: PointerEvent): void {
        if (!drawing?.press || drawing.press.pointer !== e.pointerId) return;
        drawing.press = null;
        drawing.at = null;
        redraw();
    }

    /** End the path, closed or as it is, and write it: once a second click there
     *  would be over, for one that `waits`. One that goes nowhere isn't ended. */
    function end(closed: boolean, waits = false): void {
        const ending = drawing!;
        const path = through([], closed);
        ending.at = null;
        ending.closing = false;
        if (!path) return redraw();
        ending.ended = path;
        redraw();
        const written = (): void => {
            ending.writing = true;
            const over = (): void => stop(ending);
            write(ending.menu, path).then(() => {
                if (drawing === ending) ending.timer = setTimeout(over, WRITTEN);
            }, over);
        };
        if (waits) ending.timer = setTimeout(written, SETTLED);
        else written();
    }

    function key(e: KeyboardEvent): void {
        if (!drawing) return;
        const target = e.target instanceof HTMLElement ? e.target : null;
        // A key in a field, a menu or a dialog is its own; the canvas's hidden text
        // input is no field.
        const elsewhere =
            target?.matches("input, select, textarea") && !target.classList.contains("udoc-ui__text-input");
        if (elsewhere || target?.closest('[role="menu"], [role="dialog"]')) return;
        const types = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
        if (!types && !["Enter", "Escape", "Backspace", "Delete"].includes(e.key)) return;
        // What is typed is for no shape selected, nor is Delete.
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") return stop();
        if (drawing.ended || drawing.press) return;
        if (e.key === "Enter") end(false);
        else if (e.key === "Backspace" || e.key === "Delete") {
            drawing.steps.pop();
            drawing.closing &&= drawing.steps.length > 0;
            redraw();
        }
    }

    /** Take what is drawn off the slide, where it is still `only`. */
    function stop(only = drawing): void {
        if (!drawing || drawing !== only) return;
        if (drawing.timer !== null) clearTimeout(drawing.timer);
        drawing.unsubscribe();
        drawing = null;
        host.removeOverlay(OVERLAY_ID);
    }

    return {
        start(kind, menu) {
            stop();
            const { slideAnimations, pickedAnimations } = editState(store.getState());
            const from = drawnFor(slideAnimations, pickedAnimations, menu);
            if (!from) return;
            if (store.getState().slidePreviewing) store.dispatch({ type: "STOP_SLIDE_PREVIEW" });
            if (store.getState().pointerMode.kind === "place") {
                store.dispatch({ type: "SET_POINTER_MODE", pointer: { kind: "select" } });
            }
            /** End with what it is drawn for: other shapes, or picks, or none. */
            const check = (): void => {
                const now = editState(store.getState());
                if (drawing?.writing) return;
                const said = drawnFor(now.slideAnimations, now.pickedAnimations, menu)?.said;
                if (said === from.said) redraw();
                else stop();
            };
            const unsubs = [
                // Once it is written, the slide has it to show.
                subscribeSelector(
                    store,
                    (s) => editState(s).slideAnimations,
                    () => (drawing?.writing ? stop() : check()),
                ),
                subscribeSelector(store, (s) => editState(s).pickedAnimations, check),
                subscribeSelector(store, busy, (is) => {
                    if (is && !drawing?.writing) stop();
                }),
            ];
            globalThis.addEventListener("keydown", key, true);
            drawing = {
                kind,
                menu,
                ...from,
                steps: [],
                at: null,
                closing: false,
                press: null,
                ended: null,
                writing: false,
                timer: null,
                unsubscribe() {
                    globalThis.removeEventListener("keydown", key, true);
                    for (const unsub of unsubs) unsub();
                },
            };
            redraw();
        },
        cancel: () => stop(),
    };
}
