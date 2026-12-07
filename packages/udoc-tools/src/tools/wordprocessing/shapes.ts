import type { ShapeCommand, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { shapeIdOf } from "../../shapes.ts";
import { drawingsOf } from "../../text.ts";
import type { OfficeShapes, ShapesAt } from "../drawing/shape/office.ts";
import { sectionEdit, sectionStory } from "./address.ts";

/** Where shapes are in a Word document: the section whose text they're drawn in, and their drawings' ids. */
const address = {
    section: z.string().describe("The id of the section they're in, as read_document gives it."),
    drawings: z
        .array(z.string())
        .min(1)
        .describe("The drawings' ids, as read_document gives them among a paragraph's drawings."),
};

/**
 * How a Word document names its shapes for the shape tools: a drawing in a
 * section's text, a picture, a text box or a drawn shape, by its id, each
 * its own shape tree, run on as a whole. A drawing goes with the text it's in.
 */
export const wordprocessingShapes = {
    docType: "wordprocessing",
    address,
    what: "drawings in a section's text: its pictures, text boxes and shapes",
    hidden: "in its place in the text",
    errors: ["no_section", "no_drawing"],
    shapesAt,
} as const satisfies OfficeShapes<typeof address, "no_section" | "no_drawing">;

/**
 * Drawings `drawings` in section `section`'s text, each once, in the order
 * given. Rejects with a `no_section` `ToolError` for a section there isn't,
 * and a `no_drawing` one naming every drawing it hasn't.
 */
function shapesAt(
    session: WasmSession,
    { section, drawings }: { section: string; drawings: readonly string[] },
): ShapesAt {
    const body = sectionStory(session, section);
    const all = drawingsOf(body);
    const found = [...new Set(drawings)].map((id) => ({ id, at: all.find(({ drawing }) => drawing.id === id) }));
    const unknown = found.filter(({ at }) => !at).map(({ id }) => id);
    if (unknown.length > 0) {
        throw new ToolError("no_drawing", `Section ${section} has no drawing with the id ${unknown.join(", ")}.`);
    }
    const placed = found.map(({ at }) => at!);
    return {
        trees: placed.map(({ drawing, offset }) => ({
            shapes: [{ id: shapeIdOf(drawing.tree.root), node: drawing.tree.root, name: `drawing ${drawing.id}` }],
            edit: (command: ShapeCommand): UDocCommand =>
                sectionEdit(body, { editDrawing: { offset, command: { editShape: { command } } } }),
        })),
        // The text each is in, the last first, so each before it stays where it was.
        deleting: () =>
            [...placed]
                .sort((a, b) => b.offset - a.offset)
                .map(({ offset }) =>
                    sectionEdit(body, {
                        replaceText: {
                            range: { start: { offset }, end: { offset: offset + 1 } },
                            fragment: { blocks: [] },
                        },
                    }),
                ),
    };
}
