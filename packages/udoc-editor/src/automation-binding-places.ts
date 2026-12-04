// A template's binding places, drawn over its slides — or a Word document's
// pages — from the engine's read of
// where each shows (`bindingGeometry`): brackets, a [ where a binding place
// within a paragraph begins and a ] where it ends, and a tall [ and ] either
// side of one around whole paragraphs, or of a shape a binding makes a binding
// place, each at its binding place's very edge — a choice drawn as the option
// it shows — and where binding places begin or end together, the innermost's
// as tall as its line and each around it a step taller; the binding place the
// caret is in has its brackets stronger. Every binding place the caret is in
// has a binding bar naming it, standing on top of its own opening bracket,
// left-aligned with it, and opening its popover, the binding place it stands in
// marked; bars that would overlap stack up, the outer over the inner, each
// stacked one joined to its bracket by a line straight down from its
// bottom-left corner. The binding places of the Data panel's name the pointer
// is over stand out too. Which binding places the caret is in is the engine's
// to say (the selection's `bindingPlaces`): the shapes made binding places
// around it, outermost first, and then the binding places in its text — where
// those end or begin, the caret stands at a level the arrows step through, and
// the bars show the level. A whole shape selected stands where the caret would.
// A slide binding place covers its slides whole, and is drawn as the
// thumbnails draw it: a tall [ and ] around the slides it holds that show —
// several, scrolling continuously — 5px clear of them, one around another 5px
// further out on every side, a choice of slides' part inside its choice; a
// bracket going on past the view shows no end there. Those the current slide
// — the caret's, else the one shown — is in have their brackets stronger and
// a binding bar each, on the opening bracket's top-left corner, stacked over
// the bars inside it, the brackets reaching up so their top ticks touch them.
// Unlike the thumbnails', those bars show for the current slide alone, so
// nothing makes room for them.
// A row binding place covers whole rows of a table, and is drawn as a slide
// binding place is: a tall [ and ] beside its rows, 5px clear of the table's
// edges, one around another 5px further out, a choice of rows' options and
// otherwise each with its own inside its choice, as every one shows. Its bar
// stands on its opening bracket as a binding place in text's does, for each
// one the selection is in.
// A Word document holds no slide or row binding places, and no shape a
// binding makes one: its binding places are its text's.
// None of it is the document's — it is drawn over the canvas, under the
// selection, and takes no press but the bars'. It is the document's binding markup,
// which Binding Markup shows or hides: a template shows it until it's hidden,
// and an instance none until it's asked for, so it reads as an ordinary
// document.
import {
    automates,
    BRACKET_TICK,
    bindingRings,
    bracketGap,
    coveringTick,
    holdsSlides,
    stackBars,
    subscribeSelector,
} from "@docmentis/udoc-ui/internal";
import type {
    BindingOptionRef,
    BindingOtherwiseRef,
    BindingPlaceRef,
    SlideBindingRun,
} from "@docmentis/udoc-ui/internal";
import type { OverlayFrame, OverlayItem, OverlaySource, PageView } from "@docmentis/udoc-ui";
import type {
    Binding,
    BindingGeometry,
    BindingOption,
    BindingOtherwise,
    Point,
    SelectionBox,
    SelectionGeometry,
    SelectionQuad,
    SlideBindingRange,
} from "@docmentis/udoc-wasm";
import type { ListedAlternative, ListedChoice } from "./components/BindingPlacePopover.js";
import { bindingPlacesOf } from "./caret-binding-places.js";
import type { EditHost } from "./edit-client.js";
import { rowRings } from "./row-binding-rings.js";
import { slideBindingRuns } from "./slide-binding-runs.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import { bindingMarkupShown, editState } from "./state.js";

const OVERLAY_ID = "udoc:binding-places";
const SVG_NS = "http://www.w3.org/2000/svg";

/** How far a bracket's ends reach in towards what it holds, CSS px, a binding
 *  place within a paragraph's and one around whole paragraphs' alike. */
const TICK = 5;

/** How much further above and below its line a bracket reaches for each binding
 *  place inside its own that begins or ends with it, CSS px. */
const NEST_STEP = 5;

/** Two brackets whose edges are nearer than this across stand on one
 *  another, CSS px. */
const COINCIDE = 1.5;

/** How far past the view a slide binding place's bracket runs on where its
 *  slides go on beyond it in a continuous view, CSS px: no end of it shows. */
const BEYOND = 100_000;

/** The deck's slide binding places, as the overlay draws them on the canvas. */
export interface SlideBindingPlaceSource {
    /** The slide binding places, as last read. */
    ranges(): readonly SlideBindingRange[];
    /** Open the popover of slide binding place `id` — or a choice of slides'
     *  option or otherwise — whose binding bar, at `item`, was pressed. */
    open(id: string, item: DOMRect): void;
}

/** A binding place as the overlay reads it — or the option or otherwise a
 *  choice shows, drawn as one inside its choice: its id — the container's
 *  around a binding place in text, the shape's a binding makes a binding
 *  place, the option's or otherwise's own — what it binds or is kept for, what
 *  it is, and where it shows. */
export interface BindingPlaceGeometry {
    readonly id: string;
    readonly binding: Binding;
    /** Within a paragraph, around whole paragraphs, a shape, or whole rows of
     *  a table — a row binding place, or a choice of rows' option or
     *  otherwise. */
    readonly level: "span" | "block" | "shape" | "rows";
    readonly quads: readonly SelectionQuad[];
    /** For the option or otherwise a choice shows, the choice's id; absent for
     *  a binding place. */
    readonly choice?: string;
}

/** The binding place the caret is in, as the overlay marks it. */
export interface CurrentBindingPlace {
    readonly geometry: BindingPlaceGeometry;
    readonly page: number;
}

/** The engine's `geometry` of a binding place, as the overlay reads it: the
 *  binding place, and after a choice the option it shows, at its level. */
function bindingPlaceGeometry(
    geometry: BindingGeometry<BindingPlaceRef, BindingOptionRef, BindingOtherwiseRef>,
): BindingPlaceGeometry[] {
    const { bindingPlace, binding, quads, shown } = geometry;
    if ("shape" in bindingPlace) return [{ id: bindingPlace.shape.id, binding, level: "shape", quads }];
    // A row binding place, and each part of a choice of rows, its own: every
    // one shows.
    if ("rows" in bindingPlace) return [{ id: bindingPlace.rows.id, binding, level: "rows", quads }];
    // A slide binding place covers its slides whole: it shows in the
    // thumbnail strip, and no slide's geometry holds it.
    if ("slides" in bindingPlace) return [];
    const { id, level } = bindingPlace.text;
    const place: BindingPlaceGeometry = { id, binding, level, quads };
    if (!shown) return [place];
    if ("option" in shown) {
        const { option } = shown;
        const alternative = { option: option.binding };
        return [place, { id: alternativeId(option.id), binding: alternative, level, quads: option.quads, choice: id }];
    }
    const { otherwise } = shown;
    const alternative = { otherwise: {} };
    return [
        place,
        { id: alternativeId(otherwise.id), binding: alternative, level, quads: otherwise.quads, choice: id },
    ];
}

/** The id of a choice's option or otherwise, in text, of slides or of rows. */
export function alternativeId(alternative: BindingOptionRef | BindingOtherwiseRef): string {
    if ("text" in alternative) return alternative.text.id;
    return "slides" in alternative ? alternative.slides.id : alternative.rows.id;
}

/** The choice in text `choice` names, as the popover lists it: its options,
 *  from its entry in the document's binding report, and the one shown, from
 *  its geometry on page `page` — or null where the document holds no such
 *  choice with options. */
export async function listChoice(host: EditHost, choice: string, page: number): Promise<ListedChoice | null> {
    const plane = host.store.getState().currentPlane;
    const [report, geometry] = await Promise.all([
        host.client.automationBindings(),
        host.client.bindingGeometry(plane, page),
    ]);
    const place = report?.entries
        .map((entry) => ("place" in entry ? entry.place : null))
        .find((place) => place !== null && "text" in place.bindingPlace && place.bindingPlace.text.id === choice);
    if (!place) return null;
    const options = place.options ?? [];
    const otherwise = place.otherwise ?? null;
    const first: ListedAlternative | null = options[0] ? { option: options[0].id } : otherwise ? { otherwise } : null;
    if (!first) return null;
    const shown = geometry.find(({ bindingPlace }) => "text" in bindingPlace && bindingPlace.text.id === choice)?.shown;
    const listed: ListedAlternative | null = shown
        ? "option" in shown
            ? { option: shown.option.id }
            : { otherwise: shown.otherwise.id }
        : null;
    return { options, otherwise, shown: listed ?? first };
}

/** The choice of rows `id` is, or is an option or the otherwise of, as the
 *  popover lists it: its options and its otherwise, from its entry in the
 *  deck's binding report, and as shown — every part shows — the one of them
 *  among `here`, the binding places the selection is in, else the one `id`
 *  names, else its first. Null where `id` is in no choice of rows. */
export async function listRowChoice(
    host: EditHost,
    id: string,
    here: readonly string[],
): Promise<{ choice: string; listed: ListedChoice } | null> {
    const report = await host.client.automationBindings();
    const place = report?.entries
        .map((entry) => ("place" in entry ? entry.place : null))
        .find(
            (place) =>
                place !== null &&
                "rows" in place.bindingPlace &&
                "choice" in place.binding &&
                (place.bindingPlace.rows.id === id ||
                    (place.options ?? []).some((option) => alternativeId(option.id) === id) ||
                    (place.otherwise !== undefined && alternativeId(place.otherwise) === id)),
        );
    if (!place || !("rows" in place.bindingPlace)) return null;
    const options = place.options ?? [];
    const otherwise = place.otherwise ?? null;
    const parts: ListedAlternative[] = [
        ...options.map(({ id }) => ({ option: id })),
        ...(otherwise ? [{ otherwise }] : []),
    ];
    const partId = (part: ListedAlternative) => alternativeId("option" in part ? part.option : part.otherwise);
    const shown =
        parts.find((part) => here.includes(partId(part))) ?? parts.find((part) => partId(part) === id) ?? parts[0];
    if (!shown) return null;
    return { choice: place.bindingPlace.rows.id, listed: { options, otherwise, shown } };
}

export interface BindingPlaces {
    /** The binding place marked: the one the caret is in, innermost, unless
     *  another around the caret is shown; or null. */
    current(): CurrentBindingPlace | null;
    /** Every binding place the caret is in, outermost first. */
    atCaret(): CurrentBindingPlace[];
    /** Mark `bindingPlace`, one the caret is in, until the caret moves. */
    show(bindingPlace: CurrentBindingPlace): void;
    /** The marked binding place's binding bar, as drawn, or null. */
    barItem(): HTMLElement | null;
    /** Read the binding places shown again — after the slide composed again
     *  with no edit to say so, as showing another of a choice's options does. */
    refresh(): void;
    /** The first binding place `pick` finds among those the caret is in,
     *  outermost first, once a read holds it — or null after `frames` frames. */
    find(
        pick: (bindingPlaces: CurrentBindingPlace[]) => CurrentBindingPlace | undefined,
        frames?: number,
    ): Promise<CurrentBindingPlace | null>;
    destroy(): void;
}

/** What the overlay shows binding places for: an open deck or Word document
 *  that is a template or an instance, being edited, not previewed, while its
 *  binding markup shows. */
export function bindingPlacesShown(host: EditHost): boolean {
    const state = host.store.getState();
    if (state.status !== "ready" || !automates(state.docType)) return false;
    if (editState(state).automationPreview) return false;
    return bindingMarkupShown(state);
}

/** The kind a binding place's binding bar names, and what follows it: its path,
 *  a repeat's item over its path, an option's values. */
export function bindingPlaceLabel(binding: Binding, i18n: I18n): string {
    const [kind, detail] = bindingPlaceParts(binding);
    const name = i18n.t(kind);
    return detail === "" ? name : `${name} · ${detail}`;
}

/** Whether `binding` is a choice's, which shows one of its options or its
 *  otherwise. */
function isChoice(binding: Binding): boolean {
    return "choice" in binding;
}

/** Whether `binding` is a choice's option's or its otherwise — one of what a
 *  choice shows, no binding place of its own. */
export function isAlternative(
    binding: Binding,
): binding is { option: BindingOption } | { otherwise: BindingOtherwise } {
    return "option" in binding || "otherwise" in binding;
}

function bindingPlaceParts(binding: Binding): [MessageKey, string] {
    if ("otherwise" in binding) return ["bindingPlace.otherwise", ""];
    if ("variable" in binding) return ["bindingPlace.variable", binding.variable.path];
    if ("repeat" in binding) return ["bindingPlace.repeat", `${binding.repeat.item} ∈ ${binding.repeat.path}`];
    if ("condition" in binding) {
        const { not, path } = binding.condition;
        return ["bindingPlace.condition", not ? `¬ ${path}` : path];
    }
    if ("choice" in binding) return ["bindingPlace.choice", binding.choice.path];
    return ["bindingPlace.when", binding.option.values.map((value) => `"${value}"`).join(", ")];
}

/** Draw the open deck's binding places, and keep the binding place the caret is
 *  in, while edit mode is mounted. `open` opens the popover of the binding
 *  place whose item on the bar is pressed; `slides` gives the deck's slide
 *  binding places, and opens one's. */
export function mountBindingPlaces(
    host: EditHost,
    i18n: I18n,
    open: (bindingPlace: CurrentBindingPlace, item: DOMRect) => void,
    slides: SlideBindingPlaceSource,
): BindingPlaces {
    const { client, store } = host;
    // What was read for each page, by `plane:page`, and which read is current.
    let read = new Map<string, readonly BindingPlaceGeometry[]>();
    let generation = 0;
    let views: readonly PageView[] = [];
    let selection: SelectionGeometry | null = null;
    // The binding places the caret is in, outermost first, as the engine
    // reports them.
    let chain: readonly string[] = [];
    let current: CurrentBindingPlace | null = null;
    // A binding place `show` marked, and where the caret stood then.
    let shown: { id: string; at: string } | null = null;
    let markedItem: HTMLElement | null = null;

    const geometryOf = (page: number): readonly BindingPlaceGeometry[] =>
        read.get(`${store.getState().currentPlane}:${page}`) ?? [];

    const source: OverlaySource = (frame) => (bindingPlacesShown(host) ? items(frame) : []);

    // The slide the author is on, whose slide binding bars show: the caret's or
    // the selected shapes', else the slide selected — a press on its thumbnail
    // or on bare slide — else the one shown.
    function currentSlide(): number {
        const state = store.getState();
        return caretPoint(selection)?.page ?? state.selectedPages[0] ?? state.pageIndex;
    }

    function draw(): void {
        host.setOverlay(OVERLAY_ID, source);
    }

    function ask(): void {
        if (!bindingPlacesShown(host)) return;
        const plane = store.getState().currentPlane;
        for (const { index } of views) {
            const key = `${plane}:${index}`;
            if (read.has(key)) continue;
            read.set(key, []);
            const asked = generation;
            void client.bindingGeometry(plane, index).then((geometry) => {
                if (asked !== generation) return;
                read.set(key, geometry.flatMap(bindingPlaceGeometry));
                findCurrent();
                draw();
            });
        }
    }

    // A change can move every binding place: the pages shown are read again,
    // keeping what they showed until the new land.
    function readAgain(): void {
        const shown = read;
        generation += 1;
        read = new Map();
        ask();
        for (const [key, geometry] of shown) if (read.get(key)?.length === 0) read.set(key, geometry);
    }

    function atCaret(): CurrentBindingPlace[] {
        const at = caretPoint(selection);
        if (!at || !bindingPlacesShown(host)) return [];
        const geometries = geometryOf(at.page);
        return chain.flatMap((id) => {
            const geometry = geometries.find((bindingPlace) => bindingPlace.id === id);
            return geometry ? [{ geometry, page: at.page }] : [];
        });
    }

    function findCurrent(): void {
        const bindingPlaces = atCaret();
        const at = caretKey(selection);
        if (shown && shown.at !== at) shown = null;
        current =
            (shown && bindingPlaces.find((bindingPlace) => bindingPlace.geometry.id === shown?.id)) ??
            bindingPlaces.at(-1) ??
            null;
    }

    /** The deck's slide binding places as the frame shows them: each one's
     *  brackets, as polylines, around the slides it holds that show, a step
     *  further out for each ring inside it ({@link bindingRings}), stronger
     *  where it holds `current` or the Data panel's name `hovered` names it;
     *  and for each one `current` is in, where its bar stands — on its
     *  opening bracket's top-left corner, stacked over the bars inside it
     *  beginning on the same slide, the bracket reaching up to it. Where the
     *  view scrolls continuously, a bracket going on past the slides shown
     *  shows no end there; a view of one slide at a time closes each bracket
     *  around the slide it shows. */
    function slideBindingMarks(
        frame: OverlayFrame,
        current: number,
        hovered: ReadonlySet<string>,
    ): {
        lines: { points: Point[]; current: boolean }[];
        bars: { run: SlideBindingRun; anchor: Point }[];
    } {
        const runs = slideBindingRuns(slides.ranges(), (binding) => bindingPlaceLabel(binding, i18n));
        const rings = bindingRings(runs);
        // One slide at a time: no slide to go on to shows past it.
        const paged = store.getState().scrollMode === "spread";
        type Held = {
            run: SlideBindingRun;
            ring: number;
            first: number;
            x0: number;
            x1: number;
            top: number;
            bottom: number;
            openTop: boolean;
            openBottom: boolean;
        };
        const held: Held[] = [];
        for (const run of runs) {
            if (!holdsSlides(run)) continue;
            const views = frame.views.filter((view) => run.start <= view.index && view.index < run.end);
            if (views.length === 0) continue;
            const ring = rings.get(run.id) ?? 0;
            const gap = bracketGap(ring);
            held.push({
                run,
                ring,
                first: Math.min(...views.map((view) => view.index)),
                x0: Math.min(...views.map((view) => view.x)) - gap,
                x1: Math.max(...views.map((view) => view.x + view.width)) + gap,
                top: Math.min(...views.map((view) => view.y)) - gap,
                bottom: Math.max(...views.map((view) => view.y + view.height)) + gap,
                openTop: !paged && !views.some((view) => view.index === run.start),
                openBottom: !paged && !views.some((view) => view.index === run.end - 1),
            });
        }
        const holds = (one: Held) => one.run.start <= current && current < one.run.end;
        // The current slide's, by the first slide of each that shows: their
        // bars stacked innermost first, each bracket reaching up to its bar.
        const bars: { run: SlideBindingRun; anchor: Point }[] = [];
        const beginning = new Map<number, Held[]>();
        for (const one of held.filter(holds)) {
            const at = beginning.get(one.first) ?? [];
            at.push(one);
            beginning.set(one.first, at);
        }
        for (const group of beginning.values()) {
            group.sort((a, b) => a.ring - b.ring || Number(b.run.part) - Number(a.run.part));
            const bottoms = stackBars(group.map((one) => one.top));
            group.forEach((one, index) => {
                const bottom = bottoms[index]!;
                if (!one.openTop) one.top = bottom;
                bars.push({ run: one.run, anchor: { x: one.x0, y: bottom } });
            });
        }
        const lines = held.flatMap((one) => {
            const isCurrent = holds(one) || hovered.has(one.run.id);
            const top = one.openTop ? one.top - BEYOND : one.top;
            const bottom = one.openBottom ? one.bottom + BEYOND : one.bottom;
            const side = (x: number, inward: number): Point[] => [
                ...(one.openTop ? [] : [{ x: x + inward * BRACKET_TICK, y: top }]),
                { x, y: top },
                { x, y: bottom },
                ...(one.openBottom ? [] : [{ x: x + inward * BRACKET_TICK, y: bottom }]),
            ];
            return [
                { points: side(one.x0, 1), current: isCurrent },
                { points: side(one.x1, -1), current: isCurrent },
            ];
        });
        return { lines, bars };
    }

    function items(frame: OverlayFrame): OverlayItem[] {
        const brackets: Bracket[] = [];
        // Each binding place's opening bracket, by page and id — where its
        // binding bar stands.
        const opened = new Map<string, number>();
        // The binding places of the Data panel's name the pointer is over stand
        // out as the caret's does.
        const state = store.getState();
        const hovered = new Set(state.activePanel === "data" ? state.dataHover : []);
        const { lines: slideLines, bars: slideBars } = slideBindingMarks(frame, currentSlide(), hovered);
        for (const view of frame.views) {
            const at = (p: Point) => ({ x: view.x + p.x * frame.scale, y: view.y + p.y * frame.scale });
            const geometries = geometryOf(view.index);
            const rings = rowRings(geometries, view.index);
            // A choice draws as the option it shows, which holds all it shows
            // and comes next: the choice's brackets would only stand on the
            // option's. The option stands out where the choice does, and the
            // choice's bar stands on the option's bracket.
            let choice = null as { id: string; isMarked: boolean; isCurrent: boolean } | null;
            for (const [index, geometry] of geometries.entries()) {
                const quads = geometry.quads.filter((quad) => quad.page === view.index);
                if (quads.length === 0) continue;
                const isMarked =
                    (current?.geometry.id === geometry.id && current.page === view.index) || !!choice?.isMarked;
                const isCurrent = isMarked || hovered.has(geometry.id) || !!choice?.isCurrent;
                const held = choice;
                choice = null;
                // A choice of rows shows every part, each inside it: it has
                // brackets of its own.
                const next = geometries[index + 1];
                if (geometry.level !== "rows" && isChoice(geometry.binding) && next && isAlternative(next.binding)) {
                    choice = { id: geometry.id, isMarked, isCurrent };
                    continue;
                }
                const corners = quads.flatMap((quad) => quad.points.map(at));
                const [open, close] =
                    geometry.level === "span"
                        ? spanBrackets(quads[0]!.points.map(at), quads.at(-1)!.points.map(at))
                        : geometry.level === "rows"
                          ? rowBrackets(corners, rings.get(geometry.id) ?? 0)
                          : blockBrackets(corners);
                for (const bracket of [open, close]) brackets.push({ ...bracket, current: isCurrent });
                const opening = brackets.length - 2;
                opened.set(`${view.index}:${geometry.id}`, opening);
                if (held) opened.set(`${view.index}:${held.id}`, opening);
            }
        }
        const levels = nestLevels(brackets);
        brackets.forEach((bracket, index) => grow(bracket, levels[index]!));
        const out: OverlayItem[] = [];
        if (brackets.length > 0 || slideLines.length > 0) {
            out.push({
                key: "bindingPlaces",
                x: 0,
                y: 0,
                create: () => {
                    const el = document.createElement("div");
                    el.className = "udoc-binding-places";
                    el.setAttribute("aria-hidden", "true");
                    const svg = document.createElementNS(SVG_NS, "svg");
                    svg.append(document.createElementNS(SVG_NS, "g"));
                    el.appendChild(svg);
                    return el;
                },
                update: (el) => {
                    const [group] = (el.firstElementChild as SVGSVGElement).children;
                    const polylines = pooled(group!, "polyline", brackets.length + slideLines.length);
                    brackets.forEach((bracket, index) => {
                        polylines[index]!.setAttribute("points", bracketPoints(bracket));
                        polylines[index]!.setAttribute("class", classOf("udoc-binding-place-bracket", bracket.current));
                    });
                    slideLines.forEach((line, index) => {
                        const polyline = polylines[brackets.length + index]!;
                        polyline.setAttribute("points", line.points.map((p) => `${p.x},${p.y}`).join(" "));
                        polyline.setAttribute("class", classOf("udoc-binding-place-bracket", line.current));
                    });
                },
            });
        }
        // A binding bar for every slide binding place the current slide is in,
        // where it stands stacked, then for every binding place the caret is
        // in, each on top of its own opening bracket; the binding place the
        // caret stands in marked.
        const bars: Bar[] = [
            ...slideBars.map(({ run, anchor }) => ({
                id: `slides:${run.id}`,
                label: run.label,
                press: (item: DOMRect) => slides.open(run.id, item),
                anchor,
                // The current slide's: its brackets drawn stronger.
                strong: true,
                current: false,
                placed: true,
            })),
            ...atCaret().flatMap((bindingPlace) => {
                const opening = opened.get(`${bindingPlace.page}:${bindingPlace.geometry.id}`);
                if (opening === undefined) return [];
                const isCurrent = current?.geometry.id === bindingPlace.geometry.id;
                return [
                    {
                        id: bindingPlace.geometry.id,
                        label: bindingPlaceLabel(bindingPlace.geometry.binding, i18n),
                        press: (item: DOMRect) => open(bindingPlace, item),
                        anchor: brackets[opening]!.top,
                        strong: brackets[opening]!.current,
                        current: isCurrent,
                        placed: false,
                    },
                ];
            }),
        ];
        if (bars.length > 0) {
            // What the bars name and how they look: a binding place rebound
            // keeps its id but names its new binding.
            const key = JSON.stringify(bars.map((bar) => [bar.id, bar.label, bar.strong, bar.current]));
            out.push({
                key: "bars",
                x: 0,
                y: 0,
                create: () => {
                    const el = document.createElement("div");
                    el.className = "udoc-binding-bars";
                    const svg = document.createElementNS(SVG_NS, "svg");
                    svg.setAttribute("aria-hidden", "true");
                    svg.append(document.createElementNS(SVG_NS, "g"));
                    el.appendChild(svg);
                    return el;
                },
                update: (el) => {
                    const svg = el.firstElementChild as SVGSVGElement;
                    if (el.dataset.bars !== key) {
                        el.dataset.bars = key;
                        markedItem = null;
                        el.replaceChildren(
                            svg,
                            ...bars.map((bar) => {
                                const label = bar.label;
                                const item = document.createElement("button");
                                item.type = "button";
                                // In its bracket's colour, and the caret's own
                                // bold.
                                item.className = [
                                    "udoc-binding-bar",
                                    ...(bar.strong ? ["udoc-binding-bar--strong"] : []),
                                    ...(bar.current ? ["udoc-binding-bar--current"] : []),
                                ].join(" ");
                                item.textContent = label;
                                item.title = label;
                                if (bar.current) markedItem = item;
                                // Down on a bar is no press on the text under it,
                                // and the press that opens the popover no press
                                // outside it.
                                item.addEventListener("pointerdown", (e) => e.stopPropagation());
                                item.addEventListener("click", (e) => {
                                    e.stopPropagation();
                                    bar.press(item.getBoundingClientRect());
                                });
                                return item;
                            }),
                        );
                    }
                    const items = [...el.querySelectorAll<HTMLElement>(".udoc-binding-bar")];
                    // Each on its opening bracket's top-left corner, covering
                    // its top tick.
                    const boxes = bars.map((bar, index) => {
                        const corner = coveringTick(bar.anchor, bar.strong);
                        return {
                            left: corner.x,
                            bottom: corner.y,
                            width: items[index]!.offsetWidth,
                            height: items[index]!.offsetHeight,
                        };
                    });
                    // A slide binding place's bar stands where its stacking put
                    // it; the caret's stack as they would overlap.
                    const loose = bars.flatMap((bar, index) => (bar.placed ? [] : [index]));
                    const stackedLoose = stacked(loose.map((index) => boxes[index]!));
                    const placed = boxes.map((box, index) => {
                        const at = loose.indexOf(index);
                        return at < 0 ? box : stackedLoose[at]!;
                    });
                    const leaders: { from: Point; to: Point; strong: boolean }[] = [];
                    placed.forEach((box, index) => {
                        const item = items[index]!;
                        const bar = bars[index]!;
                        item.style.left = `${box.left}px`;
                        item.style.top = `${box.bottom - box.height}px`;
                        // Stacked off its binding place, a line straight down
                        // from its bottom to its opening bracket's top, on
                        // the bracket's edge.
                        if (!bar.placed && box.bottom < boxes[index]!.bottom - 0.5) {
                            leaders.push({
                                from: { x: bar.anchor.x, y: box.bottom },
                                to: bar.anchor,
                                strong: bar.strong,
                            });
                        }
                    });
                    pooled(svg.firstElementChild!, "line", leaders.length).forEach((line, index) => {
                        const leader = leaders[index]!;
                        line.setAttribute("x1", `${leader.from.x}`);
                        line.setAttribute("y1", `${leader.from.y}`);
                        line.setAttribute("x2", `${leader.to.x}`);
                        line.setAttribute("y2", `${leader.to.y}`);
                        line.setAttribute(
                            "class",
                            leader.strong
                                ? "udoc-binding-bar-leader udoc-binding-bar-leader--strong"
                                : "udoc-binding-bar-leader",
                        );
                    });
                },
            });
        }
        return out;
    }

    const unsubs = [
        client.onPageViews((frame) => {
            views = frame.views;
            ask();
        }),
        client.onSelection((state) => {
            const slideBefore = currentSlide();
            selection = state.local;
            const before = [current?.geometry.id, ...chain].join();
            chain = bindingPlacesOf(state.properties);
            findCurrent();
            if ([current?.geometry.id, ...chain].join() !== before || currentSlide() !== slideBefore) draw();
        }),
        client.onDocumentChanged(readAgain),
        client.onFontsRefreshed(readAgain),
        subscribeSelector(
            store,
            (s) => s.docGeneration,
            () => {
                generation += 1;
                read = new Map();
                current = null;
            },
        ),
        // The Data panel's name the pointer is over, or the panel shown or not.
        subscribeSelector(store, (s) => (s.activePanel === "data" ? s.dataHover : []), draw),
        // The slide binding places read again, or another slide shown.
        subscribeSelector(store, (s) => s.slideBindingRuns, draw),
        subscribeSelector(store, (s) => s.pageIndex, draw),
        subscribeSelector(store, (s) => s.selectedPages, draw),
        // Shown or hidden as the deck becomes a template, is previewed, or an
        // instance's binding places are asked for.
        subscribeSelector(
            store,
            () => bindingPlacesShown(host),
            () => {
                ask();
                findCurrent();
                draw();
            },
        ),
    ];
    draw();

    return {
        current: () => current,
        atCaret,
        show(bindingPlace) {
            shown = { id: bindingPlace.geometry.id, at: caretKey(selection) };
            findCurrent();
            draw();
        },
        barItem: () => (markedItem?.isConnected ? markedItem : null),
        refresh: readAgain,
        async find(pick, frames = 60) {
            for (let frame = 0; frame < frames; frame++) {
                const found = pick(atCaret());
                if (found) return found;
                await new Promise((resolve) => requestAnimationFrame(resolve));
            }
            return null;
        },
        destroy() {
            for (const unsub of unsubs) unsub();
            host.removeOverlay(OVERLAY_ID);
        },
    };
}

/** Where the selection's caret stands — its focus for a range, or the first
 *  shape's box where whole shapes are selected — as a page and a page-local
 *  point. */
function caretPoint(selection: SelectionGeometry | null): { page: number; point: Point } | null {
    const box = selection?.caret ?? selection?.focus ?? null;
    if (box) return boxCenter(box);
    const quad = selection?.text[0];
    if (quad) {
        const [a, , c] = quad.points;
        return { page: quad.page, point: { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 } };
    }
    // A block of a table's cells, or its whole rows, before the frame holding
    // it.
    const cell = selection?.cells[0];
    if (cell) return boxCenter(cell);
    const object = selection?.objects[0];
    return object ? boxCenter(object) : null;
}

/** The middle of `box`, as a page and a page-local point. */
function boxCenter(box: SelectionBox): { page: number; point: Point } {
    const { rect, transform: t } = box;
    const x = (rect.x0 + rect.x1) / 2;
    const y = (rect.y0 + rect.y1) / 2;
    return {
        page: box.page,
        point: {
            x: t.scaleX * x + t.skewX * y + t.translateX,
            y: t.skewY * x + t.scaleY * y + t.translateY,
        },
    };
}

/** Where the selection's caret stands, as a key that changes when it moves. */
function caretKey(selection: SelectionGeometry | null): string {
    const at = caretPoint(selection);
    return at ? `${at.page}:${at.point.x.toFixed(2)}:${at.point.y.toFixed(2)}` : "";
}

/** A binding place's binding bar: which it names, by a key of its own, what it
 *  says, what a press on it does, its opening bracket's top end — the middle
 *  of its stroke — which the bar stands on covering its top tick, whether that
 *  bracket is drawn stronger, its stroke wider and its colour deeper, which
 *  the bar takes too, whether it is the binding place the caret stands in,
 *  and whether it stands there already stacked — a slide binding place's, its
 *  bracket reaching up to it — rather than stacked with the caret's. */
interface Bar {
    id: string;
    label: string;
    press: (item: DOMRect) => void;
    anchor: Point;
    strong: boolean;
    current: boolean;
    placed: boolean;
}

/** How far apart bars stacked one over another stand, CSS px. */
const BAR_GAP = 2;

/** Where each of `boxes` stands, outermost binding place first — each on top
 *  of its own binding place, and one that would overlap a bar nearer its
 *  binding place's text stacked up over that bar, the innermost binding place's
 *  standing where it is. */
function stacked(
    boxes: { left: number; bottom: number; width: number; height: number }[],
): { left: number; bottom: number; width: number; height: number }[] {
    const placed: { left: number; bottom: number; width: number; height: number }[] = [];
    const out = boxes.map((box) => ({ ...box }));
    for (let index = out.length - 1; index >= 0; index--) {
        const box = out[index]!;
        for (let moved = true; moved; ) {
            moved = false;
            for (const other of placed) {
                const across = box.left < other.left + other.width && other.left < box.left + box.width;
                const down = box.bottom - box.height < other.bottom && other.bottom - other.height < box.bottom;
                if (across && down) {
                    box.bottom = other.bottom - other.height - BAR_GAP;
                    moved = true;
                }
            }
        }
        placed.push(box);
    }
    return out;
}

/** One bracket of a binding place, in viewport px: the edge it stands on, from
 *  its top end to its bottom; the way in towards what it holds, a unit vector;
 *  whether it opens or closes the binding place; and whether its binding place
 *  stands out. */
interface Bracket {
    top: Point;
    bottom: Point;
    inward: Point;
    side: "open" | "close";
    current: boolean;
}

type BracketShape = Omit<Bracket, "current">;

/** A binding place within a paragraph's brackets: a [ at the start of its first
 *  quad and a ] at the end of its last, each as tall as its line. A quad's
 *  corners run top-left, top-right, bottom-right, bottom-left. */
function spanBrackets(first: Point[], last: Point[]): [BracketShape, BracketShape] {
    const [topLeft, , , bottomLeft] = first;
    const [, topRight, bottomRight] = last;
    const forward = readingWay(topLeft!, bottomLeft!);
    return [
        { top: topLeft!, bottom: bottomLeft!, inward: forward, side: "open" },
        { top: topRight!, bottom: bottomRight!, inward: { x: -forward.x, y: -forward.y }, side: "close" },
    ];
}

/** A binding place around whole paragraphs' brackets, or a shape's: a [ and a ]
 *  as tall as all its lines, or its box, at either side of them. */
function blockBrackets(corners: Point[]): [BracketShape, BracketShape] {
    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    return [
        { top: { x: left, y: top }, bottom: { x: left, y: bottom }, inward: { x: 1, y: 0 }, side: "open" },
        { top: { x: right, y: top }, bottom: { x: right, y: bottom }, inward: { x: -1, y: 0 }, side: "close" },
    ];
}

/** A row binding place's brackets: a [ and a ] as tall as its rows, beside
 *  the table, `ring` rings of row binding places inside it standing between
 *  them and its rows — as far out as a slide binding place's around its
 *  slide. */
function rowBrackets(corners: Point[], ring: number): [BracketShape, BracketShape] {
    const [open, close] = blockBrackets(corners);
    const gap = bracketGap(ring);
    return [
        { ...open, top: { x: open.top.x - gap, y: open.top.y }, bottom: { x: open.bottom.x - gap, y: open.bottom.y } },
        {
            ...close,
            top: { x: close.top.x + gap, y: close.top.y },
            bottom: { x: close.bottom.x + gap, y: close.bottom.y },
        },
    ];
}

/** The way a line reads, a unit vector, from its start edge's top and bottom:
 *  that edge turned a quarter forward — right, for a line not turned. */
function readingWay(top: Point, bottom: Point): Point {
    const length = Math.hypot(bottom.x - top.x, bottom.y - top.y);
    return length === 0 ? { x: 1, y: 0 } : { x: (bottom.y - top.y) / length, y: -(bottom.x - top.x) / length };
}

/** How many steps taller each of `brackets` stands: one more than the tallest
 *  later bracket on its side that falls on it — a binding place inside its
 *  own beginning or ending with it, as a page's binding places come each before
 *  the binding places inside it — and a binding place's two brackets alike,
 *  the taller of the two, so its [ and its ] match. `brackets` holds each
 *  binding place's opening bracket and then its closing one. The innermost
 *  stands as tall as its line, and each around it a step taller, so brackets
 *  meeting at one edge show each its own ends, none of them moved off the edge. */
function nestLevels(brackets: readonly Bracket[]): number[] {
    const levels = brackets.map(() => 0);
    // A pair grown to match can stand taller than a binding place around it at
    // the other edge, which grows again: on until nothing does.
    for (let changed = true; changed; ) {
        changed = false;
        for (let index = brackets.length - 1; index >= 0; index--) {
            const bracket = brackets[index]!;
            for (let inner = index + 1; inner < brackets.length; inner++) {
                const other = brackets[inner]!;
                if (other.side === bracket.side && fallsOn(other, bracket) && levels[inner]! >= levels[index]!) {
                    levels[index] = levels[inner]! + 1;
                    changed = true;
                }
            }
        }
        for (let open = 0; open + 1 < brackets.length; open += 2) {
            const tallest = Math.max(levels[open]!, levels[open + 1]!);
            if (levels[open] !== tallest || levels[open + 1] !== tallest) {
                levels[open] = levels[open + 1] = tallest;
                changed = true;
            }
        }
    }
    return levels;
}

/** Whether `bracket` falls on `on`: on its edge across, and beside some of it
 *  along. */
function fallsOn(bracket: Bracket, on: Bracket): boolean {
    const offset = (p: Point) => ({ x: p.x - on.top.x, y: p.y - on.top.y });
    const across = offset(bracket.top);
    if (Math.abs(across.x * on.inward.x + across.y * on.inward.y) >= COINCIDE) return false;
    const length = Math.hypot(on.bottom.x - on.top.x, on.bottom.y - on.top.y);
    if (length === 0) return false;
    const along = (p: Point) => {
        const d = offset(p);
        return (d.x * (on.bottom.x - on.top.x) + d.y * (on.bottom.y - on.top.y)) / length;
    };
    const [from, to] = [along(bracket.top), along(bracket.bottom)].sort((a, b) => a - b);
    return from! < length - COINCIDE && to! > COINCIDE;
}

/** Make `bracket` `level` steps taller, its ends that much further above
 *  and below along its edge. */
function grow(bracket: Bracket, level: number): void {
    if (level === 0) return;
    const { top, bottom } = bracket;
    const length = Math.hypot(bottom.x - top.x, bottom.y - top.y) || 1;
    const step = level * NEST_STEP;
    const dx = ((bottom.x - top.x) / length) * step;
    const dy = ((bottom.y - top.y) / length) * step;
    bracket.top = { x: top.x - dx, y: top.y - dy };
    bracket.bottom = { x: bottom.x + dx, y: bottom.y + dy };
}

/** `bracket` as a polyline's points: in along its top end, down its edge, in
 *  along its bottom end. */
function bracketPoints(bracket: Bracket): string {
    const { top, bottom, inward } = bracket;
    const reach = (p: Point) => ({ x: p.x + inward.x * TICK, y: p.y + inward.y * TICK });
    return [reach(top), top, bottom, reach(bottom)].map((p) => `${p.x},${p.y}`).join(" ");
}

/** `group`'s first `count` children, made `tag`s as needed, the rest gone. */
function pooled<K extends "polyline" | "line">(group: Element, tag: K, count: number): SVGElementTagNameMap[K][] {
    while (group.childElementCount > count) group.lastElementChild!.remove();
    while (group.childElementCount < count) group.appendChild(document.createElementNS(SVG_NS, tag));
    return [...group.children] as SVGElementTagNameMap[K][];
}

/** `base`, and its current modifier for a binding place that stands out. */
function classOf(base: string, current: boolean): string {
    return current ? `${base} ${base}--current` : base;
}
