import type {
    ShapeCommand,
    TextCommand,
    TextDrawing,
    TextDrawingCommand,
    UDocCommand,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { shapeIdOf } from "../../shapes.ts";
import { drawingsOf } from "../../text.ts";
import { WORD_TRACKING } from "../../track.ts";
import type { OfficeShapes, ShapesAt } from "../drawing/shape/office.ts";
import { SECTION_TEXT_ERRORS, type SectionTextPath, sectionTextAt, sectionTextPath } from "./address.ts";
import { type DrawingPropertiesRead, drawingPropertiesRead } from "./drawing-settings.ts";
import { wordprocessingPages } from "./pages.ts";
import {
    type DrawingRead,
    wordDrawing,
    wordDrawingsAreas,
    wordDrawingsPropertiesRead,
    wordDrawingsRead,
} from "./read-text.ts";

/** Where shapes are in a Word document: the text they're drawn in, and their drawings' ids. */
const address = {
    at: sectionTextPath,
    drawings: z
        .array(z.string())
        .min(1)
        .describe("The drawings' ids, as read_text gives them among a paragraph's drawings."),
};

/** What a shape tool answers with in a Word document: the drawings, as read_text gives them now. */
const now = {
    drawings: z
        .array(wordDrawing as z.ZodType<DrawingRead>)
        .describe(
            "The drawings now, as read_text gives them, laid out: the page each stands on and where, but a hidden " +
                "one, and how a text box's text fits it.",
        ),
};

/** What read_shape_properties answers with in a Word document: the drawings, read for their properties. */
const properties = {
    drawings: z
        .array(drawingPropertiesRead as z.ZodType<DrawingPropertiesRead>)
        .describe("The drawings, in the order given, each read for its properties, by the drawing's id."),
};

/**
 * How a Word document names its shapes for the shape tools: a drawing in its
 * text, a picture, a text box or a drawn shape, by its id, each its own shape
 * tree, run on as a whole. A drawing goes with the text it's in.
 */
export const wordprocessingShapes = {
    docType: "wordprocessing",
    tracking: WORD_TRACKING,
    address,
    what: "drawings in the text `at` reaches: its pictures, text boxes and shapes",
    hidden: "in its place in the text",
    errors: SECTION_TEXT_ERRORS,
    reads: "read_text",
    nowSaid:
        "the drawings, as read_text gives them now, laid out: the page each stands on, where, and how a text " +
        "box's text fits it",
    now,
    shapesAt,
    readShapes: (session, { at, drawings }) => ({ drawings: wordDrawingsRead(session, at, [...new Set(drawings)]) }),
    properties,
    readProperties: (session, { at, drawings }) => ({
        drawings: wordDrawingsPropertiesRead(session, at, [...new Set(drawings)]),
    }),
    named: "drawings",
    pages: { ...wordprocessingPages, noun: "page" },
    areas: (session, { at, drawings }) => wordDrawingsAreas(session, at, [...new Set(drawings)]),
    unlaid:
        "Drawings in a table cell or a text box aren't laid out where the tools find them: render_pages renders " +
        "the pages whole.",
} as const satisfies OfficeShapes<
    typeof address,
    (typeof SECTION_TEXT_ERRORS)[number],
    typeof now,
    typeof properties,
    typeof WORD_TRACKING
>;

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
 * given. Rejects as `sectionTextAt` does, and with a `no_drawing` `ToolError`
 * naming every drawing it hasn't.
 */
export function drawingsAt(
    session: WasmSession,
    { at, drawings }: { at: SectionTextPath; drawings: readonly string[] },
): DrawingsAt {
    const text = sectionTextAt(session, at);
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

/** Drawings `drawings` in the text `at` reaches, as the shape tools find shapes: as `drawingsAt` rejects. */
function shapesAt(
    session: WasmSession,
    { at, drawings }: { at: SectionTextPath; drawings: readonly string[] },
): ShapesAt {
    const text = sectionTextAt(session, at);
    const { placed, edit } = drawingsAt(session, { at, drawings });
    return {
        trees: placed.map(({ drawing, offset }) => ({
            shapes: [{ id: shapeIdOf(drawing.tree.root), node: drawing.tree.root, name: `drawing ${drawing.id}` }],
            edit: (command: ShapeCommand): UDocCommand => edit(offset, { editShape: { command } }),
        })),
        // The text each is in, the last first, so each before it stays where it was.
        deleting: () =>
            [...placed]
                .sort((a, b) => b.offset - a.offset)
                .map(({ offset }) =>
                    text.edit({
                        replaceText: {
                            range: { start: { offset }, end: { offset: offset + 1 } },
                            fragment: { blocks: [] },
                        },
                    }),
                ),
    };
}
