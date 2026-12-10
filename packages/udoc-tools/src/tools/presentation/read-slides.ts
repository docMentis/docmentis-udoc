import type { ShapeNode, ShapeTree, Table, TextStory, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import {
    CELLS,
    cellsRead,
    type ParagraphRead,
    paragraphFields,
    paragraphOf,
    paragraphRead,
    says,
    type ShapeHead,
    shapeFields,
    shapeHead,
    type TextRead,
    textRead,
} from "../../read.ts";
import { anyShape, kindOf, shapesOf } from "../../shapes.ts";
import type { TextSource } from "../../source.ts";
import type { NotesStep, SlideStep } from "../../steps.ts";
import { defineTool } from "../../tool.ts";
import { type SlideTextPath, slideTextPath } from "./address.ts";
import { type Box, type Place, placer } from "./place.ts";
import { layoutNames, slideHead } from "./slides.ts";

/** The most characters of slides one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** A text on a slide or in its notes, as read: a shape's, or a table cell's. */
export type SlideTextRead = TextRead<SlideTextPath, ParagraphRead>;

/** A shape as read: what it is, where it stands and what it says. */
export interface ShapeRead extends ShapeHead, Partial<Box> {
    placeholder?: string | undefined;
    text?: SlideTextRead | undefined;
    cells?: SlideTextRead[][] | undefined;
    shapes?: ShapeRead[] | undefined;
}

/** A text on a slide, as read: the path to it, and its paragraphs. */
export const slideText = z.object({
    at: slideTextPath.describe("The path to it, which the editing tools take: `[{ slide }, { shape }]`, say."),
    blocks: z.array(z.object(paragraphFields)).describe("Its paragraphs, in order."),
});

const shape = z.object({
    ...shapeFields,
    placeholder: z
        .string()
        .optional()
        .describe(
            "The placeholder it fills, such as `title`, `body` or `slideNumber`. Absent for one that fills none.",
        ),
    x: z
        .number()
        .optional()
        .describe(
            "How far its left edge is from the slide's, in points, as it would stand unturned. Absent, with `y`, " +
                "`width` and `height`, for a hidden shape, and one with nowhere to stand: a placeholder its slide " +
                "layout has no place for, or a shape without a position.",
        ),
    y: z
        .number()
        .optional()
        .describe("How far its top edge is from the slide's, in points, as it would stand unturned."),
    width: z.number().optional().describe("Its width, in points."),
    height: z.number().optional().describe("Its height, in points."),
    rotation: z
        .number()
        .optional()
        .describe("How far it's turned clockwise about its center, in degrees. Absent for one that isn't."),
    text: slideText.optional().describe("Its text. Absent for one that says nothing."),
    cells: z.array(z.array(slideText)).optional().describe(CELLS),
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
        "order, back to front, each with its id, name and kind, the placeholder it fills, its position, size and " +
        "rotation on the slide, its text, a table's cells, a picture's alternative text and a group's shapes; and " +
        "the slide's speaker notes. A text, a shape's or a cell's, comes with its `at`, which the editing tools " +
        "take, and its paragraphs, each with its `start` and `end` in it. Positions are in points from the " +
        "slide's upper left, a group's shapes' too, and `slideSize` gives the slide's size. It doesn't say how " +
        "shapes look. On a large presentation it stops short to keep its answer short, and `next` says where to " +
        "go on. It lays out each slide it gives, so reading a large presentation whole takes a while: " +
        "get_structure and find_text find the slides you need. Others may be editing as you read, which can " +
        "change what a slide holds, and its number, but never its id.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first slide to read."),
        to: z.int().min(1).optional().describe("The number of the last slide to read. Absent for the last of all."),
    }),
    output: z.object({
        slideSize: z
            .object({ width: z.number(), height: z.number() })
            .optional()
            .describe("Every slide's size, in points, 72 to the inch. Absent where the file gives none."),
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
                notes: z
                    .array(slideText)
                    .optional()
                    .describe(
                        "Its speaker notes: the text of each body placeholder on its notes page that says " +
                            "anything, most often one, `at` `[{ notes }, { shape }]`. Absent for a slide without any.",
                    ),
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
        const slideSize = model.root.slideSize();
        const sized =
            slideSize !== undefined ? { slideSize: { width: slideSize.width, height: slideSize.height } } : {};
        const layouts = layoutNames(session);
        const slides = [];
        let size = 0;
        for (let n = from; n <= last; n++) {
            const id = ids[n - 1]!;
            const tree = model.shapeTree({ slide: id }).dump();
            const on = new SlideReader({ slide: id }, { slide: n }, placer(session, n));
            const inNotes = new SlideReader({ notes: id }, { slide: n, notes: true });
            const notes = notesOf(model.shapeTree({ notes: id }).dump(), inNotes);
            const slide = {
                ...slideHead(session, id, n, layouts),
                shapes: tree && "group" in tree.root ? tree.root.group.children.map((node) => on.shape(node)) : [],
                ...(notes.length > 0 ? { notes } : {}),
            };
            size += JSON.stringify(slide).length;
            // Always at least one slide, however much it holds.
            if (size > LIMIT && slides.length > 0) return { ...sized, slides, next: n };
            slides.push(slide);
        }
        return { ...sized, slides };
    },
});

/**
 * Each cell of `table`, table shape `id`'s, on the slide or the notes page
 * `step` reaches, as read_slides reads it.
 */
export function slideCells(
    session: WasmSession,
    step: SlideStep | NotesStep,
    id: string,
    table: Table,
): SlideTextRead[][] {
    const notes = "notes" in step;
    const n = session.presentation.model.root.slideIds().indexOf(notes ? step.notes : step.slide) + 1;
    return new SlideReader(step, notes ? { slide: n, notes } : { slide: n }).cells(id, table);
}

/** Reads the shapes on a slide, or on its notes page, and their text. */
class SlideReader {
    readonly #step: SlideStep | NotesStep;
    readonly #where: TextSource;
    readonly #place: Place;

    /** A reader of the shapes `step` reaches, their texts' sources `where`, each shape where `place` puts it. */
    constructor(step: SlideStep | NotesStep, where: TextSource, place: Place = () => undefined) {
        this.#step = step;
        this.#where = where;
        this.#place = place;
    }

    /** `node` read: what it is, where it stands, what it says or its table's cells, and a group's shapes. */
    shape(node: ShapeNode): ShapeRead {
        const { id, nonVisual, textBody, graphic } = anyShape(node);
        const shape: ShapeRead = {
            ...shapeHead(id, nonVisual, kindOf(node)),
            ...(nonVisual.placeholder ? { placeholder: nonVisual.placeholder.kind } : {}),
            ...(nonVisual.hidden ? {} : this.#place(id)),
        };
        if ("group" in node) return { ...shape, shapes: node.group.children.map((child) => this.shape(child)) };
        if (graphic && "table" in graphic) return { ...shape, cells: this.cells(id, graphic.table) };
        const story = textBody?.story;
        return says(story) ? { ...shape, text: this.shapeText(id, story) } : shape;
    }

    /** The cells of `table`, table shape `id`'s, read. */
    cells(id: string, table: Table): SlideTextRead[][] {
        return cellsRead(table, id, [this.#step], (story, at) => this.text(story, at));
    }

    /** The text of shape `id`, `story`, read. */
    shapeText(id: string, story: TextStory): SlideTextRead {
        return this.text(story, [this.#step, { shape: id }]);
    }

    /** `story`, which `at` reaches, read: its paragraphs. */
    text(story: TextStory, at: SlideTextPath): SlideTextRead {
        return textRead(story, at, (placed) => {
            const paragraph = paragraphOf(placed);
            return paragraph && paragraphRead(story, placed, paragraph, this.#where);
        });
    }
}

/**
 * The speaker notes on a notes page whose shapes are `tree`, read by `reader`:
 * the text of each of its body placeholders that says anything.
 */
function notesOf(tree: ShapeTree | undefined, reader: SlideReader): SlideTextRead[] {
    const notes = [];
    for (const { id, nonVisual, textBody } of tree ? shapesOf(tree) : []) {
        const story = textBody?.story;
        if (nonVisual.placeholder?.kind === "body" && says(story)) notes.push(reader.shapeText(id, story));
    }
    return notes;
}
