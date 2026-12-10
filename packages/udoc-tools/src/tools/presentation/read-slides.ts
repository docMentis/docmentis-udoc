import type { ShapeNode, ShapeTree, Table, TextStory, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import {
    CELLS,
    cellsRead,
    type Fit,
    fit,
    levelOf,
    paragraphFields,
    paragraphOf,
    paragraphRead,
    says,
    type ShapeHead,
    type ShownParagraphRead,
    shapeFields,
    shapeHead,
    shownFields,
    type TextRead,
    textRead,
} from "../../read.ts";
import { anyShape, kindOf, shapesOf } from "../../shapes.ts";
import type { TextSource } from "../../source.ts";
import type { NotesStep, SlideStep } from "../../steps.ts";
import { defineTool } from "../../tool.ts";
import { type SlideTextPath, slideTextPath } from "./address.ts";
import { type Box, type SlidePage, boxOf, laidOut, round } from "./place.ts";
import { layoutNames, slideHead } from "./slides.ts";

/** The most characters of slides one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** A text on a slide or in its notes, as read: a shape's, how it fits its box too, or a table cell's. */
export interface SlideTextRead extends TextRead<SlideTextPath, ShownParagraphRead> {
    fit?: Fit | undefined;
}

/** Where a shape a slide shows from its slide layout or slide master is from. */
type Beneath = "layout" | "master";

/** A shape as read: what it is, where it stands and what it says. */
export interface ShapeRead extends ShapeHead, Partial<Box> {
    from?: Beneath | undefined;
    placeholder?: string | undefined;
    text?: SlideTextRead | undefined;
    cells?: SlideTextRead[][] | undefined;
    shapes?: ShapeRead[] | undefined;
}

/** A text on a slide, as read: the path to it, how it fits its box, and its paragraphs. */
export const slideText = z.object({
    at: slideTextPath.describe("The path to it, which the editing tools take: `[{ slide }, { shape }]`, say."),
    fit: fit.optional(),
    blocks: z.array(z.object({ ...paragraphFields, ...shownFields })).describe("Its paragraphs, in order."),
});

const shape = z.object({
    ...shapeFields,
    from: z
        .enum(["layout", "master"])
        .optional()
        .describe(
            "Where a shape the slide shows from its slide layout or slide master is from: `layout` or `master`. " +
                "These come first, beneath the slide's own, without their text, and the editing tools don't take " +
                "them. Absent for the slide's own.",
        ),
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
        "rotation on the slide, its text, a table's cells, a picture's alternative text and a group's shapes, " +
        "beneath them those its slide layout and slide master show on it; and the slide's speaker notes. A text, " +
        "a shape's or a cell's, comes with its `at`, which the editing tools take, and its paragraphs, each with " +
        "its `start` and `end` in it and its list level. A shape's text also says how it fits its box, and each " +
        "of its paragraphs the bullet or number it shows and how many lines it takes. Positions are in points " +
        "from the slide's upper left, a group's shapes' too, and `slideSize` gives the slide's size. It doesn't " +
        "say how shapes look. On a large presentation it stops short to keep its answer short, and `next` says " +
        "where to go on. It lays out each slide it gives, so reading a large presentation whole takes a while: " +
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
        const parts = new Parts(session);
        const slides = [];
        let size = 0;
        for (let n = from; n <= last; n++) {
            const id = ids[n - 1]!;
            const tree = model.shapeTree({ slide: id }).dump();
            const page = laidOut(session, n);
            const on = new SlideReader({ slide: id }, { slide: n }, page);
            const inNotes = new SlideReader({ notes: id }, { slide: n, notes: true });
            const notes = notesOf(model.shapeTree({ notes: id }).dump(), inNotes);
            const own = tree && "group" in tree.root ? tree.root.group.children.map((node) => on.shape(node)) : [];
            const slide = {
                ...slideHead(session, id, n, layouts),
                shapes: [...(page ? beneath(page, () => parts.of(model.slide(id).slideLayoutId())) : []), ...own],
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

/** What a slide's layout shows of a paragraph of a shape's text, by where it starts and ends in it. */
interface Shown {
    label(start: number): string | undefined;
    lines(start: number, end: number): number;
}

/** Reads the shapes on a slide, or on its notes page, and their text. */
class SlideReader {
    readonly #step: SlideStep | NotesStep;
    readonly #where: TextSource;
    readonly #page: SlidePage | undefined;

    /** A reader of the shapes `step` reaches, their texts' sources `where`, each shape as `page` lays it out. */
    constructor(step: SlideStep | NotesStep, where: TextSource, page?: SlidePage) {
        this.#step = step;
        this.#where = where;
        this.#page = page;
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

    /**
     * The text of shape `id`, `story`, read: as laid out too, where it is, how
     * it fits its box, and each paragraph's label and lines.
     */
    shapeText(id: string, story: TextStory): SlideTextRead {
        const at: SlideTextPath = [this.#step, { shape: id }];
        const body = this.#page?.textBody(id);
        const height = body?.contentHeight();
        if (!body || height === undefined) return this.text(story, at);
        const labels = new Map(body.frame.paragraphLabels());
        const { blocks } = this.text(story, at, {
            label: (start) => labels.get(start)?.trim() || undefined,
            lines: (start, end) =>
                new Set(body.frame.selectionRectsOnLines(start, end).flatMap(([line]) => line ?? [])).size,
        });
        const room = body.frame.settings.height();
        const scale = body.fontScale() ?? 1;
        const reduction = body.lineSpaceReduction() ?? 0;
        const fit = {
            height: round(height),
            ...(room != null ? { room: round(room) } : {}),
            ...(scale < 1 ? { fontScale: share(scale) } : {}),
            ...(reduction > 0 ? { lineSpacingReduction: share(reduction) } : {}),
        };
        return { at, fit, blocks };
    }

    /** `story`, which `at` reaches, read: its paragraphs, each with its level, and as `shown` shows it. */
    text(story: TextStory, at: SlideTextPath, shown?: Shown): SlideTextRead {
        return textRead(story, at, (placed): ShownParagraphRead | undefined => {
            const paragraph = paragraphOf(placed);
            if (!paragraph) return undefined;
            const level = levelOf(paragraph);
            const [start, end] = [placed.start.offset, placed.end.offset];
            const label = shown?.label(start);
            // Its end, the mark, too: an empty paragraph takes a line.
            const lines = shown?.lines(start, end + 1) ?? 1;
            return {
                ...paragraphRead(story, placed, paragraph, this.#where),
                ...(level > 1 ? { level } : {}),
                ...(label !== undefined ? { label } : {}),
                ...(lines > 1 ? { lines } : {}),
            };
        });
    }

    /** Where shape `id` stands, as laid out. */
    #place(id: string): Box | undefined {
        const placement = this.#page?.nodePlacement(id);
        return placement && boxOf(...placement);
    }
}

/** `value`, a share, to a thousandth: autofit's 92.5% as `0.925`. */
function share(value: number): number {
    return Math.round(value * 1000) / 1000;
}

/** A shape of a slide layout or slide master, and which. */
interface PartShape {
    node: ShapeNode;
    from: Beneath;
}

/** The shapes of the presentation's slide layouts and slide masters, each part's loaded once. */
class Parts {
    readonly #session: WasmSession;
    readonly #masters: { id: string; slideLayouts: { id: string }[] }[];
    readonly #layouts = new Map<string, Map<string, PartShape>>();

    constructor(session: WasmSession) {
        this.#session = session;
        this.#masters = session.presentation.model.slideMasters.summary();
    }

    /** The shapes of slide layout `id` and of its slide master, by id. */
    of(id: string): Map<string, PartShape> {
        let shapes = this.#layouts.get(id);
        if (!shapes) {
            const { model } = this.#session.presentation;
            const master = this.#masters.find(({ slideLayouts }) => slideLayouts.some((layout) => layout.id === id));
            shapes = new Map([
                ...topOf(master && model.slideMaster(master.id).shapeTree.dump(), "master"),
                ...topOf(model.slideLayout(id).shapeTree.dump(), "layout"),
            ]);
            this.#layouts.set(id, shapes);
        }
        return shapes;
    }
}

/** The shapes at the top of `tree`, a part's, by id, each `from` it. */
function topOf(tree: ShapeTree | undefined, from: Beneath): [string, PartShape][] {
    if (!tree || !("group" in tree.root)) return [];
    return tree.root.group.children.map((node) => [anyShape(node).id, { node, from }]);
}

/**
 * The shapes `page` shows beneath a slide's own, from its slide layout and
 * slide master, whose shapes `parts` gives, read where it shows any: bottom
 * up, each with where it's from and where it stands, without its text.
 */
function beneath(page: SlidePage, parts: () => ReadonlyMap<string, PartShape>): ShapeRead[] {
    const ids = page.underlayNodes();
    if (ids.length === 0) return [];
    const shapes = parts();
    return ids.flatMap((id) => {
        const shape = shapes.get(id);
        if (!shape) return [];
        const { nonVisual } = anyShape(shape.node);
        const placement = nonVisual.hidden ? undefined : page.underlayPlacement(id);
        return [
            {
                ...shapeHead(id, nonVisual, kindOf(shape.node)),
                from: shape.from,
                ...(placement && boxOf(...placement)),
            },
        ];
    });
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
