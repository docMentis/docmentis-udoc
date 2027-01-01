import type { ShapeNode, ShapeTree, TableCellRef, TextStory, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { rowBindings, slideBindingsOf } from "../../binding.ts";
import { boxOf, concat, lifted, translation } from "../../box.ts";
import { fitOf, LaidOutText, type ShapesLayout, type TextBodyLayout } from "../../laid-out.ts";
import {
    boxFields,
    CELLS,
    cellsRead,
    type Fit,
    fit,
    merges,
    paragraphFields,
    paragraphOf,
    says,
    type ShapeRead as AnyShapeRead,
    type ShapeReading,
    type ShownParagraphRead,
    shapeFields,
    shapeHead,
    shapeRead,
    shownParagraphRead,
    type Stretch,
    type TextRead,
    textRead,
} from "../../read.ts";
import {
    type ColorResolver,
    type ParagraphPropertiesRead,
    type PropertiesReading,
    type ShapePropertiesRead,
    shapePropertiesOf,
    paragraphPropertiesFields,
    paragraphPropertiesRead,
    paragraphValues,
    textPropertiesRead,
} from "../../read-properties.ts";
import { type PageArea, type ShapeArea, textAreas } from "../../render.ts";
import { settled, substitutionsOf, substitutionsOutput } from "../../settle.ts";
import { anyShape, kindOf, shapesOf } from "../../shapes.ts";
import type { TextSource } from "../../source.ts";
import { type NotesStep, type SlideStep, shapeNodeIn } from "../../steps.ts";
import { bodyStory } from "../../text.ts";
import { type ParagraphName, paragraphProperties } from "../../text-properties.ts";
import { defineTool } from "../../tool.ts";
import { type SlideTextPath, slideTextAt, slideTextPath, treeAt } from "./address.ts";
import { fillRead, readFill } from "../../paint.ts";
import { type SlidePage, laidOut } from "./place.ts";
import { layoutNames, slideHead } from "./slides.ts";
import { transitionRead, transitionReadOf } from "./transition.ts";

/** The most characters of slides one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** A text on a slide or in its notes, as read: a shape's, how it fits its box too, or a table cell's. */
export type SlideTextRead = TextRead<SlideTextPath, ShownParagraphRead>;

/** Where a shape a slide shows from its slide layout or slide master is from. */
type Beneath = "layout" | "master";

/** What a slide's shape says of its own, as read: where it's from, and the placeholder it fills. */
interface SlideOwn {
    from?: Beneath | undefined;
    placeholder?: string | undefined;
}

/** A shape as read: as every doc type reads one, with where it's from and the placeholder it fills. */
export interface ShapeRead extends AnyShapeRead<SlideTextRead>, SlideOwn {
    shapes?: ShapeRead[] | undefined;
}

/** A text on a slide, as read: the path to it, how it fits its box, and its paragraphs. */
export const slideText = z.object({
    at: slideTextPath.describe("The path to it, which the editing tools take: `[{ slide }, { shape }]`, say."),
    fit: fit.optional(),
    blocks: z.array(z.object(paragraphFields)).describe("Its paragraphs, in order."),
});

/** A shape on a slide, as read. */
export const slideShape = z.object({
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
    ...boxFields,
    text: slideText.optional().describe("Its text. Absent for one that says nothing."),
    rowBindings,
    merges,
    cells: z.array(z.array(slideText)).optional().describe(CELLS),
    get shapes(): z.ZodOptional<z.ZodArray<z.ZodType<ShapeRead>>> {
        return z
            .array(slideShape as z.ZodType<ShapeRead>)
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
        "beneath them those its slide layout and slide master show on it; the slide's background; the transition " +
        "a slide show arrives at it by, and how many animations it plays; and its speaker notes. A text, " +
        "a shape's or a cell's, comes with its `at`, which the editing tools take, and its paragraphs, each with " +
        "its `start` and `end` in it and, as laid out, its list level, the bullet or number it shows and how many " +
        "lines it takes; a shape's text also says how it fits its box. Text, tables and shapes read as read_text " +
        "reads a Word document's. Positions are in points " +
        "from the slide's upper left, a group's shapes' too, and `slideSize` gives the slide's size. How a text " +
        "and a shape look, read_text_properties and read_shape_properties give. On a large presentation it stops short to keep its answer short, and `next` says " +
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
                n: z.int().min(1).describe("Its number, counting from 1, as get_structure counts."),
                id: z.string().describe("Its id, which stays the same as slides are added, moved and deleted."),
                layout: z
                    .string()
                    .optional()
                    .describe("The name of the slide layout it's built on, such as `Title and Content`."),
                hidden: z.literal(true).optional().describe("Present for a slide the slide show skips."),
                background: fillRead
                    .optional()
                    .describe(
                        "What its background is filled with, as set_slide_background takes it: its own, else its " +
                            `layout's or its master's. ${fillRead.description}`,
                    ),
                transition: transitionRead.optional(),
                animations: z
                    .int()
                    .min(1)
                    .optional()
                    .describe("How many animations it plays, which read_animations gives. Absent for none."),
                bindings: z
                    .array(z.string())
                    .optional()
                    .describe(
                        "The binding places around whole slides it's in, in a template or an instance, each by " +
                            "its tag, outermost first: `{{#fund in funds}}`, or a choice's tag and its option's. " +
                            "Absent for none.",
                    ),
                shapes: z.array(slideShape).describe("Its shapes, back to front."),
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
        substitutions: substitutionsOutput,
    }),
    errors: ["layout_not_ready"],
    readOnly: true,
    docTypes: ["presentation"],
    // Read again as each font and picture the slides ask for arrives, so the read is of their layout once settled.
    run: async (session, { from, to }, context) => ({
        ...(await settled(context, () => slidesRead(session, from, to))),
        ...substitutionsOf(session),
    }),
});

/**
 * Slides `from` to `to` of the presentation `session` is on, the last where
 * `to` is absent, read as laid out now, each laid out where it isn't current:
 * as many as fit in {@link LIMIT}, at least one, and the next to read where it
 * stopped short.
 */
function slidesRead(session: WasmSession, from: number, to: number | undefined) {
    const { model } = session.presentation;
    const ids = model.root.slideIds();
    const last = Math.min(to ?? ids.length, ids.length);
    const slideSize = model.root.slideSize();
    const sized = slideSize !== undefined ? { slideSize: { width: slideSize.width, height: slideSize.height } } : {};
    const layouts = layoutNames(session);
    // A plain deck has no binding places, and finding them loads every slide.
    const ranges = model.automation.dump() !== undefined ? model.automation.slideBindingRanges() : [];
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
        const bindings = slideBindingsOf(ranges, n - 1);
        const shown = model.slide(id).background();
        const background = shown ? readFill(shown, (color) => model.slide(id).resolveColor(color)) : undefined;
        const transition = transitionReadOf(session, id);
        const animations = model.slide(id).animations().list.length;
        const slide = {
            ...slideHead(session, id, n, layouts),
            ...(background !== undefined ? { background } : {}),
            ...(transition !== undefined ? { transition } : {}),
            ...(animations > 0 ? { animations } : {}),
            ...(bindings.length > 0 ? { bindings } : {}),
            shapes: [...(page ? beneath(page, () => parts.of(model.slide(id).slideLayoutId())) : []), ...own],
            ...(notes.length > 0 ? { notes } : {}),
        };
        size += JSON.stringify(slide).length;
        // Always at least one slide, however much it holds.
        if (size > LIMIT && slides.length > 0) return { ...sized, slides, next: n };
        slides.push(slide);
    }
    return { ...sized, slides };
}

/**
 * The text `at` reaches, a shape's or a table cell's on a slide or in its
 * notes, as read_slides reads it now: those of its blocks `stretches` take in,
 * where an edit gives them, else all of them.
 */
export function slideTextRead(session: WasmSession, at: SlideTextPath, stretches?: readonly Stretch[]): SlideTextRead {
    const { story, ref } = slideTextAt(session, at);
    return readerOn(session, at[0]).textAt(at, story, ref, stretches);
}

/** The paragraph properties a presentation's paragraphs take, by name. */
const PARAGRAPH_NAMES = Object.keys(paragraphProperties) as ParagraphName[];

/** A text on a slide or in its notes, read for its properties. */
export type SlideTextPropertiesRead = TextRead<SlideTextPath, ParagraphPropertiesRead>;

/** A text on a slide or in its notes, read for its properties: its paragraphs', and their runs'. */
export const slideTextProperties: z.ZodType<SlideTextPropertiesRead> = z.object({
    at: slideTextPath.describe("The path to it, which the editing tools take."),
    blocks: z
        .array(z.object(paragraphPropertiesFields({}, paragraphValues, PARAGRAPH_NAMES)))
        .describe("Its paragraphs, in order."),
});

/**
 * The text `at` reaches, read for its properties now, as the slide lays it
 * out: the blocks `stretch` takes in, all of them where it's absent. A notes
 * page's, which isn't laid out, with those set on it alone.
 */
export function slideTextPropertiesRead(
    session: WasmSession,
    at: SlideTextPath,
    stretch?: Stretch,
): SlideTextPropertiesRead {
    const { story, ref } = slideTextAt(session, at);
    if (!story) return { at, blocks: [] };
    const [step] = at;
    const slide = "notes" in step ? step.notes : step.slide;
    const reading: PropertiesReading = {
        colors: (color) => session.presentation.model.slide(slide).resolveColor(color),
        paragraphNames: PARAGRAPH_NAMES,
        pages: false,
    };
    const laid = readerOn(session, step).laidAt(at, ref);
    return textPropertiesRead(
        story,
        at,
        (placed, runs) => {
            const paragraph = paragraphOf(placed);
            return paragraph && paragraphPropertiesRead(placed, paragraph, runs, laid, reading, {});
        },
        stretch,
    );
}

/**
 * Shapes `ids` on the slide or the notes page `step` reaches, a group's too,
 * read for their properties now, as the slide lays them out. A notes page's,
 * which isn't laid out, with those set on them alone.
 */
export function slideShapesPropertiesRead(
    session: WasmSession,
    step: SlideStep | NotesStep,
    ids: readonly string[],
): ShapePropertiesRead[] {
    const tree = treeAt(session, step);
    const reader = readerOn(session, step);
    const slide = "notes" in step ? step.notes : step.slide;
    const colors: ColorResolver = (color) => session.presentation.model.slide(slide).resolveColor(color);
    return ids.map((id) => reader.properties(shapeNodeIn(tree, id), colors));
}

/** Shapes `ids` on the slide or the notes page `step` reaches, a group's too, as read_slides reads them now. */
export function slideShapesRead(
    session: WasmSession,
    step: SlideStep | NotesStep,
    ids: readonly string[],
): ShapeRead[] {
    const tree = treeAt(session, step);
    const reader = readerOn(session, step);
    return ids.map((id) => reader.shape(shapeNodeIn(tree, id)));
}

/**
 * Where the blocks of the text `at` reaches from the one `range` starts in to
 * the one it ends in show on its slide, as render_text renders them.
 * Undefined for a text the slide doesn't lay out: a notes page's.
 */
export function slideTextAreas(
    session: WasmSession,
    at: SlideTextPath,
    range: { start: number; end: number },
): PageArea[] | undefined {
    const { story, ref } = slideTextAt(session, at);
    const [step] = at;
    if (!story || "notes" in step) return undefined;
    const laid = readerOn(session, step).laidAt(at, ref);
    const n = session.presentation.model.root.slideIds().indexOf(step.slide) + 1;
    return laid && textAreas(story, laid, range).map(({ rect, from }) => ({ n, rect, from }));
}

/**
 * Where shapes `ids` on the slide `step` reaches paint on it, as
 * render_shapes renders them. Undefined for a notes page's, which isn't laid
 * out.
 */
export function slideShapesAreas(
    session: WasmSession,
    step: SlideStep | NotesStep,
    ids: readonly string[],
): ShapeArea[] | undefined {
    if ("notes" in step) return undefined;
    const n = session.presentation.model.root.slideIds().indexOf(step.slide) + 1;
    const page = laidOut(session, n);
    return ids.map((id) => {
        const [placement, ink] = [page?.nodePlacement(id), page?.node(id).inkBounds()];
        return placement && ink ? { id, n, rect: lifted(ink, placement[1]) } : { id };
    });
}

/** A reader of the shapes `step` reaches: a slide's, laid out, or its notes page's, which isn't. */
function readerOn(session: WasmSession, step: SlideStep | NotesStep): SlideReader {
    const notes = "notes" in step;
    const n = session.presentation.model.root.slideIds().indexOf(notes ? step.notes : step.slide) + 1;
    return notes
        ? new SlideReader(step, { slide: n, notes })
        : new SlideReader(step, { slide: n }, laidOut(session, n));
}

/** Reads the shapes on a slide, or on its notes page, and their text, as every doc type reads them. */
class SlideReader {
    readonly #step: SlideStep | NotesStep;
    readonly #where: TextSource;
    readonly #layout: ShapesLayout | undefined;
    readonly #reading: ShapeReading<SlideTextRead, SlideOwn>;

    /** A reader of the shapes `step` reaches, their texts' sources `where`, each shape as `page` lays it out. */
    constructor(step: SlideStep | NotesStep, where: TextSource, page?: SlidePage) {
        this.#step = step;
        this.#where = where;
        this.#layout = page && {
            placement: (id) => page.nodePlacement(id),
            ink: (id) => page.node(id).inkBounds(),
            resolved: (id) => page.node(id).resolvedProperties(),
            textBody: (id) => page.textBody(id),
            table: (id) => page.table(id).wax,
        };
        this.#reading = {
            own: (node) => {
                const { placeholder } = anyShape(node).nonVisual;
                return placeholder ? { placeholder: placeholder.kind } : {};
            },
            text: (id, story, body) => this.shapeText(id, story, body),
            cells: (id, table, layout) =>
                cellsRead(table, id, [this.#step], (story, at, ref) => {
                    const laid = layout && new LaidOutText([{ frame: layout.cell(ref).content, tag: undefined }]);
                    return this.text(story, at, laid);
                }),
        };
    }

    /** `node` read: what it is, where it stands, what it says or its table's cells, and a group's shapes. */
    shape(node: ShapeNode): ShapeRead {
        return shapeRead(node, this.#layout, this.#reading);
    }

    /** `node` read for its properties, as the slide lays it out, its colors resolved by `colors`. */
    properties(node: ShapeNode, colors: ColorResolver): ShapePropertiesRead {
        return shapePropertiesOf(node, this.#layout, colors);
    }

    /**
     * The text `at` reaches, `story`, the text of cell `ref` where `at` ends
     * at a table cell, read as the slide lays it out: those of its blocks
     * `stretches` take in, where given.
     */
    textAt(
        at: SlideTextPath,
        story: TextStory | undefined,
        ref: TableCellRef | undefined,
        stretches?: readonly Stretch[],
    ): SlideTextRead {
        const [, step] = at;
        if (!story) return { at, blocks: [] };
        if ("shape" in step) return this.shapeText(step.shape, story, this.#layout?.textBody(step.shape), stretches);
        return this.text(story, at, this.laidAt(at, ref), undefined, stretches);
    }

    /**
     * How the slide lays out the text `at` reaches, cell `ref`'s where `at`
     * ends at a table cell. Undefined for a notes page's, which isn't laid out.
     */
    laidAt(at: SlideTextPath, ref: TableCellRef | undefined): LaidOutText | undefined {
        const [, step] = at;
        const layout = this.#layout;
        if (!layout) return undefined;
        if ("shape" in step) {
            const frame = layout.textBody(step.shape)?.frame;
            const onto = () => layout.placement(step.shape)?.[1];
            return frame && new LaidOutText([{ frame, tag: undefined, onto }]);
        }
        const table = ref && layout.table(step.table);
        if (!ref || !table) return undefined;
        // The cell's space into the table's, which is its shape's, from the cell's corner; then onto the slide.
        const onto = () => {
            const [placed, corner] = [layout.placement(step.table), table.cellRect(ref)];
            return placed && corner && concat(placed[1], translation(corner.x0, corner.y0));
        };
        return new LaidOutText([{ frame: table.cell(ref).content, tag: undefined, onto }]);
    }

    /**
     * The text of shape `id`, `story`, read as `body` lays it out: how it
     * fits its box, and how each paragraph shows; those `stretches` take in,
     * where given.
     */
    shapeText(
        id: string,
        story: TextStory,
        body: TextBodyLayout | undefined,
        stretches?: readonly Stretch[],
    ): SlideTextRead {
        const laid = body && new LaidOutText([{ frame: body.frame, tag: undefined }]);
        return this.text(story, [this.#step, { shape: id }], laid, fitOf(body), stretches);
    }

    /**
     * `story`, which `at` reaches, read: its paragraphs, each as `laid` shows
     * it, those `stretches` take in where given; how it fits its box, `fit`.
     */
    text(
        story: TextStory,
        at: SlideTextPath,
        laid?: LaidOutText,
        fit?: Fit,
        stretches?: readonly Stretch[],
    ): SlideTextRead {
        return textRead(
            story,
            at,
            (placed) => {
                const paragraph = paragraphOf(placed);
                return paragraph && shownParagraphRead(story, placed, paragraph, this.#where, laid).read;
            },
            fit,
            stretches,
        );
    }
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
        const story = bodyStory(textBody);
        if (nonVisual.placeholder?.kind === "body" && says(story)) notes.push(reader.shapeText(id, story, undefined));
    }
    return notes;
}
