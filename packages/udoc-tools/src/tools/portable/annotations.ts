import type {
    Annotation,
    AnnotationCommand,
    AnnotationFlags,
    AnnotationKind,
    AnnotationLineEndings,
    AnnotationMarkup,
    Color,
    DefaultAppearance,
    Page,
    Point,
    Rect,
    StampIcon,
    StandardFont,
    UDocCommand,
    UDocOutcome,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { AGENT, dateTime, xhtml } from "../../comments.ts";
import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import type { ToolContext } from "../../tool.ts";
import { box, colorOf, hex, kindOf, moveOn, point, pointOn, rectOn, resizeOn } from "./pages.ts";
import { annotation, markupOf, pageAnnotations } from "./read-pages.ts";

/** The most annotations one call acts on. */
const MOST = 500;

/** The page an annotation tool acts on, by number. */
const pageNumber = z.int().min(1).describe("The page, by number, counting from 1, as get_structure counts them.");

/** The annotations a tool acts on, by id. */
export const annotationIds = z
    .array(z.string())
    .min(1)
    .max(MOST)
    .describe("The annotations, by id, as read_pages gives them, all on the page.");

/** What an annotation tool answers: the page's annotations now. */
const annotationsNow = z.object({
    annotations: z.array(annotation).describe("The page's annotations now, as read_pages reads them, back to front."),
});

/** The page `n` names: its id and its model. Rejects with a `no_page` `ToolError` for one there isn't. */
function pageNamed(session: WasmSession, n: number): { id: string; page: Page } {
    const ids = session.portable.model.root.pageIds();
    const id = ids[n - 1];
    const page = id !== undefined ? session.portable.model.page(id).dump() : undefined;
    if (id === undefined || !page) {
        throw new ToolError("no_page", `There is no page ${n}: the document has ${ids.length}, as get_structure says.`);
    }
    return { id, page };
}

/** Every annotation on the page `id`, by its id. */
function annotationsOn(session: WasmSession, id: string): Map<string, Annotation> {
    const { portable } = session;
    const found = new Map<string, Annotation>();
    for (const annotationId of portable.model.page(id).annotations.dump()?.annotations ?? []) {
        const one = portable.model.page(id).annotation(annotationId).dump();
        if (one) found.set(annotationId, one);
    }
    return found;
}

/**
 * The annotations `ids` names on the page `page`, each once, in the order
 * given. Rejects with a `no_annotation` `ToolError` for one not on it, and,
 * where `unlocked`, with a `locked` one for one that's locked.
 */
export function annotationsNamed(
    session: WasmSession,
    page: number,
    ids: readonly string[],
    unlocked = false,
): Annotation[] {
    const { id } = pageNamed(session, page);
    const on = annotationsOn(session, id);
    const missing = ids.filter((one) => !on.has(one));
    if (missing.length > 0) {
        throw new ToolError(
            "no_annotation",
            `Page ${page} has no annotation ${missing.join(", ")}: read_pages gives the ids of its annotations.`,
        );
    }
    const named = [...new Set(ids)].map((one) => on.get(one)!);
    const locked = named.filter(({ flags }) => flags.locked);
    if (unlocked && locked.length > 0) {
        throw new ToolError(
            "locked",
            `Annotation ${locked.map(({ id }) => id).join(", ")} is locked, so it can't be moved, resized or ` +
                "deleted: update_annotations unlocks it.",
        );
    }
    return named;
}

/** `command`, on the annotations of the page `page`. */
function onAnnotations(page: string, command: AnnotationCommand): UDocCommand {
    return { portable: { editAnnotation: { page, command } } };
}

/** The page `n`'s annotations now, as an annotation tool answers. */
function answer(session: WasmSession, n: number): z.output<typeof annotationsNow> {
    return { annotations: pageAnnotations(session, pageNamed(session, n).id) };
}

// -- building one ------------------------------------------------------------

/** Room left past the ink on every side, so antialiasing isn't clipped by the rect the appearance is fitted to. */
const MARGIN = 1;
/** The side of a note's square, which the appearance generator draws its icon to fill. */
const NOTE_SIZE = 16;
/** A stamp's width and height; the appearance generator sizes its label to fill them. */
const STAMP_WIDTH = 180;
const STAMP_HEIGHT = 50;
/** The standard font a text box's text is set in, and its size. */
const TEXT_BOX_FONT: StandardFont = "helvetica";
const TEXT_BOX_SIZE = 12;
/** The miter limit the appearance generator strokes with. */
const MITER_LIMIT = 10;

const BLACK: Color = { components: [0], colorSpace: "deviceGray" };
const RED = "#FF0000";
const YELLOW = "#FFFF00";

/** The stamps a stamp can show, by name. */
const STAMPS = [
    "approved",
    "experimental",
    "notApproved",
    "asIs",
    "expired",
    "notForPublicRelease",
    "confidential",
    "final",
    "sold",
    "departmental",
    "forComment",
    "topSecret",
    "draft",
    "forPublicRelease",
] as const satisfies readonly StampIcon[];

/** What every kind takes: what it says, its color and its opacity. */
const said = {
    text: z.string().optional().describe("What it says, a paragraph a line, shown in its comment. Absent for nothing."),
    color: hex
        .optional()
        .describe("The color it's drawn in, `#RRGGBB`: yellow for a highlight or a note, red for the rest by default."),
    opacity: z.number().min(0).max(1).default(1).describe("How opaque it is, from 0 to 1."),
};

/** What a kind drawn with a line takes besides: the line's width. */
const lined = {
    lineWidth: z.number().min(0).max(100).default(2).describe("How wide its line is, in points."),
};

/** What a closed kind takes besides: its fill. */
const filled = {
    fill: hex.optional().describe("What it's filled with, `#RRGGBB`. Absent for none."),
};

const points = z.array(point).describe("Points on the page as it shows, in order.");

/** One annotation to insert, as insert_annotations takes it. */
const annotationGiven = z.discriminatedUnion("kind", [
    z.strictObject({
        kind: z.literal("note").describe("A sticky note: an icon on the page whose comment opens on a click."),
        at: point.describe("Where its icon's middle is."),
        ...said,
    }),
    z.strictObject({
        kind: z
            .literal("reply")
            .describe("A reply to a comment, which shows in its thread rather than on the page: `text` what it says."),
        to: z.string().describe("The annotation it replies to, by id."),
        text: z.string().describe("What it says, a paragraph a line."),
    }),
    z.strictObject({
        kind: z.literal("textBox").describe("Text typed on the page, in a box."),
        box: box.describe("Its box on the page."),
        text: z.string().describe("What it says, a paragraph a line."),
        color: hex.optional().describe("The color its text and border are drawn in, `#RRGGBB`: red by default."),
        opacity: said.opacity,
        ...lined,
    }),
    ...(["highlight", "underline", "strikeOut", "squiggly"] as const).map((kind) =>
        z.strictObject({
            kind: z.literal(kind).describe(`A ${kind === "strikeOut" ? "strike-out" : kind} over text.`),
            boxes: z
                .array(box)
                .min(1)
                .max(MOST)
                .describe("The boxes of the text it marks, a line each, as find_text gives a match's."),
            ...said,
        }),
    ),
    z.strictObject({
        kind: z.literal("stamp").describe("A rubber stamp: a word in a box."),
        at: point.describe("Where its middle is."),
        stamp: z.enum(STAMPS).default("draft").describe("The stamp it shows."),
        ...said,
    }),
    ...(["rectangle", "ellipse"] as const).map((kind) =>
        z.strictObject({
            kind: z.literal(kind).describe(`A ${kind} drawn on the page.`),
            box: box.describe("Its box on the page."),
            ...said,
            ...lined,
            ...filled,
        }),
    ),
    ...(["line", "arrow"] as const).map((kind) =>
        z.strictObject({
            kind: z
                .literal(kind)
                .describe(kind === "line" ? "A straight line." : "A line with an arrowhead at its end."),
            from: point.describe("Where it starts."),
            to: point.describe(kind === "line" ? "Where it ends." : "Where it ends, at its arrowhead."),
            ...said,
            ...lined,
        }),
    ),
    z.strictObject({
        kind: z.literal("polygon").describe("A closed shape of straight sides."),
        corners: points.min(3).max(MOST).describe("Its corners, in order: at least three."),
        ...said,
        ...lined,
        ...filled,
    }),
    z.strictObject({
        kind: z.literal("polyline").describe("An open line of straight segments."),
        corners: points.min(2).max(MOST).describe("Its points, in order: at least two."),
        ...said,
        ...lined,
    }),
    z.strictObject({
        kind: z.literal("ink").describe("Freehand drawing: strokes of a pen."),
        strokes: z.array(points.min(1).max(MOST)).min(1).max(MOST).describe("Its strokes, each its points in order."),
        ...said,
        ...lined,
    }),
]);

type AnnotationGiven = z.output<typeof annotationGiven>;

/** Its flags as an annotation made here sets them: the Print flag a comment carries, and none else. */
function flagsMade(reply = false): AnnotationFlags {
    return {
        invisible: false,
        hidden: false,
        print: true,
        noZoom: reply,
        noRotate: reply,
        noView: false,
        readOnly: false,
        locked: false,
        toggleNoView: false,
        lockedContents: false,
    };
}

/** The markup entries of one made `now` by `author`, saying `text`, at `opacity`, answering `to`. */
function markupMade(
    author: string,
    now: string,
    { text, opacity, to }: { text?: string | undefined; opacity?: number; to?: string },
): AnnotationMarkup {
    return {
        author,
        opacity: opacity !== undefined && opacity < 1 ? opacity : null,
        subject: null,
        richContents: text ? xhtml(text) : null,
        replyType: null,
        intent: null,
        created: now,
        popup: null,
        inReplyTo: to ?? null,
    };
}

/** The box around `at`, grown by `pad` on every side. */
function bounds(at: readonly Point[], pad: number): Rect {
    const xs = at.map((p) => p.x);
    const ys = at.map((p) => p.y);
    return {
        x0: Math.min(...xs) - pad,
        y0: Math.min(...ys) - pad,
        x1: Math.max(...xs) + pad,
        y1: Math.max(...ys) + pad,
    };
}

/** The box around both `a` and `b`. */
function union(a: Rect, b: Rect): Rect {
    return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

/** The unit vector from `from` toward `to`, or null when they coincide. */
function unit(from: Point, to: Point): Point | null {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    return length === 0 ? null : { x: dx / length, y: dy / length };
}

/**
 * The box a line of `width` through `at` inks, closed back to the first point
 * when `closed`, with the generator's butt caps and mitered joins: half the
 * width on every side, and each join's miter tip where the miter limit keeps it.
 */
function strokeBounds(at: readonly Point[], closed: boolean, width: number): Rect {
    const half = width / 2;
    const tips: Point[] = [];
    const n = at.length;
    for (let i = 0; i < n; i++) {
        if (!closed && (i === 0 || i === n - 1)) continue;
        const here = at[i]!;
        const prev = unit(here, at[(i + n - 1) % n]!);
        const next = unit(here, at[(i + 1) % n]!);
        if (!prev || !next) continue;
        const sinHalf = Math.sqrt(Math.max(0, (1 - (prev.x * next.x + prev.y * next.y)) / 2));
        if (sinHalf === 0 || 1 / sinHalf > MITER_LIMIT) continue;
        const out = unit({ x: 0, y: 0 }, { x: -(prev.x + next.x), y: -(prev.y + next.y) });
        if (!out) continue;
        tips.push({ x: here.x + (out.x * half) / sinHalf, y: here.y + (out.y * half) / sinHalf });
    }
    const inked = bounds(at, half);
    const reach = tips.length > 0 ? union(inked, bounds(tips, 0)) : inked;
    return { x0: reach.x0 - MARGIN, y0: reach.y0 - MARGIN, x1: reach.x1 + MARGIN, y1: reach.y1 + MARGIN };
}

/**
 * The rect what `kind` draws with a line of `width` inks, which its appearance
 * is clipped to: past its points by half the line, its joins' miters and its
 * line endings. Null for a kind not drawn through points.
 */
function inkRect(kind: AnnotationKind, width: number): Rect | null {
    if (typeof kind === "string") return null;
    const ends = "line" in kind ? kind.line.lineEndings : "polyLine" in kind ? kind.polyLine.lineEndings : null;
    // An arrowhead's wings run nine line widths back from the tip at 30°
    // either side, and its mitered tip about two widths past the end.
    const endReach =
        ends && (ends.start !== "none" || ends.end !== "none") ? 4.5 * Math.max(width, 1) + 2 * width + MARGIN : 0;
    if ("ink" in kind) {
        const all = kind.ink.inkList.flat();
        return all.length > 0 ? bounds(all, width / 2 + MARGIN) : null;
    }
    if ("line" in kind) {
        const line = kind.line.line;
        return line ? bounds(line, Math.max(width / 2 + MARGIN, endReach)) : null;
    }
    if ("polygon" in kind) {
        return kind.polygon.vertices.length > 0 ? strokeBounds(kind.polygon.vertices, true, width) : null;
    }
    if ("polyLine" in kind) {
        const { vertices } = kind.polyLine;
        return vertices.length > 0 ? union(strokeBounds(vertices, false, width), bounds(vertices, endReach)) : null;
    }
    return null;
}

/** A text box's `/DA`: its text in `font` at {@link TEXT_BOX_SIZE}, filled with `color`. */
function textBoxAppearance(font: string, color: Color): DefaultAppearance {
    return {
        textStyle: {
            font,
            fontSize: TEXT_BOX_SIZE,
            charSpacing: 0,
            wordSpacing: 0,
            horizontalScaling: 100,
            leading: 0,
            rise: 0,
            renderMode: "fill",
            knockout: true,
        },
        nonstrokingStyle: { brush: { solid: color }, alpha: 1, overprint: false },
        strokingStyle: {
            brush: { solid: BLACK },
            alpha: 1,
            overprint: false,
            line: {
                width: 1,
                lineCap: "butt",
                lineJoin: "miter",
                miterLimit: MITER_LIMIT,
                dashArray: null,
                dashOffset: 0,
            },
        },
        renderStyle: {
            blendMode: "normal",
            alphaIsShape: false,
            overprintMode: "default",
            renderingIntent: "relativeColorimetric",
        },
        linear: null,
    };
}

/** The subtypes a line's width is drawn for, as a PDF editor's Format controls reach. */
const LINED = new Set(["ink", "square", "circle", "line", "polygon", "polyLine", "freeText"]);

/**
 * The model annotation `given` makes on `page`, by `author`, `now`, as a PDF
 * editor's Annotate tools draw one: no id or appearance, which the insert
 * mints and generates. A text box's text is set in `font`; a reply takes the
 * rect of `parent`, the one it answers.
 */
function annotationMade(
    page: Page,
    given: AnnotationGiven,
    author: string,
    now: string,
    font: string | undefined,
    parent: Annotation | undefined,
): Annotation {
    const on = (at: { x: number; y: number }): Point => pointOn(page, at);
    if (given.kind === "reply") {
        return {
            rect: parent!.rect,
            contents: null,
            name: crypto.randomUUID(),
            modified: now,
            flags: flagsMade(true),
            color: null,
            border: null,
            borderStyle: null,
            appearance: null,
            optionalContent: null,
            kind: {
                text: {
                    markup: markupMade(author, now, { text: given.text, to: given.to }),
                    open: null,
                    icon: "comment",
                    state: null,
                    stateModel: null,
                },
            },
        };
    }
    const markup = markupMade(author, now, { text: given.text, opacity: given.opacity });
    const color = colorOf(given.color ?? (given.kind === "highlight" || given.kind === "note" ? YELLOW : RED));
    const width = "lineWidth" in given ? given.lineWidth : 0;
    const interiorColor = "fill" in given && given.fill ? colorOf(given.fill) : null;
    let rect: Rect | null = null;
    let kind: AnnotationKind;
    switch (given.kind) {
        case "note": {
            const at = on(given.at);
            const half = NOTE_SIZE / 2;
            rect = { x0: at.x - half, y0: at.y - half, x1: at.x + half, y1: at.y + half };
            kind = { text: { markup, open: null, icon: "note", state: null, stateModel: null } };
            break;
        }
        case "textBox":
            rect = rectOn(page, given.box);
            kind = {
                freeText: {
                    markup,
                    defaultAppearance: textBoxAppearance(font!, color),
                    justification: null,
                    defaultStyle: null,
                    calloutLine: null,
                    lineEnding: null,
                    borderEffect: null,
                    rectDifferences: null,
                },
            };
            break;
        case "highlight":
        case "underline":
        case "strikeOut":
        case "squiggly": {
            // Each quadrilateral in the order Acrobat writes: the upper edge,
            // then the lower, each from the text's start, as it shows.
            const quadPoints = given.boxes.map(({ x, y, width: across, height: down }) => {
                const [topLeft, topRight, bottomRight, bottomLeft] = [
                    on({ x, y }),
                    on({ x: x + across, y }),
                    on({ x: x + across, y: y + down }),
                    on({ x, y: y + down }),
                ];
                return [topLeft, topRight, bottomLeft, bottomRight] as [Point, Point, Point, Point];
            });
            // A highlight's rounded ends bulge a quarter of the text's height past it.
            const tallest = Math.max(...given.boxes.map(({ height }) => height));
            rect = bounds(quadPoints.flat(), tallest / 4 + MARGIN);
            kind = { [given.kind]: { markup, quadPoints } } as AnnotationKind;
            break;
        }
        case "stamp": {
            const at = on(given.at);
            rect = {
                x0: at.x - STAMP_WIDTH / 2,
                y0: at.y - STAMP_HEIGHT / 2,
                x1: at.x + STAMP_WIDTH / 2,
                y1: at.y + STAMP_HEIGHT / 2,
            };
            kind = { stamp: { markup, icon: given.stamp } };
            break;
        }
        case "rectangle":
        case "ellipse": {
            rect = rectOn(page, given.box);
            const shape = { markup, interiorColor, borderEffect: null, rectDifferences: null };
            kind = given.kind === "rectangle" ? { square: shape } : { circle: shape };
            break;
        }
        case "line":
        case "arrow": {
            const ends: AnnotationLineEndings | null =
                given.kind === "arrow" ? { start: "none", end: "openArrow" } : null;
            kind = {
                line: {
                    markup: { ...markup, intent: given.kind === "arrow" ? "lineArrow" : null },
                    line: [on(given.from), on(given.to)],
                    lineEndings: ends,
                    interiorColor: null,
                    leaderLength: null,
                    leaderExtension: null,
                    leaderOffset: null,
                    caption: null,
                    captionPosition: null,
                    captionOffset: null,
                },
            };
            break;
        }
        case "polygon":
            kind = { polygon: { markup, vertices: given.corners.map(on), interiorColor, borderEffect: null } };
            break;
        case "polyline":
            kind = {
                polyLine: {
                    markup,
                    vertices: given.corners.map(on),
                    lineEndings: null,
                    interiorColor: null,
                    borderEffect: null,
                },
            };
            break;
        case "ink":
            kind = { ink: { markup, inkList: given.strokes.map((stroke) => stroke.map(on)) } };
            break;
    }
    const subtype = typeof kind === "string" ? kind : Object.keys(kind)[0]!;
    return {
        rect: rect ?? inkRect(kind, width) ?? { x0: 0, y0: 0, x1: 0, y1: 0 },
        contents: null,
        name: crypto.randomUUID(),
        modified: now,
        flags: flagsMade(),
        // A text box's `/C` is its fill, not the color it's drawn in: that's its `/DA`'s.
        color: subtype === "freeText" ? null : color,
        border: null,
        borderStyle: LINED.has(subtype) ? { width, style: "solid", dash: null } : null,
        appearance: null,
        optionalContent: null,
        kind,
    };
}

/** The ids of the annotations `outcomes` says were inserted. */
function insertedIds(outcomes: readonly (UDocOutcome | undefined)[]): string[] {
    return outcomes.flatMap((outcome) => {
        if (!outcome || !("portable" in outcome) || !("annotationEdited" in outcome.portable)) return [];
        const done = outcome.portable.annotationEdited.outcome;
        return "annotationsInserted" in done ? done.annotationsInserted.ids : [];
    });
}

/** The id of the PDF's standard font `font`, where it has it. */
function standardFont(session: WasmSession, font: StandardFont): string | undefined {
    return session.portable.model.fontInfoList.dump()?.fonts.find(({ standard }) => standard === font)?.id;
}

/** Annotations inserted: the engine's `insertAnnotations`. */
export const portableInsertAnnotations = defineTool({
    name: "insert_annotations",
    description:
        "Adds annotations to a PDF's page, on top of those there, as one step to undo, as a PDF editor's " +
        "Annotate tools draw them: sticky notes, replies to a comment, text boxes, highlights, underlines and " +
        "strike-outs over text, stamps, rectangles, ellipses, lines, arrows, polygons and freehand ink, each by " +
        "the agent, now. A highlight marks the boxes find_text gives a match. Returns the ids of those it added " +
        "and the page's annotations now, as read_pages reads them.",
    input: z.strictObject({
        page: pageNumber,
        annotations: z.array(annotationGiven).min(1).max(MOST).describe("The annotations, bottom to top."),
    }),
    output: annotationsNow.extend({ ids: z.array(z.string()).describe("The ids of the annotations added, in order.") }),
    errors: ["no_page", "no_annotation"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input, context: ToolContext) => {
        const { page: n, annotations } = input as { page: number; annotations: AnnotationGiven[] };
        const { id, page } = pageNamed(session, n);
        const on = annotationsOn(session, id);
        const parents = annotations.flatMap((given) => (given.kind === "reply" ? [given.to] : []));
        const missing = parents.filter((parent) => !on.has(parent));
        if (missing.length > 0) {
            throw new ToolError(
                "no_annotation",
                `Page ${n} has no annotation ${missing.join(", ")} to reply to: read_pages gives the ids of its annotations.`,
            );
        }
        const commands: UDocCommand[] = [];
        let font = standardFont(session, TEXT_BOX_FONT);
        if (font === undefined && annotations.some(({ kind }) => kind === "textBox")) {
            font = session.mintId();
            if (font === undefined) throw new Error("No document is open to annotate.");
            commands.push({ portable: { insertStandardFont: { id: font, font: TEXT_BOX_FONT } } });
        }
        const author = context.agentName ?? AGENT;
        const now = dateTime(new Date());
        const made = annotations.map((given) =>
            annotationMade(page, given, author, now, font, given.kind === "reply" ? on.get(given.to) : undefined),
        );
        commands.push(onAnnotations(id, { insertAnnotations: { index: on.size, annotations: made } }));
        const ids = insertedIds(executeAll(session, commands));
        return { ids, ...answer(session, n) };
    },
});

/** Annotations moved: the engine's `translateAnnotations`. */
export const portableTranslateAnnotations = defineTool({
    name: "translate_annotations",
    description:
        "Moves annotations on a PDF's page, together, as one step to undo, as dragging them does: each with " +
        "everything it draws, a line's ends, a highlight's boxes, ink's strokes. Returns the page's annotations " +
        "now, as read_pages reads them.",
    input: z.strictObject({
        page: pageNumber,
        annotations: annotationIds,
        dx: z.number().describe("How far across, in points: to the right as the page shows, or left for less than 0."),
        dy: z.number().describe("How far down, in points: down as the page shows, or up for less than 0."),
    }),
    output: annotationsNow,
    errors: ["no_page", "no_annotation", "locked"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            annotations,
            dx,
            dy,
        } = input as { page: number; annotations: string[]; dx: number; dy: number };
        const ids = annotationsNamed(session, n, annotations, true).map(({ id }) => id!);
        const { id, page } = pageNamed(session, n);
        executeAll(session, [onAnnotations(id, { translateAnnotations: { ids, ...moveOn(page, dx, dy) } })]);
        return answer(session, n);
    },
});

/** Annotations resized: the engine's `resizeAnnotations`. */
export const portableResizeAnnotations = defineTool({
    name: "resize_annotations",
    description:
        "Resizes annotations on a PDF's page, each in place about a point of its own box, as one step to undo, " +
        "as dragging a handle does: everything it draws scales with it, and its border keeps its width and its " +
        "text rewraps. Returns the page's annotations now, as read_pages reads them.",
    input: z.strictObject({
        page: pageNumber,
        annotations: annotationIds,
        sx: z.number().positive().describe("How much wider, as the page shows: 2 for twice, 0.5 for half."),
        sy: z.number().positive().describe("How much taller, as the page shows."),
        anchor: z
            .object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
            .default({ x: 0, y: 0 })
            .describe(
                "The point of each box that stays where it is, as fractions of it across and down from its top " +
                    "left as the page shows: 0, 0 its top left, the default; 0.5, 0.5 its middle; 1, 1 its bottom right.",
            ),
    }),
    output: annotationsNow,
    errors: ["no_page", "no_annotation", "locked"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            annotations,
            sx,
            sy,
            anchor,
        } = input as {
            page: number;
            annotations: string[];
            sx: number;
            sy: number;
            anchor: { x: number; y: number };
        };
        const ids = annotationsNamed(session, n, annotations, true).map(({ id }) => id!);
        const { id, page } = pageNamed(session, n);
        executeAll(session, [
            onAnnotations(id, { resizeAnnotations: { ids, ...resizeOn(page, { sx, sy, ...anchor }) } }),
        ]);
        return answer(session, n);
    },
});

/** The subtypes each style change reaches, as a PDF editor's Format controls do. */
const COLORED = new Set([
    "ink",
    "square",
    "circle",
    "line",
    "polygon",
    "polyLine",
    "highlight",
    "underline",
    "squiggly",
    "strikeOut",
    "caret",
    "text",
    "fileAttachment",
    "sound",
    "stamp",
]);
const TAKES = {
    color: COLORED,
    opacity: COLORED,
    fill: new Set(["square", "circle", "polygon"]),
    lineWidth: new Set(["ink", "square", "circle", "line", "polygon", "polyLine"]),
};

/** One annotation's changes, as update_annotations takes them. */
const annotationChange = z.strictObject({
    id: z.string().describe("The annotation, by id, as read_pages gives it."),
    color: hex
        .nullable()
        .optional()
        .describe("The color it's drawn in, `#RRGGBB`, or null for none: a highlight's, a note's, a line's."),
    fill: hex
        .nullable()
        .optional()
        .describe("What a rectangle, an ellipse or a polygon is filled with, or null for none."),
    opacity: z.number().min(0).max(1).optional().describe("How opaque it is, from 0 to 1."),
    lineWidth: z.number().min(0).max(100).optional().describe("How wide a drawn one's line is, in points."),
    author: z.string().optional().describe("Who made it, as a comment's thread names them."),
    locked: z.boolean().optional().describe("Whether it's locked, so it can't be moved, resized or deleted."),
});

/** `was` with `change` made, its appearance dropped where its look changed so the engine draws it afresh, modified `now`. */
function changed(was: Annotation, change: z.output<typeof annotationChange>, now: string): Annotation {
    const subtype = kindOf(was);
    const refused = (["color", "opacity", "fill", "lineWidth"] as const).filter(
        (field) => change[field] !== undefined && !TAKES[field].has(subtype),
    );
    if (refused.length > 0) {
        throw new ToolError(
            "not_styled",
            `Annotation ${was.id} is a ${subtype}, whose ${refused.join(" and ")} its look doesn't take.`,
        );
    }
    const next: Annotation = structuredClone(was);
    const entries = typeof next.kind === "object" ? (Object.values(next.kind)[0] as Record<string, unknown>) : {};
    const markup = markupOf(next);
    if (change.author !== undefined && !markup) {
        throw new ToolError("not_styled", `Annotation ${was.id} is a ${subtype}, which names no author.`);
    }
    if (change.color !== undefined) next.color = change.color === null ? null : colorOf(change.color);
    if (change.fill !== undefined) entries["interiorColor"] = change.fill === null ? null : colorOf(change.fill);
    if (change.opacity !== undefined) markup!.opacity = change.opacity < 1 ? change.opacity : null;
    if (change.lineWidth !== undefined) {
        const dash = next.borderStyle?.dash ?? next.border?.dash ?? null;
        next.borderStyle = { width: change.lineWidth, style: dash ? "dashed" : "solid", dash };
        next.rect = inkRect(next.kind, change.lineWidth) ?? next.rect;
    }
    if (change.author !== undefined) markup!.author = change.author;
    if (change.locked !== undefined) next.flags = { ...next.flags, locked: change.locked };
    const looks = (["color", "fill", "opacity", "lineWidth"] as const).some((field) => change[field] !== undefined);
    if (looks) next.appearance = null;
    next.modified = now;
    return next;
}

/** Annotations changed: the engine's `updateAnnotations`. */
export const portableUpdateAnnotations = defineTool({
    name: "update_annotations",
    description:
        "Changes annotations on a PDF's page, as one step to undo, as a PDF editor's Format controls do: their " +
        "color, fill, opacity and line width, who made them, and whether they're locked. Each is drawn afresh in " +
        "its new look. Returns the page's annotations now, as read_pages reads them.",
    input: z.strictObject({
        page: pageNumber,
        annotations: z.array(annotationChange).min(1).max(MOST).describe("The annotations and what changes in each."),
    }),
    output: annotationsNow,
    errors: ["no_page", "no_annotation", "not_styled"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n, annotations } = input as { page: number; annotations: z.output<typeof annotationChange>[] };
        const named = annotationsNamed(
            session,
            n,
            annotations.map(({ id }) => id),
        );
        const now = dateTime(new Date());
        const byId = new Map(named.map((one) => [one.id!, one]));
        const updated = annotations.map((change) => changed(byId.get(change.id)!, change, now));
        executeAll(session, [onAnnotations(pageNamed(session, n).id, { updateAnnotations: { annotations: updated } })]);
        return answer(session, n);
    },
});

/** Annotations deleted: the engine's `deleteAnnotations`. */
export const portableDeleteAnnotations = defineTool({
    name: "delete_annotations",
    description:
        "Deletes annotations from a PDF's page, as one step to undo, with their replies and the popups their " +
        "comments open in. Returns the page's annotations now, as read_pages reads them.",
    input: z.strictObject({ page: pageNumber, annotations: annotationIds }),
    output: annotationsNow,
    errors: ["no_page", "no_annotation", "locked"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n, annotations } = input as { page: number; annotations: string[] };
        const ids = annotationsNamed(session, n, annotations, true).map(({ id }) => id!);
        executeAll(session, [onAnnotations(pageNamed(session, n).id, { deleteAnnotations: { ids } })]);
        return answer(session, n);
    },
});

/** Annotations reordered: the engine's `reorderAnnotations`. */
export const portableReorderAnnotations = defineTool({
    name: "reorder_annotations",
    description:
        "Moves annotations on a PDF's page in front of or behind the others, together, as one step to undo, as " +
        "Bring to Front and Send to Back do. Returns the page's annotations now, as read_pages reads them.",
    input: z.strictObject({
        page: pageNumber,
        annotations: annotationIds,
        order: z
            .enum(["front", "back", "forward", "backward"])
            .describe("In front of all the others, behind them, or one further forward or back."),
    }),
    output: annotationsNow,
    errors: ["no_page", "no_annotation"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            annotations,
            order,
        } = input as {
            page: number;
            annotations: string[];
            order: "front" | "back" | "forward" | "backward";
        };
        const ids = annotationsNamed(session, n, annotations).map(({ id }) => id!);
        executeAll(session, [onAnnotations(pageNamed(session, n).id, { reorderAnnotations: { ids, order } })]);
        return answer(session, n);
    },
});

/** An annotation's text set: the engine's `setAnnotationRichContents`. */
export const portableSetAnnotationRichContents = defineTool({
    name: "set_annotation_rich_contents",
    description:
        "Sets what an annotation on a PDF's page says, as one step to undo: a comment's, a note's, a text box's " +
        "text, a reply's. Returns the page's annotations now, as read_pages reads them.",
    input: z.strictObject({
        page: pageNumber,
        annotation: z.string().describe("The annotation, by id, as read_pages gives it."),
        text: z.string().describe("What it says now, a paragraph a line."),
    }),
    output: annotationsNow,
    errors: ["no_page", "no_annotation", "locked"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n, annotation: one, text } = input as { page: number; annotation: string; text: string };
        const [found] = annotationsNamed(session, n, [one]);
        if (found!.flags.lockedContents) {
            throw new ToolError("locked", `Annotation ${one}'s text is locked, so it can't be changed.`);
        }
        executeAll(session, [
            onAnnotations(pageNamed(session, n).id, {
                setAnnotationRichContents: { id: one, richContents: xhtml(text), modified: dateTime(new Date()) },
            }),
        ]);
        return answer(session, n);
    },
});

/** The standard fonts, by the engine's names. */
const STANDARD_FONTS = [
    "timesRoman",
    "timesBold",
    "timesItalic",
    "timesBoldItalic",
    "helvetica",
    "helveticaBold",
    "helveticaOblique",
    "helveticaBoldOblique",
    "courier",
    "courierBold",
    "courierOblique",
    "courierBoldOblique",
    "symbol",
    "zapfDingbats",
] as const satisfies readonly StandardFont[];

/** A standard font added: the engine's `insertStandardFont`. */
export const portableInsertStandardFont = defineTool({
    name: "insert_standard_font",
    description:
        "Adds one of the 14 fonts every PDF reader has to a PDF's fonts, as one step to undo, for text set in " +
        "it: Times, Helvetica and Courier, each plain, bold, italic and both, Symbol and Zapf Dingbats. Returns " +
        "its id, which a text object names it by; where the PDF has it already, that id, adding nothing.",
    input: z.strictObject({ font: z.enum(STANDARD_FONTS).describe("The font.") }),
    output: z.object({
        id: z.string().describe("The font's id."),
        added: z.boolean().describe("Whether it was added, rather than there already."),
    }),
    errors: [],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { font } = input as { font: StandardFont };
        const held = standardFont(session, font);
        if (held !== undefined) return { id: held, added: false };
        const id = session.mintId();
        if (id === undefined) throw new Error("No document is open to add a font to.");
        executeAll(session, [{ portable: { insertStandardFont: { id, font } } }]);
        return { id, added: true };
    },
});
