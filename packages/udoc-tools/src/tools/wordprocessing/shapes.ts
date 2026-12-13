import type {
    ShapeCommand,
    ShapeSelection,
    TextCommand,
    TextDrawing,
    TextDrawingCommand,
    UDocCommand,
    UDocSelection,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { shapeIdOf } from "../../shapes.ts";
import { drawingsOf } from "../../text.ts";
import { WORD_TRACKING } from "../../track.ts";
import type { OfficeShapes, Placing, ShapeTreeAt, ShapesAt } from "../drawing/shape/office.ts";
import type { PathText } from "../../steps.ts";
import { EDIT_TEXT_ERRORS, type EditTextPath, editTextAt, editTextPath } from "./address.ts";
import { type DrawingPropertiesRead, drawingPropertiesRead } from "./drawing-settings.ts";
import { wordprocessingPages } from "./pages.ts";
import {
    type DrawingRead,
    drawnShapeIn,
    wordDrawing,
    wordDrawingsRead,
    wordShapesAreas,
    wordShapesPropertiesRead,
} from "./read-text.ts";
import { BodyLayout } from "./body-layout.ts";

/** Where shapes are in a Word document: the text their drawings are in, and their ids. */
const address = {
    at: editTextPath,
    shapes: z
        .array(z.string())
        .min(1)
        .describe(
            "The shapes' ids, as read_text gives them among a paragraph's drawings: a drawing's own id, for the " +
                "drawing whole, or the id of a shape in it, a group's.",
        ),
};

/** What a shape tool answers with in a Word document: the drawings the shapes are in, as read_text gives them now. */
const now = {
    drawings: z
        .array(wordDrawing as z.ZodType<DrawingRead>)
        .describe(
            "The drawings the shapes are in now, each once, as read_text gives them, laid out: the page each " +
                "stands on and where, but a hidden one, its shapes, and how a text box's text fits it.",
        ),
};

/** What read_shape_properties answers with in a Word document: the shapes, read for their properties. */
const properties = {
    shapes: z
        .array(drawingPropertiesRead as z.ZodType<DrawingPropertiesRead>)
        .describe(
            "The shapes, in the order given, each read for its properties: a drawing whole with how it stands in " +
                "the text.",
        ),
};

/** Why the tools arranging shapes don't move a drawing whole: what places it in the text does. */
const WHOLE =
    "A drawing whole stands where its placement in the text puts it, which set_drawing_placement and " +
    "set_drawing_extents set: these arrange the shapes in a drawing's group.";

/**
 * How a Word document names its shapes for the shape tools: a drawing in its
 * text, a picture, a text box, a drawn shape or a group, by its id, taken
 * whole, or a shape in it, a group's, by the shape's. A drawing whole goes
 * with the text it's in.
 */
export const wordprocessingShapes = {
    docType: "wordprocessing",
    tracking: WORD_TRACKING,
    address,
    what: "shapes in the text `at` reaches: its drawings, pictures, text boxes and drawn shapes, and the shapes in a drawing's group",
    hidden: "in its place in the text",
    errors: EDIT_TEXT_ERRORS,
    reads: "read_text",
    nowSaid:
        "the drawings they're in, as read_text gives them now, laid out: the page each stands on, where, and how " +
        "a text box's text fits it",
    now,
    shapesAt,
    readShapes: (session, { at, shapes }) => ({
        drawings: wordDrawingsRead(session, at, drawingsHolding(session, at, shapes)),
    }),
    properties,
    readProperties: (session, { at, shapes }) => ({
        shapes: wordShapesPropertiesRead(session, at, [...new Set(shapes)]),
    }),
    siblings: "side by side in one group of one drawing",
    whole: WHOLE,
    placing: (session, { at }, id) => wordPlacing(session, at, id),
    pages: { ...wordprocessingPages, noun: "page" },
    areas: (session, { at, shapes }) => wordShapesAreas(session, at, [...new Set(shapes)]),
    unlaid:
        "Drawings in a table cell or a text box aren't laid out where the tools find them: render_pages renders " +
        "the pages whole.",
} as const satisfies OfficeShapes<
    typeof address,
    (typeof EDIT_TEXT_ERRORS)[number],
    typeof now,
    typeof properties,
    typeof WORD_TRACKING
>;

/**
 * The ids of the drawings in the text `at` reaches that hold shapes `ids`,
 * each once, in the order the first of each is given. Rejects as
 * {@link shapesAt} does.
 */
function drawingsHolding(session: WasmSession, at: EditTextPath, ids: readonly string[]): string[] {
    const text = editTextAt(session, at);
    return [...new Set(ids.map((id) => found(text, id).placed.drawing.id))];
}

/** Shape `id` in `text`'s drawings. Rejects with a `no_shape` `ToolError` for one it hasn't. */
function found(text: PathText, id: string): NonNullable<ReturnType<typeof drawnShapeIn>> {
    const shape = text.story && drawnShapeIn(text.story, id);
    if (!shape) throw new ToolError("no_shape", `${capital(text.name)} has no drawing or shape with the id ${id}.`);
    return shape;
}

/**
 * Shape `id` in the text `at` reaches, as the tools arranging shapes place
 * it: in the child space of each group it's in, its drawing's root group
 * among them, which stands in the drawing; and how the body's layout places
 * it and its group on its page, where the drawing is in a section's own text.
 * Rejects as {@link shapesAt} does.
 */
function wordPlacing(session: WasmSession, at: EditTextPath, id: string): Placing {
    const { placed, node, groups } = found(editTextAt(session, at), id);
    const page = "its page";
    const nowhere =
        "it's hidden, or in a drawing in a table cell or a text box, which isn't laid out where the tools find it";
    const parent = groups.at(-1);
    const [first] = at;
    if (at.length > 1 || !("section" in first) || !parent) {
        return { node, groups, laid: { shape: undefined, frame: undefined }, page, nowhere };
    }
    const laid = new BodyLayout(session).drawing(first.section, placed.offset);
    return {
        node,
        groups,
        laid: { shape: laid?.shapes.placement(shapeIdOf(node)), frame: laid?.shapes.placement(parent.id)?.[1] },
        page,
        nowhere,
    };
}

/**
 * Shapes `shapes` in the text `at` reaches, each once, in the order given: a
 * drawing whole, by its id, or a shape in one, a group's. Rejects as
 * `editTextAt` does, and with a `no_shape` `ToolError` naming every shape
 * it hasn't.
 */
function shapesAt(session: WasmSession, { at, shapes }: { at: EditTextPath; shapes: readonly string[] }): ShapesAt {
    const text = editTextAt(session, at);
    const given = [...new Set(shapes)].map((id) => ({ id, shape: text.story && drawnShapeIn(text.story, id) }));
    const unknown = given.filter(({ shape }) => !shape).map(({ id }) => id);
    if (unknown.length > 0) {
        throw new ToolError(
            "no_shape",
            `${capital(text.name)} has no drawing or shape with the id ${unknown.join(", ")}.`,
        );
    }
    // The shapes by the drawing each is in, each drawing its own tree.
    const trees = new Map<
        number,
        { placed: { drawing: TextDrawing; offset: number }; shapes: ShapeTreeAt["shapes"][number][] }
    >();
    for (const { id, shape } of given) {
        const { placed, node, whole, groups } = shape!;
        const entry = trees.get(placed.offset) ?? { placed, shapes: [] };
        trees.set(placed.offset, entry);
        entry.shapes.push(
            whole
                ? { id: shapeIdOf(node), node, name: `drawing ${placed.drawing.id}`, whole: WHOLE }
                : { id, node, name: `shape ${id}`, ...(groups.length > 0 ? { parent: groups.at(-1)!.id } : {}) },
        );
    }
    const edit =
        (offset: number) =>
        (command: ShapeCommand): UDocCommand =>
            text.edit({ editDrawing: { offset, command: { editShape: { command } } } });
    // The drawings are found in the text's story, which it has.
    const story = text.story!.id;
    const select =
        (offset: number) =>
        (shape: ShapeSelection): UDocSelection =>
            text.select({ drawing: { story, offset, shape } });
    const wholes = [...trees.values()].filter(({ shapes: held }) => held.some(({ whole }) => whole !== undefined));
    return {
        trees: [...trees.values()].map(({ placed, shapes: held }) => ({
            shapes: held,
            edit: edit(placed.offset),
            select: select(placed.offset),
        })),
        // A drawing whole goes with the text it's in, the last first so each before it stays where it was; a
        // shape in one, by the drawing's own command, first.
        deleting: () => [
            ...[...trees.values()]
                .filter((tree) => !wholes.includes(tree))
                .map(({ placed, shapes: held }) =>
                    edit(placed.offset)({ deleteShapes: { ids: held.map(({ id }) => id) } }),
                ),
            ...wholes
                .sort((a, b) => b.placed.offset - a.placed.offset)
                .map(({ placed: { offset } }) =>
                    text.edit({
                        replaceText: {
                            range: { start: { offset }, end: { offset: offset + 1 } },
                            fragment: { blocks: [] },
                        },
                    }),
                ),
        ],
    };
}

/** Drawings in the text a Word tool names, found: the text, each drawing with its slot, and how to edit one. */
export interface DrawingsAt {
    placed: { drawing: TextDrawing; offset: number }[];
    /** `command` on the drawing at slot `offset`, as a command on the document. */
    edit: (offset: number, command: TextDrawingCommand) => UDocCommand;
    /** `command` on the text they're in, as a command on the document. */
    editText: (command: TextCommand) => UDocCommand;
}

/**
 * Drawings `drawings` in the text `at` reaches, each once, in the order
 * given. Rejects as `editTextAt` does, and with a `no_drawing` `ToolError`
 * naming every drawing it hasn't.
 */
export function drawingsAt(
    session: WasmSession,
    { at, drawings }: { at: EditTextPath; drawings: readonly string[] },
): DrawingsAt {
    const text = editTextAt(session, at);
    const all = text.story ? drawingsOf(text.story) : [];
    const found = [...new Set(drawings)].map((id) => ({ id, at: all.find(({ drawing }) => drawing.id === id) }));
    const unknown = found.filter(({ at: placed }) => !placed).map(({ id }) => id);
    if (unknown.length > 0) {
        throw new ToolError("no_drawing", `${capital(text.name)} has no drawing with the id ${unknown.join(", ")}.`);
    }
    return {
        placed: found.map(({ at: drawing }) => drawing!),
        edit: (offset, command) => text.edit({ editDrawing: { offset, command } }),
        editText: (command) => text.edit(command),
    };
}
