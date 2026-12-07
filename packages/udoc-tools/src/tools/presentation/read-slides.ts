import type { ShapeGraphicData, ShapeNode, ShapeNonVisualProperties, ShapeTree } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { shapesOf } from "../../shapes.ts";
import { tableText } from "../../table.ts";
import { storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { layoutNames, slideHead } from "./slides.ts";

/** The most characters of slides one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

const kinds = [
    "shape",
    "picture",
    "media",
    "table",
    "chart",
    "diagram",
    "object",
    "model",
    "group",
    "connector",
    "other",
] as const;

/** A shape as read: what it is and what it says. */
export interface ShapeRead {
    id: string;
    name: string;
    kind: (typeof kinds)[number];
    placeholder?: string;
    hidden?: true;
    text?: string;
    table?: string[][];
    alt?: string;
    shapes?: ShapeRead[];
}

const shape = z.object({
    id: z.string().describe("Its id."),
    name: z.string().describe("Its name, such as `Title 1`. Empty for a shape without one."),
    kind: z
        .enum(kinds)
        .describe(
            "What it is: `shape` for a text box, a placeholder or a drawn shape; `media` for a video or a sound; " +
                "`diagram` for a SmartArt graphic; `object` for an embedded one; `model` for a 3D model.",
        ),
    placeholder: z
        .string()
        .optional()
        .describe(
            "The placeholder it fills, such as `title`, `body` or `slideNumber`. Absent for one that fills none.",
        ),
    hidden: z.literal(true).optional().describe("Present for a shape hidden on the slide."),
    text: z.string().optional().describe("Its text, a line per paragraph. Absent for one without text."),
    table: z.array(z.array(z.string())).optional().describe("A table's cells' text, row by row."),
    alt: z.string().optional().describe("Its alternative text, which describes a picture to who can't see it."),
    get shapes(): z.ZodOptional<z.ZodArray<z.ZodType<ShapeRead>>> {
        return z
            .array(shape as z.ZodType<ShapeRead>)
            .optional()
            .describe("A group's shapes, back to front.");
    },
});

/** What slides hold: their shapes, back to front, and their speaker notes. */
export const presentationReadSlides = defineTool({
    name: "read_slides",
    description:
        "Reads the content of slides `from` to `to`, all of them by default: each slide's shapes in stacking " +
        "order, back to front, each with its id, name and kind, the placeholder it fills, its text, a table's " +
        "cells, a picture's alternative text and a group's shapes; and the slide's speaker notes. It doesn't say " +
        "where shapes sit or how they look. On a large presentation it stops short to keep its answer short, and " +
        "`next` says where to go on. It reads each slide it gives, so reading a large presentation whole takes a " +
        "while: list_slides and find_text find the slides you need. Others may be editing as you read, which can " +
        "change what a slide holds, and its number, but never its id.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first slide to read."),
        to: z.int().min(1).optional().describe("The number of the last slide to read. Absent for the last of all."),
    }),
    output: z.object({
        slides: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, as people see it."),
                id: z.string().describe("Its id, which stays the same as slides are added, moved and deleted."),
                layout: z
                    .string()
                    .optional()
                    .describe("The name of the slide layout it's built on, such as `Title and Content`."),
                hidden: z.literal(true).optional().describe("Present for a slide the slide show skips."),
                shapes: z.array(shape).describe("Its shapes, back to front."),
                notes: z.string().optional().describe("Its speaker notes. Absent for a slide without any."),
            }),
        ),
        next: z
            .int()
            .min(1)
            .optional()
            .describe(
                "The number of the next slide to read, where this stopped short of `to` to keep its answer " +
                    "short: read again from it. Absent where it read through `to`.",
            ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, { from, to }) => {
        const { model } = session.presentation;
        const ids = model.root.slideIds();
        const last = Math.min(to ?? ids.length, ids.length);
        const layouts = layoutNames(session);
        const slides = [];
        let size = 0;
        for (let n = from; n <= last; n++) {
            const id = ids[n - 1]!;
            const tree = model.shapeTree({ slide: id }).dump();
            const notes = notesOf(model.shapeTree({ notes: id }).dump());
            const slide = {
                ...slideHead(session, id, n, layouts),
                shapes: tree && "group" in tree.root ? tree.root.group.children.map(read) : [],
                ...(notes ? { notes } : {}),
            };
            size += JSON.stringify(slide).length;
            // Always at least one slide, however much it holds.
            if (size > LIMIT && slides.length > 0) return { slides, next: n };
            slides.push(slide);
        }
        return { slides };
    },
});

/** `node`, read: what it is and what it says, and a group's shapes. */
function read(node: ShapeNode): ShapeRead {
    if ("group" in node) {
        return { ...head(node.group.id, node.group.nonVisual, "group"), shapes: node.group.children.map(read) };
    }
    if ("shape" in node) {
        const { id, nonVisual, textBody } = node.shape;
        const text = textBody ? storyText(textBody.story) : "";
        return { ...head(id, nonVisual, "shape"), ...(text.trim() ? { text } : {}) };
    }
    if ("picture" in node) {
        const { id, nonVisual } = node.picture;
        return head(id, nonVisual, nonVisual.media ? "media" : "picture");
    }
    if ("connector" in node) return head(node.connector.id, node.connector.nonVisual, "connector");
    const { id, nonVisual, graphic } = node.graphicFrame;
    if ("table" in graphic) return { ...head(id, nonVisual, "table"), table: tableText(graphic.table) };
    return head(id, nonVisual, graphicKind(graphic));
}

/** What every shape says of itself: its id, name, kind, the placeholder it fills, whether it's hidden, its alt text. */
function head(id: string, nonVisual: ShapeNonVisualProperties, kind: ShapeRead["kind"]): ShapeRead {
    const alt = nonVisual.description?.trim();
    return {
        id,
        name: nonVisual.name,
        kind,
        ...(nonVisual.placeholder ? { placeholder: nonVisual.placeholder.kind } : {}),
        ...(nonVisual.hidden ? { hidden: true as const } : {}),
        ...(alt ? { alt } : {}),
    };
}

/** What a graphic frame holds, other than a table. */
function graphicKind(graphic: ShapeGraphicData): ShapeRead["kind"] {
    if ("chart" in graphic || "chartEx" in graphic) return "chart";
    if ("diagram" in graphic) return "diagram";
    if ("oleObject" in graphic) return "object";
    if ("model3d" in graphic) return "model";
    return "other";
}

/** A slide's speaker notes: the text of its notes' body placeholders. */
function notesOf(tree: ShapeTree | undefined): string {
    const texts = [];
    for (const { nonVisual, textBody } of tree ? shapesOf(tree) : []) {
        if (nonVisual.placeholder?.kind === "body" && textBody) texts.push(storyText(textBody.story));
    }
    return texts.join("\n").trim();
}
