import type {
    Affine,
    GraphicsObject,
    NonstrokingStyle,
    ObjectAlignEdge,
    ObjectCommand,
    Page,
    PageTextPiece,
    PathSegment,
    Point,
    Rect,
    StandardFont,
    StrokingStyle,
    TextPosition,
    UDocCommand,
    UDocOutcome,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll, inOneStep } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { PDF_PICTURES, PICTURE_ERRORS, type Size, picture, pictureFile, pictureSize, staged } from "../../picture.ts";
import { VIEWER } from "../../search.ts";
import { defineTool } from "../../tool.ts";
import { type Box, box, boxOn, changeOn, colorOf, hex, moveOn, point, pointOn, rectOn, resizeOn } from "./pages.ts";

/** The most objects one call acts on, and the most a list gives. */
const MOST = 1_000;

/** The page an object tool acts on, by number. */
export const pageNumber = z
    .int()
    .min(1)
    .describe("The page, by number, counting from 1, as get_structure counts them.");

/** The objects a tool acts on, by id. */
export const objectIds = z
    .array(z.string())
    .min(1)
    .max(MOST)
    .describe("The objects, by id, as list_objects gives them, all on the page.");

/** What an object is, as the tools name it. */
const KINDS = ["path", "text", "image", "shading", "group", "form"] as const;

/** An object on a page, as list_objects lists it. */
export interface ObjectListed {
    id: string;
    kind: (typeof KINDS)[number];
    box?: Box | undefined;
    text?: string | undefined;
    children?: ObjectListed[] | undefined;
}

const objectListed: z.ZodType<ObjectListed> = z.lazy(() =>
    z.object({
        id: z.string().describe("Its id, to name it by in an edit."),
        kind: z
            .enum(KINDS)
            .describe(
                "What it is: a `path`, lines and shapes drawn; `text`; an `image`; a `shading`, a gradient; a " +
                    "`group` of objects; or a `form`, artwork drawn from elsewhere in the file.",
            ),
        box: box.optional().describe("Where it's drawn on the page. Absent for one that paints nothing there."),
        text: z.string().optional().describe("A text object's text, in reading order. Absent for none."),
        children: z.array(objectListed).optional().describe("A group's objects, back to front."),
    }),
);

/** The page `n` names: its id, its index and its model. Rejects with a `no_page` `ToolError` for one there isn't. */
export function pageNamed(session: WasmSession, n: number): { id: string; index: number; page: Page } {
    const ids = session.portable.model.root.pageIds();
    const id = ids[n - 1];
    const page = id !== undefined ? session.portable.model.page(id).dump() : undefined;
    if (id === undefined || !page) {
        throw new ToolError("no_page", `There is no page ${n}: the document has ${ids.length}, as get_structure says.`);
    }
    return { id, index: n - 1, page };
}

/** The objects the page `id` paints, back to front, a group's children within it. */
export function objectsOf(session: WasmSession, id: string): GraphicsObject[] {
    return session.portable.model.page(id).contents.dump()?.objects ?? [];
}

/** What `object` is, as the tools name it; undefined for a marked-content point, which paints nothing. */
function kindOf({ content }: GraphicsObject): (typeof KINDS)[number] | undefined {
    const kind = Object.keys(content)[0];
    return KINDS.find((one) => one === kind);
}

/** Every object of `objects`, groups descended, by id. */
export function byId(
    objects: readonly GraphicsObject[],
    into = new Map<string, GraphicsObject>(),
): Map<string, GraphicsObject> {
    for (const object of objects) {
        if (object.id !== undefined) into.set(object.id, object);
        if ("group" in object.content) byId(object.content.group.children, into);
    }
    return into;
}

/** The page `index`, laid out, so its objects' boxes and its text are read as they show. */
export function laidOut(session: WasmSession, index: number): void {
    session.updateLayout(VIEWER, { pages: { start: index, limit: index } });
}

/** Where the object `id` is drawn on `page`, the page `index`, as it shows: undefined for one that paints nothing. */
export function boxOf(session: WasmSession, page: Page, index: number, id: string): Box | undefined {
    const placement = session.portable.layout.plane(0).page(index).objectPlacement(id);
    if (!placement) return undefined;
    const [bounds, transform] = placement;
    const corners = [
        { x: bounds.x0, y: bounds.y0 },
        { x: bounds.x1, y: bounds.y0 },
        { x: bounds.x1, y: bounds.y1 },
        { x: bounds.x0, y: bounds.y1 },
    ].map(({ x, y }) => ({
        x: transform.scaleX * x + transform.skewX * y + transform.translateX,
        y: transform.skewY * x + transform.scaleY * y + transform.translateY,
    }));
    const xs = corners.map(({ x }) => x);
    const ys = corners.map(({ y }) => y);
    return boxOn(page, { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
}

/** The page `index`'s text, and where each stretch of it comes from. */
export function textOf(session: WasmSession, index: number): { text: string; pieces: PageTextPiece[] } {
    return { text: session.portable.pageText(index) ?? "", pieces: session.portable.pageTextPieces(index) ?? [] };
}

/** `objects`, on `page`, the page `index`, as list_objects lists them, with their text from `text`. */
export function listed(
    session: WasmSession,
    page: Page,
    index: number,
    objects: readonly GraphicsObject[],
    text: { text: string; pieces: PageTextPiece[] },
): ObjectListed[] {
    return objects.flatMap((object) => {
        const kind = kindOf(object);
        if (!kind || object.id === undefined) return [];
        const id = object.id;
        const at = boxOf(session, page, index, id);
        const said =
            kind === "text"
                ? text.pieces
                      .filter((piece) => piece.at.object === id)
                      .map(({ start, end }) => text.text.slice(start, end))
                      .join("")
                      .trim()
                : "";
        const children =
            "group" in object.content ? listed(session, page, index, object.content.group.children, text) : [];
        return [
            {
                id,
                kind,
                ...(at ? { box: at } : {}),
                ...(said ? { text: said } : {}),
                ...(children.length > 0 ? { children } : {}),
            },
        ];
    });
}

/** The objects `ids` names on the page `n`, each once. Rejects with a `no_object` `ToolError` for one not on it. */
export function objectsNamed(
    session: WasmSession,
    n: number,
    ids: readonly string[],
): { id: string; index: number; page: Page; objects: GraphicsObject[] } {
    const named = pageNamed(session, n);
    const on = byId(objectsOf(session, named.id));
    const missing = ids.filter((one) => !on.has(one));
    if (missing.length > 0) {
        throw new ToolError(
            "no_object",
            `Page ${n} has no object ${missing.join(", ")}: list_objects gives the ids of its objects.`,
        );
    }
    return { ...named, objects: [...new Set(ids)].map((one) => on.get(one)!) };
}

/** `command`, on the objects of the page `page`. */
export function onObjects(page: string, command: ObjectCommand): UDocCommand {
    return { portable: { editObject: { page, command } } };
}

/** What an object tool answers: the objects it acted on, as list_objects lists them now. */
export const objectsNow = z.object({
    objects: z.array(objectListed).describe("The objects acted on, as list_objects lists them now."),
});

/** The objects `ids` on the page `n` now, as list_objects lists them: those still there. */
export function answer(session: WasmSession, n: number, ids: readonly string[]): z.output<typeof objectsNow> {
    const { id, index, page } = pageNamed(session, n);
    laidOut(session, index);
    const on = byId(objectsOf(session, id));
    const objects = ids.flatMap((one) => on.get(one) ?? []);
    return { objects: listed(session, page, index, objects, textOf(session, index)) };
}

/** A page's objects listed: the engine's page contents, laid out. */
export const portableListObjects = defineTool({
    name: "list_objects",
    description:
        "Lists the objects a PDF's page is drawn with, back to front: its text, paths, images and groups, each " +
        "with its id, which the object tools take, where it's drawn, and a text object's text. A page set by a " +
        "word processor has many: a line or a word of text each, say. At most 1,000, `more` saying there are others.",
    input: z.strictObject({ page: pageNumber }),
    output: z.object({
        objects: z.array(objectListed).describe("Its objects, back to front."),
        more: z.boolean().describe("Whether it has more objects than these."),
    }),
    errors: ["no_page"],
    readOnly: true,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n } = input as { page: number };
        const { id, index, page } = pageNamed(session, n);
        laidOut(session, index);
        const all = objectsOf(session, id).filter((object) => kindOf(object) !== undefined);
        const objects = listed(session, page, index, all.slice(0, MOST), textOf(session, index));
        return { objects, more: all.length > MOST };
    },
});

/** Objects moved: the engine's `translateObjects`. */
export const portableTranslateObjects = defineTool({
    name: "translate_objects",
    description:
        "Moves objects on a PDF's page, together, as one step to undo, as dragging them does. Returns them as " +
        "list_objects lists them now.",
    input: z.strictObject({
        page: pageNumber,
        objects: objectIds,
        dx: z.number().describe("How far across, in points: to the right as the page shows, or left for less than 0."),
        dy: z.number().describe("How far down, in points: down as the page shows, or up for less than 0."),
    }),
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n, objects, dx, dy } = input as { page: number; objects: string[]; dx: number; dy: number };
        const { id, page } = objectsNamed(session, n, objects);
        executeAll(session, [onObjects(id, { translateObjects: { ids: objects, ...moveOn(page, dx, dy) } })]);
        return answer(session, n, objects);
    },
});

/** Objects turned: the engine's `rotateObjects`. */
export const portableRotateObjects = defineTool({
    name: "rotate_objects",
    description:
        "Turns objects on a PDF's page, each about its own middle, as one step to undo, as dragging their " +
        "rotate handle does. Returns them as list_objects lists them now.",
    input: z.strictObject({
        page: pageNumber,
        objects: objectIds,
        angle: z.number().describe("How far, in degrees, clockwise as the page shows: less than 0 for anticlockwise."),
    }),
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n, objects, angle } = input as { page: number; objects: string[]; angle: number };
        const { id } = objectsNamed(session, n, objects);
        executeAll(session, [onObjects(id, { rotateObjects: { ids: objects, angle: (angle * Math.PI) / 180 } })]);
        return answer(session, n, objects);
    },
});

/** Objects resized: the engine's `scaleObjects`. */
export const portableScaleObjects = defineTool({
    name: "scale_objects",
    description:
        "Resizes objects on a PDF's page, each in place about a point of its own box, as one step to undo, as " +
        "dragging a handle does: text, lines and pictures grow or shrink with it. Returns them as list_objects " +
        "lists them now.",
    input: z.strictObject({
        page: pageNumber,
        objects: objectIds,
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
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            objects,
            sx,
            sy,
            anchor,
        } = input as {
            page: number;
            objects: string[];
            sx: number;
            sy: number;
            anchor: { x: number; y: number };
        };
        const { id, page } = objectsNamed(session, n, objects);
        executeAll(session, [
            onObjects(id, { scaleObjects: { ids: objects, ...resizeOn(page, { sx, sy, ...anchor }) } }),
        ]);
        return answer(session, n, objects);
    },
});

/** An affine, as a tool's input takes one. */
const affine = z
    .object({
        a: z.number(),
        b: z.number(),
        c: z.number(),
        d: z.number(),
        e: z.number(),
        f: z.number(),
    })
    .describe(
        "A change, as a PDF matrix: a point x, y on the page as it shows, in points from its top left, goes to " +
            "a·x + c·y + e across and b·x + d·y + f down. 1, 0, 0, 1, 0, 0 changes nothing.",
    );

/** Objects changed by a matrix: the engine's `transformObjects`. */
export const portableTransformObjects = defineTool({
    name: "transform_objects",
    description:
        "Changes objects on a PDF's page by a matrix, as one step to undo: any move, turn, flip, stretch or " +
        "slant at once, about the page's top left. translate_objects, rotate_objects and scale_objects make the " +
        "usual changes more simply. Returns them as list_objects lists them now.",
    input: z.strictObject({ page: pageNumber, objects: objectIds, matrix: affine }),
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            objects,
            matrix,
        } = input as { page: number; objects: string[]; matrix: z.output<typeof affine> };
        const { id, page } = objectsNamed(session, n, objects);
        const delta: Affine = {
            scaleX: matrix.a,
            skewY: matrix.b,
            skewX: matrix.c,
            scaleY: matrix.d,
            translateX: matrix.e,
            translateY: matrix.f,
        };
        executeAll(session, [onObjects(id, { transformObjects: { ids: objects, delta: changeOn(page, delta) } })]);
        return answer(session, n, objects);
    },
});

/** Objects deleted: the engine's `deleteObjects`. */
export const portableDeleteObjects = defineTool({
    name: "delete_objects",
    description:
        "Deletes objects from a PDF's page, as one step to undo: a group with everything in it. Returns how " +
        "many objects the page has now.",
    input: z.strictObject({ page: pageNumber, objects: objectIds }),
    output: z.object({ count: z.int().describe("How many objects the page has now, groups counted once.") }),
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n, objects } = input as { page: number; objects: string[] };
        const { id } = objectsNamed(session, n, objects);
        executeAll(session, [onObjects(id, { deleteObjects: { ids: objects } })]);
        return { count: objectsOf(session, id).filter((object) => kindOf(object) !== undefined).length };
    },
});

/** Objects reordered: the engine's `reorderObjects`. */
export const portableReorderObjects = defineTool({
    name: "reorder_objects",
    description:
        "Moves objects on a PDF's page in front of or behind the others beside them, together, as one step to " +
        "undo, as Bring to Front and Send to Back do: all of them on the page itself or all in one group. " +
        "Returns them as list_objects lists them now.",
    input: z.strictObject({
        page: pageNumber,
        objects: objectIds,
        order: z
            .enum(["front", "back", "forward", "backward"])
            .describe("In front of all the others, behind them, or one further forward or back."),
    }),
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            objects,
            order,
        } = input as {
            page: number;
            objects: string[];
            order: "front" | "back" | "forward" | "backward";
        };
        const { id } = objectsNamed(session, n, objects);
        executeAll(session, [onObjects(id, { reorderObjects: { ids: objects, order } })]);
        return answer(session, n, objects);
    },
});

/** The ids an object command's outcome names. */
function outcomeIds(outcomes: readonly (UDocOutcome | undefined)[]): string[] {
    return outcomes.flatMap((outcome) => {
        if (!outcome || !("portable" in outcome) || !("objectEdited" in outcome.portable)) return [];
        const done = outcome.portable.objectEdited.outcome as Record<string, { ids?: string[]; id?: string }>;
        return Object.values(done).flatMap(({ ids, id }) => ids ?? (id !== undefined ? [id] : []));
    });
}

/** Objects grouped: the engine's `groupObjects`. */
export const portableGroupObjects = defineTool({
    name: "group_objects",
    description:
        "Groups objects on a PDF's page into one, as one step to undo, as Group does: at least two, all on the " +
        "page itself or all in one group, keeping their order. Returns the group as list_objects lists it.",
    input: z.strictObject({ page: pageNumber, objects: objectIds.min(2) }),
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n, objects } = input as { page: number; objects: string[] };
        const { id } = objectsNamed(session, n, objects);
        const group = outcomeIds(executeAll(session, [onObjects(id, { groupObjects: { ids: objects } })]));
        return answer(session, n, group);
    },
});

/** Groups taken apart: the engine's `ungroupObjects`. */
export const portableUngroupObjects = defineTool({
    name: "ungroup_objects",
    description:
        "Takes groups on a PDF's page apart, as one step to undo, as Ungroup does: what was in each takes its " +
        "place, where it was. Returns what they held, as list_objects lists it.",
    input: z.strictObject({ page: pageNumber, objects: objectIds.describe("The groups, by id.") }),
    output: objectsNow,
    errors: ["no_page", "no_object", "not_group"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n, objects } = input as { page: number; objects: string[] };
        const named = objectsNamed(session, n, objects);
        const plain = named.objects.filter((object) => !("group" in object.content));
        if (plain.length > 0) {
            throw new ToolError("not_group", `Object ${plain.map(({ id }) => id).join(", ")} is not a group.`);
        }
        const freed = outcomeIds(executeAll(session, [onObjects(named.id, { ungroupObjects: { ids: objects } })]));
        return answer(session, n, freed);
    },
});

/** Each edge as it shows, by how `page` is turned, as the model holds it. */
function edgeOn(page: Page, edge: ObjectAlignEdge): ObjectAlignEdge {
    const turns: Record<Page["rotation"], Record<ObjectAlignEdge, ObjectAlignEdge>> = {
        none: { left: "left", centerX: "centerX", right: "right", top: "top", centerY: "centerY", bottom: "bottom" },
        clockwise90: {
            left: "bottom",
            centerX: "centerY",
            right: "top",
            top: "left",
            centerY: "centerX",
            bottom: "right",
        },
        clockwise180: {
            left: "right",
            centerX: "centerX",
            right: "left",
            top: "bottom",
            centerY: "centerY",
            bottom: "top",
        },
        clockwise270: {
            left: "top",
            centerX: "centerY",
            right: "bottom",
            top: "right",
            centerY: "centerX",
            bottom: "left",
        },
    };
    return turns[page.rotation][edge];
}

/** Objects aligned: the engine's `alignObjects`. */
export const portableAlignObjects = defineTool({
    name: "align_objects",
    description:
        "Lines objects on a PDF's page up along one edge or middle, as one step to undo, as Align does: of the " +
        "box around them all, or of the page. Returns them as list_objects lists them now.",
    input: z.strictObject({
        page: pageNumber,
        objects: objectIds,
        edge: z
            .enum(["left", "centerX", "right", "top", "centerY", "bottom"])
            .describe("Which, as the page shows: `centerX` the middle across, `centerY` the middle down."),
        to: z
            .enum(["selection", "page"])
            .default("selection")
            .describe("The box around the objects, at least two of them, or the page."),
    }),
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            objects,
            edge,
            to,
        } = input as {
            page: number;
            objects: string[];
            edge: ObjectAlignEdge;
            to: "selection" | "page";
        };
        const { id, page } = objectsNamed(session, n, objects);
        executeAll(session, [onObjects(id, { alignObjects: { ids: objects, edge: edgeOn(page, edge), target: to } })]);
        return answer(session, n, objects);
    },
});

/** Objects spaced evenly: the engine's `distributeObjects`. */
export const portableDistributeObjects = defineTool({
    name: "distribute_objects",
    description:
        "Spaces objects on a PDF's page evenly, as one step to undo, as Distribute does: at least three, the two " +
        "outermost staying where they are and the gaps between the rest made equal. Returns them as list_objects " +
        "lists them now.",
    input: z.strictObject({
        page: pageNumber,
        objects: objectIds.min(3),
        axis: z.enum(["horizontal", "vertical"]).describe("Across or down, as the page shows."),
    }),
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            objects,
            axis,
        } = input as {
            page: number;
            objects: string[];
            axis: "horizontal" | "vertical";
        };
        const { id, page } = objectsNamed(session, n, objects);
        const quarter = page.rotation === "clockwise90" || page.rotation === "clockwise270";
        const turned = quarter ? (axis === "horizontal" ? "vertical" : "horizontal") : axis;
        executeAll(session, [onObjects(id, { distributeObjects: { ids: objects, axis: turned } })]);
        return answer(session, n, objects);
    },
});

/** What an object's fill or line is painted with, `#RRGGBB`, at what opacity. */
const opacity = z.number().min(0).max(1).default(1).describe("How opaque, from 0 to 1.");

/** Objects' fill set: the engine's `setObjectNonstrokingStyle`. */
export const portableSetObjectNonstrokingStyle = defineTool({
    name: "set_object_nonstroking_style",
    description:
        "Sets what objects on a PDF's page are filled with, as one step to undo: a path's inside, a text " +
        "object's letters; an image's or a gradient's opacity alone. Null stops a path being filled. Returns them " +
        "as list_objects lists them now.",
    input: z.strictObject({
        page: pageNumber,
        objects: objectIds,
        color: hex.nullable().describe("The color, `#RRGGBB`, or null for a path to be filled with none."),
        opacity,
    }),
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            objects,
            color,
            opacity: alpha,
        } = input as {
            page: number;
            objects: string[];
            color: string | null;
            opacity: number;
        };
        const { id } = objectsNamed(session, n, objects);
        const style: NonstrokingStyle | null =
            color === null ? null : { brush: { solid: colorOf(color) }, alpha, overprint: false };
        executeAll(session, [onObjects(id, { setObjectNonstrokingStyle: { ids: objects, style } })]);
        return answer(session, n, objects);
    },
});

/** A line's style, as the tools take it. */
function lineOf(width: number): StrokingStyle["line"] {
    return { width, lineCap: "butt", lineJoin: "miter", miterLimit: 10, dashArray: null, dashOffset: 0 };
}

/** Objects' line set: the engine's `setObjectStrokingStyle`. */
export const portableSetObjectStrokingStyle = defineTool({
    name: "set_object_stroking_style",
    description:
        "Sets the line objects on a PDF's page are outlined with, as one step to undo: a path's, a text " +
        "object's letters' outline. Null stops a path being outlined. Returns them as list_objects lists them now.",
    input: z.strictObject({
        page: pageNumber,
        objects: objectIds,
        color: hex.nullable().describe("The color, `#RRGGBB`, or null for a path to be outlined with none."),
        width: z.number().min(0).max(100).default(1).describe("How wide the line is, in points."),
        opacity,
    }),
    output: objectsNow,
    errors: ["no_page", "no_object"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            objects,
            color,
            width,
            opacity: alpha,
        } = input as {
            page: number;
            objects: string[];
            color: string | null;
            width: number;
            opacity: number;
        };
        const { id } = objectsNamed(session, n, objects);
        const style: StrokingStyle | null =
            color === null ? null : { brush: { solid: colorOf(color) }, alpha, overprint: false, line: lineOf(width) };
        executeAll(session, [onObjects(id, { setObjectStrokingStyle: { ids: objects, style } })]);
        return answer(session, n, objects);
    },
});

// -- inserting ---------------------------------------------------------------

/** What a PDF editor's shapes are drawn in until set otherwise: docMentis's indigo, on its pale fill. */
const LINE = "#4F46E5";
const FILL = "#E0E7FF";
/** A shape's line's width, in points. */
const SHAPE_LINE_WIDTH = 1.5;
/** Bezier circle constant: a quarter ellipse's control-handle length as a fraction of its radius. */
const KAPPA = 0.5522847498307935;
/** An arrowhead's barbs' length, in points, at most a third of the shaft. */
const ARROW_HEAD = 14;
/** A text box's text's size, in points. */
const TEXT_BOX_SIZE = 12;
/**
 * What a text box holds until its text is set over it, as a PDF editor's Add
 * Text does: the engine finds no paragraph in a text object with nothing in it.
 * ASCII, which a standard font's encoding holds byte for byte.
 */
const PLACEHOLDER = "Text";

const shapeStyle = {
    color: hex.optional().describe("The color of its line, `#RRGGBB`: indigo by default."),
    lineWidth: z.number().min(0).max(100).default(SHAPE_LINE_WIDTH).describe("How wide its line is, in points."),
};

/** A rectangle or an ellipse to insert. */
function boxShape<Kind extends "rectangle" | "ellipse">(kind: Kind) {
    return z.strictObject({
        kind: z.literal(kind).describe(`A ${kind}, filled and outlined.`),
        box: box.describe("Its box on the page."),
        fill: hex
            .nullable()
            .optional()
            .describe("What it's filled with, `#RRGGBB`, or null for none: pale indigo by default."),
        ...shapeStyle,
    });
}

/** A line or an arrow to insert. */
function lineShape<Kind extends "line" | "arrow">(kind: Kind) {
    return z.strictObject({
        kind: z.literal(kind).describe(kind === "line" ? "A straight line." : "A line with an arrowhead at its end."),
        from: point.describe("Where it starts."),
        to: point.describe(kind === "line" ? "Where it ends." : "Where it ends, at its arrowhead."),
        ...shapeStyle,
    });
}

/** One object to insert, as insert_objects takes it. */
const objectGiven = z.discriminatedUnion("kind", [
    boxShape("rectangle"),
    boxShape("ellipse"),
    lineShape("line"),
    lineShape("arrow"),
    z.strictObject({
        kind: z
            .literal("textBox")
            .describe("Text in a box, which wraps to its width, as a PDF editor's Add Text sets it."),
        box: box.describe("Its box on the page: the text wraps to its width, and the box grows down with the lines."),
        text: z.string().min(1).describe("What it says, a paragraph a line."),
        font: z
            .enum(["helvetica", "timesRoman", "courier"])
            .default("helvetica")
            .describe("Its font, one every PDF reader has."),
    }),
    z.strictObject({
        kind: z.literal("image").describe(`A picture, reading upright: ${PDF_PICTURES}. A PDF takes no SVG.`),
        picture,
        box: box
            .optional()
            .describe(
                "The box it goes in on the page: as big as fits in it in its own proportions, centred in it. Absent " +
                    "for its own size, scaled down to fit the page, and centred on it.",
            ),
    }),
]);

type ObjectGiven = z.output<typeof objectGiven>;

/** The model `GraphicsObject` drawing `segments` on the page, filled with `fill` where given, its line `color` `width` wide. */
function pathObject(segments: PathSegment[], fill: string | null, color: string, width: number): GraphicsObject {
    return {
        transform: { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 0, translateY: 0 },
        clips: [],
        markedContent: null,
        content: {
            path: {
                path: { segments },
                windingRule: "nonZero",
                nonstrokingStyle: { brush: { solid: colorOf(fill ?? FILL) }, alpha: 1, overprint: false },
                strokingStyle: { brush: { solid: colorOf(color) }, alpha: 1, overprint: false, line: lineOf(width) },
                fill: fill !== null,
                stroke: true,
                renderStyle: {
                    blendMode: "normal",
                    alphaIsShape: false,
                    overprintMode: "default",
                    renderingIntent: "relativeColorimetric",
                },
                softMask: null,
            },
        },
    } as GraphicsObject;
}

/** The outline of a rectangle or an ellipse filling `rect`, as the model holds points. */
function boxSegments(kind: "rectangle" | "ellipse", { x0, y0, x1, y1 }: Rect): PathSegment[] {
    if (kind === "rectangle") {
        return [
            { moveTo: { x: x0, y: y0 } },
            { lineTo: { x: x1, y: y0 } },
            { lineTo: { x: x1, y: y1 } },
            { lineTo: { x: x0, y: y1 } },
            "close",
        ];
    }
    const [cx, cy, rx, ry] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
    const [ox, oy] = [rx * KAPPA, ry * KAPPA];
    const pt = (x: number, y: number): Point => ({ x, y });
    return [
        { moveTo: pt(cx + rx, cy) },
        { cubicTo: { control1: pt(cx + rx, cy + oy), control2: pt(cx + ox, cy + ry), end: pt(cx, cy + ry) } },
        { cubicTo: { control1: pt(cx - ox, cy + ry), control2: pt(cx - rx, cy + oy), end: pt(cx - rx, cy) } },
        { cubicTo: { control1: pt(cx - rx, cy - oy), control2: pt(cx - ox, cy - ry), end: pt(cx, cy - ry) } },
        { cubicTo: { control1: pt(cx + ox, cy - ry), control2: pt(cx + rx, cy - oy), end: pt(cx + rx, cy) } },
        "close",
    ];
}

/** A line from `p0` to `p1`, with an arrowhead's two barbs at `p1` where `arrow`. */
function lineSegments(p0: Point, p1: Point, arrow: boolean): PathSegment[] {
    const segments: PathSegment[] = [{ moveTo: p0 }, { lineTo: p1 }];
    const length = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    if (arrow && length > 1e-9) {
        const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        const head = Math.min(ARROW_HEAD, length / 3);
        for (const spread of [angle - Math.PI / 6, angle + Math.PI / 6]) {
            segments.push(
                { moveTo: p1 },
                { lineTo: { x: p1.x - head * Math.cos(spread), y: p1.y - head * Math.sin(spread) } },
            );
        }
    }
    return segments;
}

/**
 * A text box's object: one show op of `placeholder` in `font` at
 * {@link TEXT_BOX_SIZE}, its first baseline a font size below `at`, running
 * along `(cos, sin)`, under `id`, so its text can be set straight after.
 */
function textObject(
    id: string,
    font: string,
    at: Point,
    cos: number,
    sin: number,
    placeholder: string,
): GraphicsObject {
    const black = { components: [0], colorSpace: "deviceGray" as const };
    return {
        id,
        transform: { scaleX: cos, skewY: sin, skewX: -sin, scaleY: cos, translateX: at.x, translateY: at.y },
        clips: [],
        markedContent: null,
        content: {
            text: {
                runs: [
                    {
                        regular: {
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
                            nonstrokingStyle: { brush: { solid: black }, alpha: 1, overprint: false },
                            strokingStyle: { brush: { solid: black }, alpha: 1, overprint: false, line: lineOf(1) },
                            renderStyle: {
                                blendMode: "normal",
                                alphaIsShape: false,
                                overprintMode: "default",
                                renderingIntent: "relativeColorimetric",
                            },
                            softMask: null,
                            chunks: [{ text: [...placeholder].map((char) => char.charCodeAt(0)) }],
                            textMatrix: {
                                scaleX: 1,
                                skewY: 0,
                                skewX: 0,
                                scaleY: 1,
                                translateX: 0,
                                translateY: TEXT_BOX_SIZE,
                            },
                            markedContent: null,
                        },
                    },
                ],
            },
        },
    } as unknown as GraphicsObject;
}

/**
 * The model `GraphicsObject` showing the staged image `image` in `shown`, a
 * box on `page` as it shows, upright as it shows. An image fills a unit
 * square, its top left corner at 0, 0, which its transform places.
 */
function imageObject(page: Page, image: string, shown: Box): GraphicsObject {
    const corner = pointOn(page, shown);
    const right = pointOn(page, { x: shown.x + shown.width, y: shown.y });
    const down = pointOn(page, { x: shown.x, y: shown.y + shown.height });
    return {
        transform: {
            scaleX: right.x - corner.x,
            skewY: right.y - corner.y,
            skewX: down.x - corner.x,
            scaleY: down.y - corner.y,
            translateX: corner.x,
            translateY: corner.y,
        },
        clips: [],
        markedContent: null,
        content: {
            image: {
                image,
                nonstrokingStyle: {
                    brush: { solid: { components: [0], colorSpace: "deviceGray" } },
                    alpha: 1,
                    overprint: false,
                },
                renderStyle: {
                    blendMode: "normal",
                    alphaIsShape: false,
                    overprintMode: "default",
                    renderingIntent: "relativeColorimetric",
                },
                softMask: null,
            },
        },
    };
}

/** The box `width` by `height` centred in `room`. */
function centredIn(room: Box, { width, height }: Size): Box {
    return { x: room.x + (room.width - width) / 2, y: room.y + (room.height - height) / 2, width, height };
}

/** As big as a picture `own` in size fits in `room`, in its own proportions. */
function filling(own: Size, room: Size): Size {
    const { width, height } = pictureSize(own, room);
    const scale = Math.min(room.width / width, room.height / height);
    return { width: width * scale, height: height * scale };
}

/** A quarter turn's cosine and sine, by quarter turns clockwise. */
const QUARTER_TURNS: Record<Page["rotation"], readonly [number, number]> = {
    none: [1, 0],
    clockwise90: [0, -1],
    clockwise180: [-1, 0],
    clockwise270: [0, 1],
};

/** The id of the PDF's standard font `font`, where it has it. */
function standardFont(session: WasmSession, font: StandardFont): string | undefined {
    return session.portable.model.fontInfoList.dump()?.fonts.find(({ standard }) => standard === font)?.id;
}

/** Objects inserted: the engine's `insertObjects`. */
export const portableInsertObjects = defineTool({
    name: "insert_objects",
    description:
        "Adds objects to a PDF's page, on top of what's there, as one step to undo, as a PDF editor's shapes, " +
        "Add Text and Add Image do: rectangles, ellipses, lines and arrows, text boxes, whose text wraps to their " +
        "width, and pictures. Returns them as list_objects lists them, with their ids.",
    input: z.strictObject({
        page: pageNumber,
        objects: z.array(objectGiven).min(1).max(100).describe("The objects, bottom to top."),
    }),
    output: objectsNow,
    errors: ["no_page", ...PICTURE_ERRORS],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input, context) => {
        const { page: n, objects } = input as { page: number; objects: ObjectGiven[] };
        const files = await Promise.all(
            objects.map((given) => (given.kind === "image" ? pictureFile(context, given.picture) : undefined)),
        );
        const { id: pageId, index, page } = pageNamed(session, n);
        const images = files.map((file) => file && staged(session, file, PDF_PICTURES));
        const commands: UDocCommand[] = [];
        const fonts = new Map<string, string>();
        for (const given of objects) {
            if (given.kind !== "textBox" || fonts.has(given.font)) continue;
            const font = given.font as StandardFont;
            let fontId = standardFont(session, font);
            if (fontId === undefined) {
                fontId = session.mintId();
                if (fontId === undefined) throw new Error("No document is open to add to.");
                commands.push({ portable: { insertStandardFont: { id: fontId, font } } });
            }
            fonts.set(given.font, fontId);
        }
        const inserted: string[] = [];
        // Each text box after its insert: its frame, then its text over the placeholder.
        const after: UDocCommand[] = [];
        const made = objects.map((given, place): GraphicsObject => {
            switch (given.kind) {
                case "image": {
                    const image = images[place]!;
                    const all = boxOn(page, page.mediaBox);
                    const shown = given.box
                        ? centredIn(given.box, filling(image.size, given.box))
                        : centredIn(all, pictureSize(image.size, all));
                    return imageObject(page, image.id, shown);
                }
                case "rectangle":
                case "ellipse":
                    return pathObject(
                        boxSegments(given.kind, rectOn(page, given.box)),
                        given.fill === undefined ? FILL : given.fill,
                        given.color ?? LINE,
                        given.lineWidth,
                    );
                case "line":
                case "arrow":
                    return pathObject(
                        lineSegments(pointOn(page, given.from), pointOn(page, given.to), given.kind === "arrow"),
                        null,
                        given.color ?? LINE,
                        given.lineWidth,
                    );
                case "textBox": {
                    const id = session.mintId();
                    if (id === undefined) throw new Error("No document is open to add to.");
                    inserted.push(id);
                    // The text reads upright as the page shows: turned back as the page is turned.
                    const [cos, sin] = QUARTER_TURNS[page.rotation];
                    const rect = rectOn(page, given.box);
                    const corners = [
                        { x: rect.x0, y: rect.y0 },
                        { x: rect.x1, y: rect.y1 },
                    ];
                    // The box in the text's own axes, which a frame is given in.
                    const xs = corners.map((p) => p.x * cos + p.y * sin);
                    const ys = corners.map((p) => p.y * cos - p.x * sin);
                    const frame = {
                        x0: Math.min(...xs),
                        y0: Math.min(...ys),
                        x1: Math.max(...xs),
                        y1: Math.max(...ys),
                    };
                    const at = { x: frame.x0 * cos - frame.y0 * sin, y: frame.x0 * sin + frame.y0 * cos };
                    const start: TextPosition = { object: id, run: 0, offset: 0 };
                    after.push(
                        onObjects(pageId, { editObjectText: { command: { resizeTextBox: { at: start, frame } } } }),
                        onObjects(pageId, {
                            editObjectText: {
                                command: {
                                    replaceText: {
                                        range: { start, end: { ...start, offset: PLACEHOLDER.length } },
                                        text: given.text.replace(/\r\n?/gu, "\n"),
                                    },
                                },
                            },
                        }),
                    );
                    return textObject(id, fonts.get(given.font)!, at, cos, sin, PLACEHOLDER);
                }
            }
        });
        commands.push(
            onObjects(pageId, {
                insertObjects: { parent: null, index: objectsOf(session, pageId).length, objects: made },
            }),
        );
        const ids = inOneStep(session, () => {
            const outcomes = commands.map((command) => session.execute(command));
            // A text box's paragraph is there to frame and type in only once the page is laid out again.
            for (const command of after) {
                laidOut(session, index);
                session.execute(command);
            }
            return outcomeIds(outcomes);
        });
        return answer(session, n, ids.length > 0 ? ids : inserted);
    },
});
