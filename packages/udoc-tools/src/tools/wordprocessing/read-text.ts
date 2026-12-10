import type {
    ParagraphStyleSummary,
    ShapeNode,
    Table,
    TextDrawing,
    TextFloatingWrap,
    TextParagraph,
    TextStory,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type PointerGiven, pointer } from "../../address.ts";
import { ToolError } from "../../error.ts";
import {
    CELLS,
    cellsRead,
    type NoteKey,
    type ParagraphRead,
    paragraphFields,
    paragraphRead,
    says,
    type ShapeHead,
    shapeFields,
    shapeHead,
    type TableRead,
    type TextRead,
    textRead,
} from "../../read.ts";
import { anyShape, kindOf } from "../../shapes.ts";
import { blocksOf, drawingsIn, type PlacedBlock, storyUnits } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { READ_TEXT_ERRORS, type ReadTextPath, rangeEnd, readTextAt, readTextPath } from "./address.ts";
import { bodyParagraphs, placeKey } from "./order.ts";

/** The most characters of blocks one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** How a picture or a shape stands in the text, as read. */
const WRAPS = ["none", "square", "tight", "through", "topAndBottom"] as const;

/** A text of a Word document, as read: the path to it, and its paragraphs and tables. */
export type WordTextRead = TextRead<ReadTextPath, BlockRead>;

/** A paragraph of a Word document, as read: with its style, its list label, the drawings in it and its notes. */
interface WordParagraphRead extends ParagraphRead {
    style?: string | undefined;
    label?: string | undefined;
    drawings?: DrawingRead[] | undefined;
    notes?: WordTextRead[] | undefined;
}

/** A table of a Word document, as read: where it is in its text, its id, and its cells. */
interface WordTableRead extends TableRead<WordTextRead> {
    kind: "table";
    start: PointerGiven;
    end: PointerGiven;
    table: string;
}

/** A paragraph or a table, as read. */
type BlockRead = WordParagraphRead | WordTableRead;

/** A shape of a drawing in the text, as read: what it is, its text, and a group's shapes. */
interface DrawnShapeRead extends ShapeHead {
    text?: WordTextRead | undefined;
    shapes?: DrawnShapeRead[] | undefined;
}

/** A picture or a shape in the text, as read: its shape, and how large it is and how it stands in the text. */
export interface DrawingRead extends DrawnShapeRead {
    width: number;
    height: number;
    placement: "inline" | "floating";
    wrap?: (typeof WRAPS)[number] | undefined;
    behindText?: true | undefined;
}

/** A text of a Word document, as read: the path to it, and its blocks, each read alike. */
export const wordText: z.ZodType<WordTextRead> = z
    .object({
        at: readTextPath.describe("The path to it, which a read or an edit takes."),
        get blocks(): z.ZodArray<z.ZodType<BlockRead>> {
            return z.array(block).describe("Its paragraphs and tables, in reading order.");
        },
    })
    .meta({ id: "Text" });

/** The fields of a drawing's shape, as read. */
const drawnShapeFields = {
    ...shapeFields,
    text: wordText.optional().describe("A text box's text. Absent for one that says nothing."),
    get shapes(): z.ZodOptional<z.ZodArray<z.ZodType<DrawnShapeRead>>> {
        return z.array(drawnShape).optional().describe("A group's shapes, back to front.");
    },
};

const drawnShape: z.ZodType<DrawnShapeRead> = z.object(drawnShapeFields).meta({ id: "DrawnShape" });

const drawing = z.object({
    ...drawnShapeFields,
    id: z.string().describe("Its id: a step's `drawing`, and one of the shape tools' `drawings`."),
    width: z.number().describe("Its width, in points, 72 to the inch."),
    height: z.number().describe("Its height, in points."),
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
});

const paragraph = z.object({
    ...paragraphFields,
    style: z
        .string()
        .optional()
        .describe(
            "The name of the paragraph style it's in, such as `heading 1` or `List Bullet`. Absent for one in the " +
                "document's default style.",
        ),
    label: z
        .string()
        .optional()
        .describe(
            "A list item's number as it shows before the text, such as `3.2` or `a)`, in the body's text. Absent " +
                "for a bullet's, a paragraph in no list, or one outside the body.",
        ),
    text: z
        .string()
        .describe(
            "What it says, empty for an empty paragraph, with its tracked changes as markup and its notes where " +
                "they're referenced. A line break is a line's end, `\\n`, a page break a form feed, `\\f`, and a " +
                "field its result as last updated.",
        ),
    drawings: z
        .array(drawing)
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

const table = z.object({
    kind: z.literal("table").describe("What it is."),
    start: pointer.describe("Where it is in its text: the one offset a table takes."),
    end: pointer.describe("Where the block after it starts."),
    table: z.string().describe("Its id, a cell's step's `table`."),
    cells: z.array(z.array(wordText)).describe(CELLS),
});

const block: z.ZodType<BlockRead> = z.discriminatedUnion("kind", [paragraph, table]);

/** Reads any text of a Word document, by its address. */
export const wordprocessingReadText = defineTool({
    name: "read_text",
    description:
        "Reads text of the document: the body, from its start or from `start`; a range of it, such as a " +
        "heading's part as get_structure gives it or a match find_text gives; or, by its `at`, a header's, a " +
        "footer's, a footnote's or an endnote's text, or a cell's or a text box's. Each paragraph and table " +
        "comes with its `start` and `end` in its text, the text's `at` beside them: what the editing tools " +
        "take. A paragraph comes with its style, such as `heading 1`, a list item with its number as it shows, " +
        "such as `3.2` or `a)`, and a field with its result as last updated; a table with each cell's text " +
        "and `at`; a picture or a shape in the text with its size and how it stands, and a text box's text with " +
        'its `at`. Tracked changes show as markup, `<ins by="…" date="…">…</ins>` and `<del …>…</del>`, ' +
        "`moved` on a move's, and `¶` for a paragraph's end; a footnote or an endnote as `[^id]` where it's " +
        "referenced, its text after its block. A `quote` is the text as it reads with the changes made: " +
        "without what `<del>` holds, the markup or the notes' marks. In the body a read runs on across " +
        "sections, as the text reads. On a long range it stops short to keep its answer short, and `next` says " +
        "where to go on. It doesn't give pages, or how text looks beyond its style. Others may be editing as " +
        "you read, which moves what follows their edit, so an edit quotes what it means to change.",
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
    }),
    output: z.object({
        texts: z
            .array(wordText)
            .describe("Each text read, in order: one, or in the body each section's the read runs through."),
        next: z
            .object({ at: readTextPath, start: pointer })
            .optional()
            .describe("Where to go on, where this stopped short to keep its answer short: read again from it."),
    }),
    errors: [...READ_TEXT_ERRORS, "bad_range"],
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session, input) => {
        const sections = session.wordprocessing.model.root.sectionIds();
        const at: ReadTextPath = input.at ?? [{ section: sections[0]! }];
        // An `end` naming no section is in `at`'s text: in the body, its section's.
        const [step] = at;
        const body = at.length === 1 && "section" in step ? step.section : undefined;
        const last = input.end?.section ?? (input.end ? body : undefined);
        if (input.end?.section !== undefined && body === undefined) {
            throw new ToolError(
                "bad_range",
                "`end` names a section only where `at` is a section's body, `[{ section }]`: a range of any other " +
                    "text ends in it.",
            );
        }
        const text = readTextAt(session, at);
        const runs = runsOf(session, sections, at, text, last);
        const from = input.start?.offset ?? 0;
        const to = input.end?.offset;
        checkRange(runs, from, to);
        const reader = new Reader(session, "section" in at[0]);
        const texts: WordTextRead[] = [];
        let size = 0;
        let read = 0;
        for (const [index, run] of runs.entries()) {
            const first = index === 0;
            const until = index === runs.length - 1 && to !== undefined ? to : Infinity;
            const placed = blocksOf(run.story);
            // The read starts with the block `start` is in, a later section's with its first.
            const opening = first ? placed.findIndex((candidate) => reaches(candidate, from)) : 0;
            const blocks: BlockRead[] = [];
            for (const [i, candidate] of placed.entries()) {
                if (opening < 0 || i < opening) continue;
                // The block `end` is at the start of reads none of it, but for the block the read starts with.
                if (!(first && i === opening) && candidate.start.offset >= until) break;
                const block = reader.block(run.story, run.at, candidate);
                size += JSON.stringify(block).length;
                // Always at least one block, however much it holds.
                if (size > LIMIT && read > 0) {
                    if (blocks.length > 0) texts.push({ at: run.at, blocks });
                    return { texts, next: { at: run.at, start: candidate.start } };
                }
                blocks.push(block);
                read++;
            }
            if (blocks.length > 0) texts.push({ at: run.at, blocks });
        }
        // A text with nothing in it says so.
        return { texts: texts.length > 0 ? texts : [{ at, blocks: [] }] };
    },
});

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
interface Run {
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

/** Whether `placed` is at `offset` or past it: a paragraph through its end, a table short of the block after. */
function reaches({ block, end }: PlacedBlock, offset: number): boolean {
    return "table" in block ? end.offset > offset : end.offset >= offset;
}

/** Each cell of `table`, the one `id` names in the text `at` reaches, as read_text reads it. */
export function wordCells(session: WasmSession, at: ReadTextPath, id: string, table: Table): WordTextRead[][] {
    const reader = new Reader(session, "section" in at[0]);
    return cellsRead(table, id, at, (story, path) => reader.text(story, path));
}

/** Reads blocks of a Word document's text, with what it needs to: its styles' names, and its list labels. */
class Reader {
    readonly #session: WasmSession;
    readonly #styles: Map<string, string | undefined>;
    readonly #labels: Map<string, string> | undefined;

    /** A reader of `session`'s text, the body's with its list labels where `body`. */
    constructor(session: WasmSession, body: boolean) {
        this.#session = session;
        this.#styles = styleNames(session.paragraphStyleSummaries());
        this.#labels = body ? labelsOf(session) : undefined;
    }

    /** `story`, which `at` reaches, read: each of its blocks, read alike; a note's without the notes it references. */
    text(story: TextStory, at: ReadTextPath): WordTextRead {
        return textRead(story, at, (placed) => this.block(story, at, placed));
    }

    /** `placed`, a block of `story`, the text `at` reaches, read. */
    block(story: TextStory, at: ReadTextPath, placed: PlacedBlock): BlockRead {
        const { block, start, end } = placed;
        if ("table" in block) {
            const { table } = block.table;
            const cells = cellsRead(table, table.id, at, (cell, path) => this.text(cell, path));
            return { kind: "table", start, end, table: table.id, cells };
        }
        const { paragraph } = block;
        const notes: NoteKey[] = [];
        const { text, source } = paragraphRead(story, placed, paragraph, {}, notes);
        const style = styleOf(paragraph, this.#styles);
        const label = this.#labels?.get(placeKey({ story: story.id, offset: start.offset }));
        const drawings = drawingsIn(paragraph.spans).map((drawing) => this.#drawing(drawing, at));
        // A note's own references, which it can't have, are left out.
        const noted = "footnote" in at[0] || "endnote" in at[0] ? [] : this.#notes(notes);
        return {
            kind: "paragraph",
            start,
            end,
            ...(style !== undefined ? { style } : {}),
            ...(label !== undefined ? { label } : {}),
            text,
            source,
            ...(drawings.length > 0 ? { drawings } : {}),
            ...(noted.length > 0 ? { notes: noted } : {}),
        };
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
     * `drawing`, in the text `at` reaches, read: its shape, as any shape in
     * it is, and how large it is and how it stands in the text.
     */
    #drawing(drawing: TextDrawing, at: ReadTextPath): DrawingRead {
        const { id, extents, tree, placement } = drawing;
        const floating = placement !== undefined && typeof placement === "object" && "floating" in placement;
        const wrap = floating ? wrapOf(placement.floating.wrap) : undefined;
        // What it is, then where it stands, then what it says.
        const { text, shapes, ...head } = this.#shape(tree.root, id, at);
        return {
            ...head,
            id,
            width: extents.width,
            height: extents.height,
            placement: floating ? "floating" : "inline",
            ...(wrap !== undefined ? { wrap } : {}),
            ...(floating && placement.floating.behindDocument ? { behindText: true as const } : {}),
            ...(text ? { text } : {}),
            ...(shapes ? { shapes } : {}),
        };
    }

    /**
     * `node`, a shape of drawing `drawing` in the text `at` reaches, read:
     * what it is, its text, with the path to it, and a group's shapes.
     */
    #shape(node: ShapeNode, drawing: string, at: ReadTextPath): DrawnShapeRead {
        const { id, nonVisual, textBody } = anyShape(node);
        const shape = shapeHead(id, nonVisual, kindOf(node));
        if ("group" in node) {
            return { ...shape, shapes: node.group.children.map((child) => this.#shape(child, drawing, at)) };
        }
        const story = textBody?.story;
        return says(story) ? { ...shape, text: this.text(story, [...at, { drawing, shape: id }]) } : shape;
    }
}

/** The name of `wrap`, a floating drawing's, as read. */
function wrapOf(wrap: TextFloatingWrap | undefined): (typeof WRAPS)[number] | undefined {
    if (wrap === undefined) return undefined;
    if (typeof wrap === "string") return wrap;
    return "square" in wrap ? "square" : "tight" in wrap ? "tight" : "through";
}

/**
 * The list label each paragraph of `session`'s body shows, by its story's id
 * and its start in it. Undefined where none shows one.
 */
function labelsOf(session: WasmSession): Map<string, string> | undefined {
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
