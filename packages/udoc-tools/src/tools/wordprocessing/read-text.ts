import type {
    ParagraphStyleSummary,
    ShapeGroup,
    ShapeNode,
    TableCellRef,
    TextDrawing,
    TextFloatingWrap,
    TextParagraph,
    TextStory,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type PointerGiven, pointer } from "../../address.ts";
import { type RowBindingRead, rowBindings, rowBindingsOf } from "../../binding.ts";
import { concat, lifted, round, translation } from "../../box.ts";
import { drawingSettingsOf, type DrawingPropertiesRead } from "./drawing-settings.ts";
import { ToolError } from "../../error.ts";
import { fitOf, LaidOutText, type Showing, type TextBodyLayout } from "../../laid-out.ts";
import {
    bindingsFields,
    bindingsRead,
    boxFields,
    CELLS,
    cellsRead,
    type Fit,
    fit,
    merges,
    mergesRead,
    type NoteKey,
    paragraphHead,
    paragraphOf,
    reaches,
    type ShapeRead,
    type ShapeReading,
    type ShownParagraphRead,
    saysFields,
    shapeFields,
    shapeRead,
    shownFields,
    shownParagraphRead,
    type Stretch,
    type TableRead,
    type TextRead,
    textRead,
} from "../../read.ts";
import {
    type ParagraphPropertiesRead,
    type PropertiesReading,
    pageParagraphValues,
    paragraphPropertiesFields,
    paragraphPropertiesRead,
    paragraphValues,
    shapePropertiesOf,
    type StoryRuns,
    textPropertiesRead,
} from "../../read-properties.ts";
import { type PageArea, type ShapeArea, textAreas } from "../../render.ts";
import { settled, substitutionsOf, substitutionsOutput } from "../../settle.ts";
import { findShape, shapeIdOf } from "../../shapes.ts";
import { blocksOf, drawingsIn, drawingsOf, type PlacedBlock, storyUnits } from "../../text.ts";
import { type ParagraphName, pageParagraphProperties, paragraphProperties } from "../../text-properties.ts";
import { gridOf, type MergeRead } from "../../table.ts";
import { defineTool } from "../../tool.ts";
import {
    READ_TEXT_ERRORS,
    type RangeEnd,
    type ReadTextPath,
    rangeEnd,
    readTextAt,
    readTextPath,
    type EditTextPath,
    editTextAt,
    editTextPath,
} from "./address.ts";
import { BodyLayout, type DrawingLayout, type TablePiece } from "./body-layout.ts";
import { bodyParagraphs, placeKey } from "./order.ts";

/** The most characters of blocks one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** How a picture or a shape stands in the text, as read. */
const WRAPS = ["none", "square", "tight", "through", "topAndBottom"] as const;

/** A text of a Word document, as read: the path to it, how it fits its box, and its paragraphs and tables. */
export type WordTextRead = TextRead<ReadTextPath, BlockRead>;

/** Where a block shows, as read: the page it's on, and the last where it runs on. */
interface OnPages {
    page?: number | undefined;
    endPage?: number | undefined;
}

/**
 * A paragraph of a Word document, as read: as every doc type reads one, with
 * its pages, its style, the drawings in it and its notes.
 */
interface WordParagraphRead extends ShownParagraphRead, OnPages {
    style?: string | undefined;
    drawings?: DrawingRead[] | undefined;
    notes?: WordTextRead[] | undefined;
}

/** A table of a Word document, as read: where it is in its text, its pages, its id, and its cells. */
export interface WordTableRead extends TableRead<WordTextRead>, OnPages {
    kind: "table";
    start: PointerGiven;
    end: PointerGiven;
    bindings?: string[] | undefined;
    table: string;
    rowBindings?: RowBindingRead[] | undefined;
    merges?: MergeRead[] | undefined;
}

/** A paragraph or a table, as read. */
type BlockRead = WordParagraphRead | WordTableRead;

/** A shape of a drawing in the text, as read: as every doc type reads a shape. */
export type DrawnShapeRead = ShapeRead<WordTextRead>;

/**
 * A picture or a shape in the text, as read: its shape, as every doc type
 * reads one, with its id, the page it stands on, and how it stands in the
 * text.
 */
export interface DrawingRead extends DrawnShapeRead {
    page?: number | undefined;
    placement: "inline" | "floating";
    wrap?: (typeof WRAPS)[number] | undefined;
    behindText?: true | undefined;
}

/** A text of a Word document, as read: the path to it, how it fits its box, and its blocks, each read alike. */
export const wordText: z.ZodType<WordTextRead> = z
    .object({
        at: readTextPath.describe("The path to it, which a read or an edit takes."),
        fit: fit.optional(),
        get blocks(): z.ZodArray<z.ZodType<BlockRead>> {
            return z.array(block).describe("Its paragraphs and tables, in reading order.");
        },
    })
    .meta({ id: "Text" });

/** What a drawing's shape's text is, as read. */
const shapeText = wordText.optional().describe("A text box's text. Absent for one that says nothing.");

/**
 * What a table shape in a drawing holds, as read, as a slide's table pasted
 * into the document is: its rows' bindings, its merges and its cells, each a
 * text, its path ending `{ table, row, column }` by the shape's id. A getter,
 * which zod reads once the text is defined.
 */
function tableShapeFields() {
    return {
        rowBindings,
        merges,
        get cells(): z.ZodOptional<z.ZodArray<z.ZodArray<z.ZodType<WordTextRead>>>> {
            return z.array(z.array(wordText)).optional().describe(CELLS);
        },
    };
}

/** What a group's shapes are, as read: a getter's, which zod reads once they're all defined. */
const SHAPES = "A group's shapes, back to front.";

export const drawnShape: z.ZodType<DrawnShapeRead> = z
    .object({
        ...shapeFields,
        ...boxFields,
        text: shapeText,
        ...tableShapeFields(),
        get shapes(): z.ZodOptional<z.ZodArray<z.ZodType<DrawnShapeRead>>> {
            return z.array(drawnShape).optional().describe(SHAPES);
        },
    })
    .meta({ id: "DrawnShape" });

/** Where a block or a drawing shows: its page, and a block's last where it runs on. */
const pageFields = {
    page: z
        .int()
        .min(1)
        .optional()
        .describe(
            "The page it starts on, counting from 1, in the view the document shows in: 1 in Pageless view. Absent " +
                "for text the read doesn't lay out, a header's, a footer's or a note's, and for text the display hides.",
        ),
    endPage: z.int().min(1).optional().describe("The page it ends on, where it runs on past `page`."),
};

/** A picture or a shape in a Word document's text, as read. */
export const wordDrawing = z.object({
    ...shapeFields,
    id: z
        .string()
        .describe(
            "Its id: a step's `drawing`, one of the drawing tools' `drawings`, and, for the drawing whole, one of " +
                "the shape tools' `shapes`, which take a shape in its group by the shape's own id.",
        ),
    page: pageFields.page.describe(
        "The page it stands on, counting from 1, in the view the document shows in. Absent, with `x` and `y`, " +
            "for one the read doesn't place: in a header, a footer, a note or a cell.",
    ),
    ...boxFields,
    placement: z
        .enum(["inline", "floating"])
        .describe(
            "How it stands in the text: `inline`, in its line as a character, or `floating`, placed on its page.",
        ),
    wrap: z
        .enum(WRAPS)
        .optional()
        .describe(
            "How a floating one's text wraps around it: `none`, in front of or behind the text, `square` around " +
                "its box, `tight` or `through` around its outline, `topAndBottom` above and below it. Absent for " +
                "an inline one, or one that says none.",
        ),
    behindText: z.literal(true).optional().describe("Whether a floating one is behind the text. Absent for in front."),
    text: shapeText,
    ...tableShapeFields(),
    get shapes(): z.ZodOptional<z.ZodArray<z.ZodType<DrawnShapeRead>>> {
        return z.array(drawnShape).optional().describe(SHAPES);
    },
});

const paragraph = z.object({
    ...paragraphHead,
    ...pageFields,
    style: z
        .string()
        .optional()
        .describe(
            "The name of the paragraph style it's in, such as `heading 1` or `List Bullet`. Absent for one in the " +
                "document's default style.",
        ),
    ...shownFields,
    ...bindingsFields,
    ...saysFields,
    drawings: z
        .array(wordDrawing)
        .optional()
        .describe("The pictures and shapes in its text, in order. Absent for one without."),
    notes: z
        .array(wordText)
        .optional()
        .describe(
            "The footnotes and endnotes it references, in order, each a text read alike, `at` `[{ footnote }]` " +
                "or `[{ endnote }]`. Absent for none.",
        ),
});

/** A table of a Word document, as read: a block of its text. */
export const wordTable = z.object({
    kind: z.literal("table").describe("What it is."),
    start: pointer.describe("Where it is in its text: the one offset a table takes."),
    end: pointer.describe("Where the block after it starts."),
    ...pageFields,
    ...bindingsFields,
    table: z.string().describe("Its id, a cell's step's `table`."),
    rowBindings,
    merges,
    cells: z.array(z.array(wordText)).describe(CELLS),
});

const block: z.ZodType<BlockRead> = z.discriminatedUnion("kind", [paragraph, wordTable]);

/** The paragraph properties a Word document's paragraphs take, by name: how a paragraph breaks across pages too. */
const PARAGRAPH_NAMES = Object.keys({ ...paragraphProperties, ...pageParagraphProperties }) as ParagraphName[];

/** A paragraph of a Word document, read for its properties: its style too. */
type WordParagraphPropertiesRead = ParagraphPropertiesRead & { style?: string | undefined };

/** A table of a Word document, read for its properties: where it is, its id, and each cell's text alike. */
interface WordTablePropertiesRead extends TableRead<WordTextPropertiesRead> {
    kind: "table";
    start: PointerGiven;
    end: PointerGiven;
    table: string;
}

/** A text of a Word document, read for its properties: its paragraphs' and their runs', and its tables'. */
export type WordTextPropertiesRead = TextRead<EditTextPath, WordParagraphPropertiesRead | WordTablePropertiesRead>;

const paragraphProperties_ = z.object(
    paragraphPropertiesFields(
        {
            style: z
                .string()
                .optional()
                .describe(
                    "The name of the paragraph style it's in, such as `heading 1`, as apply_paragraph_style takes " +
                        "it: what it inherits the most from. Absent for the document's default style.",
                ),
        },
        { ...paragraphValues, ...pageParagraphValues },
        PARAGRAPH_NAMES,
    ),
);

const tableProperties = z.object({
    kind: z.literal("table").describe("What it is."),
    start: pointer.describe("Where it is in its text: the one offset a table takes."),
    end: pointer.describe("Where the block after it starts."),
    table: z.string().describe("Its id, a cell's step's `table`."),
    get cells(): z.ZodArray<z.ZodArray<z.ZodType<WordTextPropertiesRead>>> {
        return z.array(z.array(wordTextProperties)).describe(CELLS);
    },
});

/** A text of a Word document, read for its properties. */
export const wordTextProperties: z.ZodType<WordTextPropertiesRead> = z
    .object({
        at: editTextPath.describe("The path to it, which the editing tools take."),
        get blocks(): z.ZodArray<z.ZodType<WordTextPropertiesRead["blocks"][number]>> {
            return z
                .array(z.discriminatedUnion("kind", [paragraphProperties_, tableProperties]))
                .describe("Its paragraphs and tables, in order.");
        },
    })
    .meta({ id: "TextProperties" });

/** Reads any text of a Word document, by its address. */
export const wordprocessingReadText = defineTool({
    name: "read_text",
    description:
        "Reads text of the document: the body, from its start or from `start`; a range of it, such as a " +
        "heading's part as get_structure gives it or a match find_text gives; or, by its `at`, a header's, a " +
        "footer's, a footnote's or an endnote's text, or a cell's or a text box's. Each paragraph and table " +
        "comes with its `start` and `end` in its text, the text's `at` beside them: what the editing tools " +
        "take. A paragraph comes with its style, such as `heading 1`, and a field with its result as last " +
        "updated; a table with each cell's text and `at`; a picture or a shape in the text with its size and how " +
        'it stands, and a text box\'s text with its `at`. Tracked changes show as markup, `<ins by="…" ' +
        "date=\"…\">…</ins>` and `<del …>…</del>`, `moved` on a move's, and `¶` for a paragraph's end; a " +
        "footnote or an endnote as `[^id]` where it's referenced, its text after its block. A `quote` is the text " +
        "as it reads with the changes made: without what `<del>` holds, the markup or the notes' marks. In the " +
        "body a read runs on across sections, as the text reads; or it reads the text on `pages`. The body's " +
        "text, and the cells and text boxes in it, come as the view it shows in lays the document out: each block's page, " +
        "each paragraph's list level in effect, its bullet or number, as `3.2` or `a)`, and its lines, a text " +
        "box's fit, and where a drawing and its shapes stand on the page, as read_slides gives a slide's text, " +
        "tables and shapes; a header's, a footer's and a note's text aren't laid out. For these it lays the " +
        "whole document out first, waiting for the fonts and pictures it asks for. On a long range it stops " +
        "short to keep its answer short, and `next` says where to go on. How text and drawings look beyond their " +
        "style, read_text_properties and read_shape_properties give. Others may be editing as you read, which moves what follows their edit, so an edit quotes " +
        "what it means to change.",
    input: z.strictObject({
        at: readTextPath
            .optional()
            .describe("The path to the text to read. Absent for the body, from its first section."),
        start: pointer
            .optional()
            .describe(
                "Where to start in it: the read starts with the block it's in. A read's `next`, a match's or a " +
                    "heading's part's `start`. Absent for its start.",
            ),
        end: rangeEnd
            .optional()
            .describe(
                "Where to stop: the read ends with the block it's in. Absent for the text's end: in the body, the " +
                    "last section's.",
            ),
        pages: z
            .strictObject({
                from: z.int().min(1).describe("The first page, counting from 1."),
                to: z.int().min(1).optional().describe("The last page. Absent for `from` alone."),
            })
            .optional()
            .describe(
                "The pages whose body text to read, as the document is laid out, in place of `at`, `start` and " +
                    "`end`: the read starts with the block the first page starts in, a paragraph from the page " +
                    "before too where it runs on, and ends with the block the last page ends in. Blank pages read " +
                    "as no texts.",
            ),
    }),
    output: z.object({
        texts: z
            .array(wordText)
            .describe("Each text read, in order: one, or in the body each section's the read runs through."),
        next: z
            .object({
                at: readTextPath,
                start: pointer,
                end: rangeEnd.optional().describe("The read's `end`, where it had one: `pages` gives one."),
            })
            .optional()
            .describe(
                "Where to go on, where this stopped short to keep its answer short: read again with it, as it is.",
            ),
        substitutions: substitutionsOutput,
    }),
    errors: [...READ_TEXT_ERRORS, "bad_range", "no_page", "layout_not_ready"],
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session, input, context) => {
        const laidOut = () => settled(context, () => new BodyLayout(session));
        const range: Range | undefined = input.pages ? pagesRange(await laidOut(), input) : input;
        if (!range) return { texts: [], ...substitutionsOf(session) };
        const { at, runs, from, to, end } = rangeRead(session, range);
        const [step] = at;
        // The body's text is laid out, and the cells and text boxes in it.
        const layout = "section" in step ? (range.layout ?? (await laidOut())) : undefined;
        const reader = new Reader(session, "section" in step, layout);
        // The fonts the layout stood others in for, where it was read.
        const standIns = layout ? substitutionsOf(session) : {};
        const texts: WordTextRead[] = [];
        let size = 0;
        let read = 0;
        for (const [index, run] of runs.entries()) {
            const first = index === 0;
            const until = index === runs.length - 1 && to !== undefined ? to : Infinity;
            const placed = blocksOf(run.story);
            const { laid, fit } = reader.laidAt(run.at);
            const text = (blocks: BlockRead[]): WordTextRead =>
                fit ? { at: run.at, fit, blocks } : { at: run.at, blocks };
            // The read starts with the block `start` is in, a later section's with its first.
            const opening = first ? placed.findIndex((candidate) => reaches(candidate, from)) : 0;
            const blocks: BlockRead[] = [];
            for (const [i, candidate] of placed.entries()) {
                if (opening < 0 || i < opening) continue;
                // The block `end` is at the start of reads none of it, but for the block the read starts with.
                if (!(first && i === opening) && candidate.start.offset >= until) break;
                const block = reader.block(run.story, run.at, candidate, laid);
                size += JSON.stringify(block).length;
                // Always at least one block, however much it holds.
                if (size > LIMIT && read > 0) {
                    if (blocks.length > 0) texts.push(text(blocks));
                    const next = { at: run.at, start: candidate.start, ...(end ? { end } : {}) };
                    return { texts, next, ...standIns };
                }
                blocks.push(block);
                read++;
            }
            if (blocks.length > 0) texts.push(text(blocks));
        }
        // A text with nothing in it says so.
        return { texts: texts.length > 0 ? texts : [{ at, blocks: [] }], ...standIns };
    },
});

/**
 * What a read of `range` runs through: the path to the text it starts in, the
 * body's first section's where `range` gives none; each text, the body's
 * sections from that one to the one `end` names; where it starts in the
 * first and ends in the last; and the `end` a later read of the rest takes,
 * its section named. Rejects with a `bad_range` `ToolError` for an `end`
 * naming a section where `at` isn't a section's body, or a range out of its
 * texts or backwards, and as the path does.
 */
export function rangeRead(
    session: WasmSession,
    range: { at?: ReadTextPath | undefined; start?: PointerGiven | undefined; end?: RangeEnd | undefined },
): { at: ReadTextPath; runs: Run[]; from: number; to: number | undefined; end: RangeEnd | undefined } {
    const sections = session.wordprocessing.model.root.sectionIds();
    const at: ReadTextPath = range.at ?? [{ section: sections[0]! }];
    // An `end` naming no section is in `at`'s text: in the body, its section's.
    const [step] = at;
    const body = at.length === 1 && "section" in step ? step.section : undefined;
    const last = range.end?.section ?? (range.end ? body : undefined);
    if (range.end?.section !== undefined && body === undefined) {
        throw new ToolError(
            "bad_range",
            "`end` names a section only where `at` is a section's body, `[{ section }]`: a range of any other " +
                "text ends in it.",
        );
    }
    const runs = runsOf(session, sections, at, readTextAt(session, at), last);
    const from = range.start?.offset ?? 0;
    const to = range.end?.offset;
    checkRange(runs, from, to);
    // A later read goes on to the same end, its section named, as `at` moves on.
    const end: RangeEnd | undefined =
        to === undefined ? undefined : last ? { offset: to, section: last } : { offset: to };
    return { at, runs, from, to, end };
}

/** A read's range: the text it's in, where it starts and where it ends; and the layout it was found by. */
interface Range {
    at?: ReadTextPath | undefined;
    start?: PointerGiven | undefined;
    end?: RangeEnd | undefined;
    layout?: BodyLayout | undefined;
}

/**
 * The range of the body `input`'s `pages` hold, found by `layout`: undefined
 * for blank pages. Rejects with a `bad_range` `ToolError` for `pages` beside
 * a range, or backwards, and `no_page` for a page there isn't.
 */
function pagesRange(
    layout: BodyLayout,
    input: {
        at?: unknown;
        start?: unknown;
        end?: unknown;
        pages?: { from: number; to?: number | undefined } | undefined;
    },
): Range | undefined {
    const { from, to = from } = input.pages!;
    if (input.at !== undefined || input.start !== undefined || input.end !== undefined) {
        throw new ToolError(
            "bad_range",
            "`pages` reads the body's text on those pages in place of `at`, `start` and `end`: give one or the other.",
        );
    }
    if (to < from)
        throw new ToolError("bad_range", `\`pages\` runs from ${from} back to ${to}: give \`to\` past \`from\`.`);
    const held = layout.pages(from, to);
    if (!held) return undefined;
    return {
        at: [{ section: held.start.section }],
        start: { offset: held.start.offset },
        end: { offset: held.end.offset, section: held.end.section },
        layout,
    };
}

/**
 * Check `from` and `to`, where a read of `runs` starts in the first and ends
 * in the last, are in them, in order. Rejects with a `bad_range` `ToolError`
 * where they aren't.
 */
function checkRange(runs: readonly Run[], from: number, to: number | undefined): void {
    const first = runs[0];
    const last = runs.at(-1);
    if (!first || !last) return;
    const length = (run: Run) => storyUnits(run.story).length;
    const wrong =
        from > length(first)
            ? `\`start\`, ${from}, isn't in ${first.name}, which runs from 0 to ${length(first)}.`
            : to !== undefined && to > length(last)
              ? `\`end\`, ${to}, isn't in ${last.name}, which runs from 0 to ${length(last)}.`
              : to !== undefined && runs.length === 1 && from > to
                ? `\`start\`, ${from}, is past \`end\`, ${to}.`
                : undefined;
    if (wrong !== undefined) {
        throw new ToolError(
            "bad_range",
            `${wrong} Give \`start\` and \`end\` as a read, find_text or get_structure gives them.`,
        );
    }
}

/** A text a read runs through: the path to it, its story, and what a message calls it. */
export interface Run {
    readonly at: ReadTextPath;
    readonly story: TextStory;
    readonly name: string;
}

/**
 * The texts a read of `story`, at `at` and called `name`, runs through: it
 * alone, or in the body every section's from its own to `last`'s, the body's
 * last where that's absent. Rejects with a `bad_range` `ToolError` for a
 * `last` before `at`'s section, and `no_section` for one there isn't.
 */
function runsOf(
    session: WasmSession,
    sections: readonly string[],
    at: ReadTextPath,
    { story, name }: { story: TextStory | undefined; name: string },
    last: string | undefined,
): Run[] {
    const [first] = at;
    const body = at.length === 1 && "section" in first;
    if (!story) return [];
    if (!body) return [{ at, story, name }];
    const from = sections.indexOf(first.section);
    const to = last === undefined ? sections.length - 1 : sections.indexOf(last);
    if (to < 0) {
        throw new ToolError("no_section", `The document has no section with the id ${last}: get_structure gives them.`);
    }
    if (to < from) {
        throw new ToolError(
            "bad_range",
            `\`end\`'s section ${last} comes before \`at\`'s, ${first.section}: a range runs on to a later one.`,
        );
    }
    return sections.slice(from, to + 1).flatMap((section): Run[] => {
        const text = section === first.section ? story : session.wordprocessing.model.root.section(section).story();
        return text ? [{ at: [{ section }], story: text, name: `section ${section}'s text` }] : [];
    });
}

/**
 * The text `at` reaches, as read_text reads it now: those of its blocks
 * `stretches` take in, where an edit gives them, else all of them, the
 * body's and what's in it laid out.
 */
export function wordTextRead(session: WasmSession, at: ReadTextPath, stretches?: readonly Stretch[]): WordTextRead {
    const { story } = readTextAt(session, at);
    if (!story) return { at, blocks: [] };
    const reader = readerAt(session, at);
    const { laid, fit } = reader.laidAt(at);
    return reader.text(story, at, laid, fit, stretches);
}

/**
 * The text `at` reaches, read for its properties now, as the body's layout
 * lays it out: the blocks `stretch` takes in, all of them where it's absent.
 * A text the layout doesn't lay out, one deeper than a cell or a text box in
 * the body, with those set on it alone.
 */
export function wordTextPropertiesRead(
    session: WasmSession,
    at: EditTextPath,
    stretch?: Stretch,
): WordTextPropertiesRead {
    const { story } = editTextAt(session, at);
    if (!story) return { at, blocks: [] };
    const reader = readerAt(session, at);
    return reader.properties(story, at, reader.laidAt(at).laid, stretch);
}

/**
 * Table `id` in the text `at` reaches, as read_text reads it now: a block of
 * the text, or a table shape in a drawing in it, as read among its drawing's
 * shapes.
 */
export function wordTableRead(session: WasmSession, at: ReadTextPath, id: string): WordTableRead | DrawnShapeRead {
    const { story } = readTextAt(session, at);
    if (!story) throw new Error(`The text has no table ${id}.`);
    const reader = readerAt(session, at);
    const placed = blocksOf(story).find(({ block }) => "table" in block && block.table.table.id === id);
    if (placed) return reader.block(story, at, placed, reader.laidAt(at).laid) as WordTableRead;
    const held = drawnShapeIn(story, id);
    const drawing = held && reader.drawingIn(story, at, held.placed.drawing.id);
    const shape = drawing && (held.whole ? drawing : shapeReadIn(drawing.shapes ?? [], id));
    if (!shape) throw new Error(`The text has no table ${id}.`);
    return shape;
}

/** Shape `id` among `shapes`, as read, and those of the groups among them. */
function shapeReadIn(shapes: readonly DrawnShapeRead[], id: string): DrawnShapeRead | undefined {
    for (const shape of shapes) {
        const found = shape.id === id ? shape : shapeReadIn(shape.shapes ?? [], id);
        if (found) return found;
    }
    return undefined;
}

/**
 * Shapes `ids` in the text `at` reaches, read for their properties now, as
 * the body's layout lays them out, each by the id given: a drawing's, for the
 * drawing whole, or a shape's in its group. One the layout doesn't lay out,
 * one deeper than a cell or a text box in the body, with those set on it
 * alone.
 */
export function wordShapesPropertiesRead(
    session: WasmSession,
    at: EditTextPath,
    ids: readonly string[],
): DrawingPropertiesRead[] {
    const { story } = editTextAt(session, at);
    const reader = readerAt(session, at);
    return ids.map((id) => {
        const read = story && reader.shapeProperties(story, at, id);
        if (!read) throw new Error(`The text has no drawing or shape ${id}.`);
        return read;
    });
}

/**
 * Where the blocks of the text `at` reaches from the one `range` starts in to
 * the one it ends in show, on each page, as render_text renders them.
 * Undefined for a text the body's layout doesn't lay out: one deeper than a
 * cell or a text box in the body, or one it places nowhere.
 */
export function wordTextAreas(
    session: WasmSession,
    at: EditTextPath,
    range: { start: number; end: number },
): PageArea[] | undefined {
    const { story } = editTextAt(session, at);
    const { laid } = story ? readerAt(session, at).laidAt(at) : {};
    return story && laid && textAreas(story, laid, range).map(({ tag, rect, from }) => ({ n: tag, rect, from }));
}

/**
 * Where shapes `ids` in the text `at` reaches paint on their pages, as
 * render_shapes renders them, each by the id given: a drawing's, or a
 * shape's in its group. Undefined where the body's layout doesn't lay them
 * out: in a cell or a text box.
 */
export function wordShapesAreas(
    session: WasmSession,
    at: EditTextPath,
    ids: readonly string[],
): ShapeArea[] | undefined {
    if (at.length > 1 || !("section" in at[0])) return undefined;
    const { story } = editTextAt(session, at);
    const reader = readerAt(session, at);
    return ids.map((id) => {
        const area = story && reader.shapeArea(story, at, id);
        if (!area) throw new Error(`The text has no drawing or shape ${id}.`);
        return area;
    });
}

/** Drawings `ids` in the text `at` reaches, as read_text reads them now. */
export function wordDrawingsRead(session: WasmSession, at: ReadTextPath, ids: readonly string[]): DrawingRead[] {
    const { story } = readTextAt(session, at);
    const reader = readerAt(session, at);
    return ids.map((id) => {
        const drawing = story && reader.drawingIn(story, at, id);
        if (!drawing) throw new Error(`The text has no drawing ${id}.`);
        return drawing;
    });
}

/** A reader of the text `at` reaches, with the body's layout where it's the body's or in it. */
function readerAt(session: WasmSession, at: ReadTextPath): Reader {
    const body = "section" in at[0];
    return new Reader(session, body, body ? new BodyLayout(session) : undefined);
}

/**
 * Reads blocks of a Word document's text, with what it needs to: its styles'
 * names, its list numbers, and the body's layout. A text, a table and a
 * shape read as every doc type reads them, `read.ts`'s; what's Word's own is
 * beside them: a block's pages, a paragraph's style and number, its drawings
 * and its notes.
 */
class Reader {
    readonly #session: WasmSession;
    readonly #styles: Map<string, string | undefined>;
    readonly #numbers: Map<string, string> | undefined;
    readonly #layout: BodyLayout | undefined;
    readonly #reading: PropertiesReading;
    /** Each body story's drawings' slots, by the drawing's id. */
    readonly #slots = new Map<TextStory, Map<string, number>>();

    /**
     * A reader of `session`'s text, the body's with its list numbers where
     * `body`, and with what `layout`, the body's, shows of it.
     */
    constructor(session: WasmSession, body: boolean, layout?: BodyLayout) {
        this.#session = session;
        this.#styles = styleNames(session.paragraphStyleSummaries());
        this.#numbers = body ? numbersOf(session) : undefined;
        this.#layout = layout;
        const { model } = session.wordprocessing;
        this.#reading = { colors: (color) => model.resolveColor(color), paragraphNames: PARAGRAPH_NAMES, pages: true };
    }

    /**
     * `story`, which `at` reaches, read for its properties as `laid` lays it
     * out: each of its blocks, the blocks `stretch` takes in where given, a
     * table's cells as the layout lays out each.
     */
    properties(
        story: TextStory,
        at: EditTextPath,
        laid: LaidOutText<number> | undefined,
        stretch?: Stretch,
    ): WordTextPropertiesRead {
        return textPropertiesRead(story, at, (placed, runs) => this.#blockProperties(at, placed, runs, laid), stretch);
    }

    /** `placed`, a block of the text `at` reaches, whose runs are `runs`, read for its properties as `laid` lays it out. */
    #blockProperties(
        at: EditTextPath,
        placed: PlacedBlock,
        runs: StoryRuns,
        laid: LaidOutText<number> | undefined,
    ): WordTextPropertiesRead["blocks"][number] {
        const { block, start, end } = placed;
        if ("table" in block) {
            const { table } = block.table;
            // The body's own tables are where the layout finds one by its slot.
            const [step] = at;
            const pieces =
                at.length === 1 && laid && "section" in step
                    ? this.#layout?.table(step.section, start.offset)
                    : undefined;
            const cells = cellsRead(table, table.id, at, (cell, path, ref) =>
                this.properties(cell, path, pieces && cellLaid(pieces, ref)),
            );
            return { kind: "table", start, end, table: table.id, cells };
        }
        const paragraph = paragraphOf(placed)!;
        const style = styleOf(paragraph, this.#styles);
        return paragraphPropertiesRead(
            placed,
            paragraph,
            runs,
            laid,
            this.#reading,
            style !== undefined ? { style } : {},
        );
    }

    /**
     * `story`, which `at` reaches, read: each of its blocks, read alike, as
     * `laid` lays it out, each frame known by its page; how it fits its box,
     * `fit`, where it's a text box's; a note's without the notes it references.
     */
    text(
        story: TextStory,
        at: ReadTextPath,
        laid?: LaidOutText<number>,
        fit?: Fit,
        stretches?: readonly Stretch[],
    ): WordTextRead {
        return textRead(story, at, (placed) => this.block(story, at, placed, laid), fit, stretches);
    }

    /**
     * How the text `at` reaches is laid out, and how it fits its box where
     * it's a text box's: a section's body, a cell of a table in it or a text
     * box in it, as the body's layout lays them out. Nothing for other text:
     * a header's, a footer's, a note's, or one deeper in.
     */
    laidAt(at: ReadTextPath): { laid?: LaidOutText<number>; fit?: Fit } {
        const [first, step, ...deeper] = at;
        if (!this.#layout || !("section" in first) || deeper.length > 0) return {};
        const { section } = first;
        if (step === undefined) return { laid: this.#layout.text(section) };
        const story = this.#session.wordprocessing.model.root.section(section).story();
        if (!story) return {};
        if ("table" in step) {
            const placed = blocksOf(story).find(({ block }) => "table" in block && block.table.table.id === step.table);
            if (!placed || !("table" in placed.block)) return {};
            const grid = gridOf(placed.block.table.table, "", "");
            const [row, column] = [grid.rows[step.row - 1], grid.columns[step.column - 1]];
            if (!row || column === undefined) return {};
            const pieces = this.#layout.table(section, placed.start.offset);
            return { laid: cellLaid(pieces, { row: row.id, column }) };
        }
        const slot = this.#slotsOf(story).get(step.drawing);
        const drawing = slot !== undefined ? this.#layout.drawing(section, slot) : undefined;
        const body = drawing?.shapes.textBody(step.shape);
        const fit = fitOf(body);
        return body && drawing ? { laid: boxLaid(drawing, step.shape, body), ...(fit ? { fit } : {}) } : {};
    }

    /** `placed`, a block of `story`, the text `at` reaches, read as `laid` lays it out. */
    block(story: TextStory, at: ReadTextPath, placed: PlacedBlock, laid?: LaidOutText<number>): BlockRead {
        const { block, start, end } = placed;
        const [step] = at;
        // The body's own blocks are where the layout finds a drawing or a table by its slot.
        const section = at.length === 1 && "section" in step && laid ? step.section : undefined;
        if ("table" in block) {
            const { table } = block.table;
            const pieces = section !== undefined ? this.#layout?.table(section, start.offset) : undefined;
            const cells = cellsRead(table, table.id, at, (cell, path, ref) =>
                this.text(cell, path, pieces && cellLaid(pieces, ref)),
            );
            const showing = laid?.showing(start.offset, end.offset);
            const rows = rowBindingsOf(table.rows);
            return {
                kind: "table",
                start,
                end,
                ...pagesOf(showing),
                ...bindingsRead(placed),
                table: table.id,
                ...(rows.length > 0 ? { rowBindings: rows } : {}),
                ...mergesRead(table),
                cells,
            };
        }
        const paragraph = paragraphOf(placed)!;
        const notes: NoteKey[] = [];
        const { read, shown } = shownParagraphRead(story, placed, paragraph, {}, laid, notes);
        const style = styleOf(paragraph, this.#styles);
        // The number the document gives, which a tracked change doesn't double, as the layout does.
        const number = this.#numbers?.get(placeKey({ story: story.id, offset: start.offset }));
        const drawings = drawingsIn(paragraph.spans).map((drawing) => {
            const slot = section !== undefined ? this.#slotsOf(story).get(drawing.id) : undefined;
            return this.#drawing(drawing, at, slot !== undefined ? this.#layout?.drawing(section!, slot) : undefined);
        });
        // A note's own references, which it can't have, are left out.
        const noted = "footnote" in step || "endnote" in step ? [] : this.#notes(notes);
        return {
            ...read,
            ...pagesOf(shown),
            ...(style !== undefined ? { style } : {}),
            ...(number !== undefined ? { label: number } : {}),
            ...(drawings.length > 0 ? { drawings } : {}),
            ...(noted.length > 0 ? { notes: noted } : {}),
        };
    }

    /**
     * Drawing `id` in `story`, the text `at` reaches, read as a paragraph's
     * drawings are, placed where it's in the body's own text. Undefined for
     * one `story` hasn't.
     */
    drawingIn(story: TextStory, at: ReadTextPath, id: string): DrawingRead | undefined {
        const drawing = drawingsOf(story).find((placed) => placed.drawing.id === id);
        if (!drawing) return undefined;
        const [step] = at;
        const section = at.length === 1 && "section" in step ? step.section : undefined;
        const laid = section !== undefined ? this.#layout?.drawing(section, drawing.offset) : undefined;
        return this.#drawing(drawing.drawing, at, laid);
    }

    /**
     * Shape `id` in `story`, the text `at` reaches, read for its properties
     * by its id, as the body's layout lays it out where it's in the body's
     * own text: a drawing whole, with how it stands in the text, or a shape in
     * one. Undefined for one `story` hasn't.
     */
    shapeProperties(story: TextStory, at: EditTextPath, id: string): DrawingPropertiesRead | undefined {
        const found = drawnShapeIn(story, id);
        if (!found) return undefined;
        const { placed, node, whole } = found;
        const [first] = at;
        const laid =
            at.length === 1 && "section" in first ? this.#layout?.drawing(first.section, placed.offset) : undefined;
        return {
            ...shapePropertiesOf(node, laid?.shapes, this.#reading.colors),
            id,
            ...(whole ? drawingSettingsOf(placed.drawing) : {}),
        };
    }

    /**
     * Where shape `id` in `story`, the text `at` reaches, paints on its page,
     * as render_shapes renders it: a drawing whole, or a shape in one.
     * Undefined for one `story` hasn't.
     */
    shapeArea(story: TextStory, at: EditTextPath, id: string): ShapeArea | undefined {
        const found = drawnShapeIn(story, id);
        if (!found) return undefined;
        const [first] = at;
        const laid =
            at.length === 1 && "section" in first
                ? this.#layout?.drawing(first.section, found.placed.offset)
                : undefined;
        const shape = shapeIdOf(found.node);
        const [placement, ink] = [laid?.shapes.placement(shape), laid?.shapes.ink(shape)];
        return laid && placement && ink ? { id, n: laid.page, rect: lifted(ink, placement[1]) } : { id };
    }

    /** The slot each drawing of `story` stands at, by its id. */
    #slotsOf(story: TextStory): Map<string, number> {
        let slots = this.#slots.get(story);
        if (!slots) {
            slots = new Map(drawingsOf(story).map(({ drawing, offset }) => [drawing.id, offset]));
            this.#slots.set(story, slots);
        }
        return slots;
    }

    /** The text of each note `notes` names, once each, in order. */
    #notes(notes: readonly NoteKey[]): WordTextRead[] {
        const { model } = this.#session.wordprocessing;
        const seen = new Set<string>();
        const reads: WordTextRead[] = [];
        for (const { kind, note } of notes) {
            if (seen.has(`${kind}:${note}`)) continue;
            seen.add(`${kind}:${note}`);
            const story = kind === "footnote" ? model.footnote(note).story() : model.endnote(note).story();
            if (story) reads.push(this.text(story, kind === "footnote" ? [{ footnote: note }] : [{ endnote: note }]));
        }
        return reads;
    }

    /**
     * `drawing`, in the text `at` reaches, read: its shape, as every doc type
     * reads one, as `laid` lays it out on its page; and how it stands in the
     * text. Where it isn't laid out, its size is the file's.
     */
    #drawing(drawing: TextDrawing, at: ReadTextPath, laid: DrawingLayout | undefined): DrawingRead {
        const { id, extents, tree, placement } = drawing;
        const floating = placement !== undefined && typeof placement === "object" && "floating" in placement;
        const wrap = floating ? wrapOf(placement.floating.wrap) : undefined;
        const reading: ShapeReading<WordTextRead> = {
            text: (shape, story, body) =>
                this.text(
                    story,
                    [...at, { drawing: id, shape }],
                    body && laid && boxLaid(laid, shape, body),
                    fitOf(body),
                ),
            // A table shape, as a slide's table pasted in is: its cells' text by their path, which the body's
            // layout doesn't lay out where the tools find it.
            cells: (shape, table) => cellsRead(table, shape, at, (cell, path) => this.text(cell, path)),
        };
        const shape = shapeRead(tree.root, laid?.shapes, reading);
        return {
            width: round(extents.width),
            height: round(extents.height),
            ...shape,
            id,
            ...(laid ? { page: laid.page } : {}),
            placement: floating ? "floating" : "inline",
            ...(wrap !== undefined ? { wrap } : {}),
            ...(floating && placement.floating.behindDocument ? { behindText: true as const } : {}),
        };
    }
}

/** A cell's text, `ref`'s, as laid out in `pieces`, a table's: a frame a piece, each known by its page. */
function cellLaid(pieces: readonly TablePiece[], ref: TableCellRef): LaidOutText<number> {
    return new LaidOutText(
        pieces.map(({ table, page, onto }) => ({
            frame: table.cell(ref).content,
            tag: page,
            // The cell's space into the piece's, from the cell's corner; then onto the page.
            onto: () => {
                const [placed, corner] = [onto(), table.cellRect(ref)];
                return placed && corner && concat(placed, translation(corner.x0, corner.y0));
            },
        })),
    );
}

/** Text box `id`'s text, as `body` lays it out in `drawing`: one frame, known by the drawing's page. */
function boxLaid(drawing: DrawingLayout, id: string, body: TextBodyLayout): LaidOutText<number> {
    return new LaidOutText([{ frame: body.frame, tag: drawing.page, onto: () => drawing.shapes.placement(id)?.[1] }]);
}

/** The pages a block `showing` shows on, as read: its first, and its last where it runs on. */
function pagesOf(showing: Showing<number> | undefined): OnPages {
    if (!showing) return {};
    return { page: showing.first, ...(showing.last > showing.first ? { endPage: showing.last } : {}) };
}

/** The name of `wrap`, a floating drawing's, as read. */
function wrapOf(wrap: TextFloatingWrap | undefined): (typeof WRAPS)[number] | undefined {
    if (wrap === undefined) return undefined;
    if (typeof wrap === "string") return wrap;
    return "square" in wrap ? "square" : "tight" in wrap ? "tight" : "through";
}

/**
 * The list number each paragraph of `session`'s body shows, as the document
 * numbers it, by its story's id and its start in it. Undefined where none
 * shows one.
 */
function numbersOf(session: WasmSession): Map<string, string> | undefined {
    const labels = session.wordprocessing.paragraphLabels();
    if (!labels.some((label) => label !== null)) return undefined;
    const placed = new Map<string, string>();
    for (const [ordinal, paragraph] of bodyParagraphs(session).entries()) {
        const label = labels[ordinal];
        if (label) placed.set(placeKey(paragraph), label);
    }
    return placed;
}

/** Each paragraph style's name by its id, but the default style's, which a paragraph in it isn't said to be in. */
function styleNames(styles: readonly ParagraphStyleSummary[]): Map<string, string | undefined> {
    return new Map(styles.map((style) => [style.id, style.default ? undefined : style.name]));
}

/** The name of the style `paragraph` is in, its id where the document doesn't list it; none for the default. */
function styleOf(paragraph: TextParagraph, named: Map<string, string | undefined>): string | undefined {
    for (const property of paragraph.properties.props) {
        if ("styleRef" in property)
            return named.has(property.styleRef) ? named.get(property.styleRef) : property.styleRef;
    }
    return undefined;
}

/**
 * The drawing in `story` that holds shape `id`, and the shape: the drawing
 * whole where `id` is its own or its root's, else a shape in it, a group's,
 * with the groups it's in, outermost first, the drawing's root among them.
 * Undefined for one `story` hasn't.
 */
export function drawnShapeIn(
    story: TextStory,
    id: string,
):
    | { placed: { drawing: TextDrawing; offset: number }; node: ShapeNode; whole: boolean; groups: ShapeGroup[] }
    | undefined {
    for (const placed of drawingsOf(story)) {
        const { root } = placed.drawing.tree;
        if (placed.drawing.id === id || shapeIdOf(root) === id) return { placed, node: root, whole: true, groups: [] };
        const found = "group" in root ? findShape(root.group, id) : undefined;
        if (found) return { placed, node: found.node, whole: false, groups: found.groups };
    }
    return undefined;
}
