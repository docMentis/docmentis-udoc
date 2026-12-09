import type {
    ParagraphStyleSummary,
    Table,
    TextDrawing,
    TextFloatingWrap,
    TextNoteKind,
    TextParagraph,
    TextRevision,
    TextSpan,
    TextStory,
    TextStoryPointer,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { pointer, source } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { anyShape, kindOf, SHAPE_KINDS, type ShapeKind, shapesIn } from "../../shapes.ts";
import { sourceUri } from "../../source.ts";
import { endnoteStep, footnoteStep, type TextStep } from "../../steps.ts";
import { gridOf } from "../../table.ts";
import { blocksOf, drawingsIn, type PlacedBlock, revisedLeavesOf, storyUnits } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { READ_TEXT_ERRORS, type ReadTextPath, rangeEnd, readTextAt, readTextPath } from "./address.ts";
import { bodyParagraphs, placeKey } from "./order.ts";

/** The most characters of blocks one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** How a picture or a shape stands in the text, as read. */
const WRAPS = ["none", "square", "tight", "through", "topAndBottom"] as const;

/** A text a read gives with the path to it: a cell's, a text box's. */
export interface TextRead {
    at: ReadTextPath;
    text: string;
    source?: string | undefined;
}

/** A picture or a shape in the text, as read. */
export interface DrawingRead {
    id: string;
    name: string;
    kind: ShapeKind;
    width: number;
    height: number;
    placement: "inline" | "floating";
    wrap?: (typeof WRAPS)[number] | undefined;
    behindText?: true | undefined;
    texts?: TextRead[] | undefined;
    alt?: string | undefined;
}

/** A table, as read: its id and its cells. */
export interface TableRead {
    table: string;
    cells: CellRead[][];
}

/** A table's cell, as read: its text and the path to it, and the tables and drawings in it. */
export interface CellRead extends TextRead {
    tables?: TableRead[] | undefined;
    drawings?: DrawingRead[] | undefined;
}

/** A footnote or an endnote a block references, as read. */
interface NoteRead {
    at: [{ footnote: string } | { endnote: string }];
    text: string;
}

/** A paragraph or a table, as read. */
interface BlockRead {
    kind: "paragraph" | "table";
    start: TextStoryPointer;
    end: TextStoryPointer;
    style?: string;
    label?: string;
    text?: string;
    source?: string;
    drawings?: DrawingRead[];
    table?: string;
    cells?: CellRead[][];
    notes?: NoteRead[];
}

const textRead = z.object({
    at: readTextPath.describe("The path to its text, which a read or an edit takes."),
    text: z.string().describe("Its text, a line per paragraph, read as a paragraph's is."),
    source: source.optional().describe("Where its text is. Absent for one that says nothing."),
});

const drawing = z.object({
    id: z.string().describe("Its id: a step's `drawing`, and one of the shape tools' `drawings`."),
    name: z.string().describe("Its name, such as `Picture 1`. Empty for one without."),
    kind: z
        .enum(SHAPE_KINDS)
        .describe("What it is: `picture` for an image, `shape` for a text box or a drawn shape, `group` for several."),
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
    texts: z
        .array(textRead)
        .optional()
        .describe("A text box's text, or each of a group's shapes' that has some. Absent for one without text."),
    alt: z.string().optional().describe("Its alternative text, which describes a picture to who can't see it."),
});

/** A table's cells, as read: each with its text and the path to it, and the tables and drawings in it, read alike. */
const cells: z.ZodType<CellRead[][]> = z
    .array(
        z.array(
            textRead
                .extend({
                    get tables() {
                        return z
                            .array(z.object({ table: z.string(), cells }))
                            .optional()
                            .describe("The tables in it, read alike. Absent for a cell without.");
                    },
                    drawings: z.array(drawing).optional().describe("The pictures and shapes in it, in order."),
                })
                .meta({ id: "Cell" }),
        ),
    )
    .describe("A table's cells, row by row, each with its text and its `at`, and the tables and drawings in it.");

const block = z.object({
    kind: z.enum(["paragraph", "table"]).describe("What it is."),
    start: pointer.describe("Where it starts in its text."),
    end: pointer.describe("Where it ends: a paragraph's, short of its end."),
    style: z
        .string()
        .optional()
        .describe(
            "The name of the paragraph style a paragraph is in, such as `heading 1` or `List Bullet`. Absent for " +
                "one in the document's default style.",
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
        .optional()
        .describe(
            "A paragraph's text, empty for an empty paragraph, with its tracked changes as markup and its notes " +
                "where they're referenced. A line break is a line's end, a page break a form feed, `\\f`.",
        ),
    source: source.optional().describe("Where a paragraph's text is."),
    drawings: z
        .array(drawing)
        .optional()
        .describe("The pictures and shapes in a paragraph's text, in order. Absent for one without."),
    table: z.string().optional().describe("A table's id, a cell's step's `table`."),
    cells: cells.optional(),
    notes: z
        .array(
            z.object({
                at: z
                    .tuple([z.union([footnoteStep, endnoteStep])])
                    .describe("The path to its text: `{ footnote }` or `{ endnote }`, by the id its mark gives."),
                text: z.string().describe("Its text, read as a paragraph's is."),
            }),
        )
        .optional()
        .describe("The footnotes and endnotes it references, in order. Absent for none."),
});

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
            .array(
                z.object({
                    at: readTextPath.describe("The path to its text: its blocks' `at`."),
                    blocks: z.array(block).describe("Its paragraphs and tables, in reading order."),
                }),
            )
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
        const texts: { at: ReadTextPath; blocks: BlockRead[] }[] = [];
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

    /** `placed`, a block of `story`, the text `at` reaches, read. */
    block(story: TextStory, at: ReadTextPath, { block, start, end }: PlacedBlock): BlockRead {
        const notes: NoteKey[] = [];
        if ("table" in block) {
            const { table } = block.table;
            const read: BlockRead = { kind: "table", start, end, ...this.#table(table, at, notes) };
            return this.#withNotes(read, notes);
        }
        const { paragraph } = block;
        const style = styleOf(paragraph, this.#styles);
        const label = this.#labels?.get(placeKey({ story: story.id, offset: start.offset }));
        const drawings = drawingsIn(paragraph.spans).map((drawing) => this.#drawing(drawing, at, notes));
        const read: BlockRead = {
            kind: "paragraph",
            start,
            end,
            ...(style !== undefined ? { style } : {}),
            ...(label !== undefined ? { label } : {}),
            text: paragraphMarked(paragraph, notes),
            source: sourceUri({ story: story.id, start: start.offset, end: end.offset }),
            ...(drawings.length > 0 ? { drawings } : {}),
        };
        return this.#withNotes(read, notes);
    }

    /** `read`, with the text of each note `notes` names, once each. */
    #withNotes(read: BlockRead, notes: readonly NoteKey[]): BlockRead {
        const { model } = this.#session.wordprocessing;
        const seen = new Set<string>();
        const reads: NoteRead[] = [];
        for (const { kind, note } of notes) {
            if (seen.has(`${kind}:${note}`)) continue;
            seen.add(`${kind}:${note}`);
            const story = kind === "footnote" ? model.footnote(note).story() : model.endnote(note).story();
            if (!story) continue;
            const at: NoteRead["at"] = kind === "footnote" ? [{ footnote: note }] : [{ endnote: note }];
            // A note's own references, which it can't have, are left out.
            reads.push({ at, text: storyMarked(story, []) });
        }
        return reads.length > 0 ? { ...read, notes: reads } : read;
    }

    /** `table`, in the text `at` reaches, read: its id, and each cell's text and path, read alike. */
    #table(table: Table, at: ReadTextPath, notes: NoteKey[]): TableRead {
        const grid = gridOf(table, "", "");
        return {
            table: table.id,
            cells: grid.rows.map(({ cells: stories }, r) =>
                stories.map((story, c) =>
                    this.#cell(story, [...at, { table: table.id, row: r + 1, column: c + 1 }], notes),
                ),
            ),
        };
    }

    /** The cell whose text is `story`, at `at`, read: its text, and the tables and drawings in it, read alike. */
    #cell(story: TextStory, at: ReadTextPath, notes: NoteKey[]): CellRead {
        const text = storyMarked(story, notes);
        const tables = blocksOf(story).flatMap(({ block }) =>
            "table" in block ? [this.#table(block.table.table, at, notes)] : [],
        );
        const drawings = blocksOf(story).flatMap(({ block }) =>
            "paragraph" in block
                ? drawingsIn(block.paragraph.spans).map((drawing) => this.#drawing(drawing, at, notes))
                : [],
        );
        return {
            at,
            text,
            ...(text.trim() ? { source: sourceUri({ story: story.id }) } : {}),
            ...(tables.length > 0 ? { tables } : {}),
            ...(drawings.length > 0 ? { drawings } : {}),
        };
    }

    /**
     * `drawing`, in the text `at` reaches, read: what it is, how large, how
     * it stands in the text, each of its shapes' text with the path to it,
     * and a picture's alt text.
     */
    #drawing(drawing: TextDrawing, at: ReadTextPath, notes: NoteKey[]): DrawingRead {
        const { id, extents, tree, placement } = drawing;
        const { nonVisual } = anyShape(tree.root);
        const texts: TextRead[] = [];
        for (const shape of shapesIn(tree)) {
            const story = shape.textBody?.story;
            const text = story ? storyMarked(story, notes) : "";
            if (!story || !text.trim()) continue;
            const step: TextStep = { drawing: id, shape: shape.id };
            texts.push({ at: [...at, step], text, source: sourceUri({ story: story.id }) });
        }
        const floating = placement !== undefined && typeof placement === "object" && "floating" in placement;
        const wrap = floating ? wrapOf(placement.floating.wrap) : undefined;
        const alt = nonVisual.description?.trim();
        return {
            id,
            name: nonVisual.name,
            kind: kindOf(tree.root),
            width: extents.width,
            height: extents.height,
            placement: floating ? "floating" : "inline",
            ...(wrap !== undefined ? { wrap } : {}),
            ...(floating && placement.floating.behindDocument ? { behindText: true as const } : {}),
            ...(texts.length > 0 ? { texts } : {}),
            ...(alt ? { alt } : {}),
        };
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

/** A note a text references: which kind, and its id. */
interface NoteKey {
    readonly kind: TextNoteKind;
    readonly note: string;
}

/**
 * `story`'s text as read_text reads it, a line per paragraph, short of its
 * last paragraph's end: each paragraph's as {@link paragraphMarked} reads it.
 * The notes it references go on `notes`.
 */
function storyMarked(story: TextStory, notes: NoteKey[]): string {
    const lines: string[] = [];
    let open = false;
    for (const { block } of blocksOf(story)) {
        if (!("paragraph" in block)) continue;
        const text = paragraphMarked(block.paragraph, notes);
        // A paragraph that says it has no end runs on into the next.
        if (open) lines[lines.length - 1] += text;
        else lines.push(text);
        open = block.paragraph.end === "none";
    }
    return lines.join("\n");
}

/**
 * `paragraph`'s text as read_text reads it: as it reads, with what tracked
 * changes add and take away in `<ins>` and `<del>`, by who and when, a move's
 * `moved`, and its end, `¶`, where a change adds or takes it away; a note
 * `[^id]` where it's referenced, the note going on `notes`.
 */
function paragraphMarked(paragraph: TextParagraph, notes: NoteKey[]): string {
    const pieces: Piece[] = [];
    for (const [span, revisions] of revisedLeavesOf(paragraph.spans)) {
        const text = spanText(span, notes);
        if (text) pieces.push({ tags: revisions.map(openTag), text });
    }
    const mark = paragraph.end !== undefined && paragraph.end !== "none" ? (paragraph.end.mark.revisions ?? []) : [];
    for (const revision of mark) pieces.push({ tags: [openTag(revision)], text: "¶" });
    return marked(pieces);
}

/** A run of text and the tracked changes it's in, each as the tag that opens it, outermost first. */
interface Piece {
    readonly tags: readonly string[];
    readonly text: string;
}

/** `pieces`, one after another, each in its changes' tags: a tag the next is in too left open for it. */
function marked(pieces: readonly Piece[]): string {
    let open: readonly string[] = [];
    let out = "";
    for (const { tags, text } of pieces) {
        let kept = 0;
        while (kept < open.length && kept < tags.length && open[kept] === tags[kept]) kept++;
        out += open.slice(kept).reverse().map(closeTag).join("") + tags.slice(kept).join("") + text;
        open = tags;
    }
    return out + [...open].reverse().map(closeTag).join("");
}

/** The tag opening `revision`'s text: `<ins>` or `<del>`, `moved` for a move's, by who and when. */
function openTag(revision: TextRevision): string {
    const [kind, { author, date }] =
        "insertion" in revision
            ? (["ins", revision.insertion] as const)
            : "deletion" in revision
              ? (["del", revision.deletion] as const)
              : "moveTo" in revision
                ? (["ins moved", revision.moveTo] as const)
                : (["del moved", revision.moveFrom] as const);
    return `<${kind}${author !== undefined ? ` by="${author}"` : ""}${date !== undefined ? ` date="${date}"` : ""}>`;
}

/** The tag closing the one `open` opens. */
function closeTag(open: string): string {
    return open.startsWith("<ins") ? "</ins>" : "</del>";
}

/** What `span`, a leaf, reads as in read_text's text; a note's reference its mark, the note going on `notes`. */
function spanText(span: TextSpan, notes: NoteKey[]): string {
    if ("regular" in span) return span.regular.text;
    if ("break" in span) return span.break.kind === "page" ? "\f" : "\n";
    if ("tab" in span) return "\t";
    if ("simpleField" in span) return span.simpleField.result ?? "";
    if ("noteRef" in span) {
        notes.push({ kind: span.noteRef.kind, note: span.noteRef.note });
        return `[^${span.noteRef.note}]`;
    }
    return "";
}
