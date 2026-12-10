import type {
    ShapeNonVisualProperties,
    Table,
    TextNoteKind,
    TextParagraph,
    TextRevision,
    TextSpan,
    TextStory,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type PointerGiven, pointer, source } from "./address.ts";
import { SHAPE_KINDS, type ShapeKind } from "./shapes.ts";
import { sourceUri, type TextSource } from "./source.ts";
import type { CellStep } from "./steps.ts";
import { gridOf } from "./table.ts";
import { blocksOf, type PlacedBlock, revisedLeavesOf, storyText } from "./text.ts";

/**
 * Text, tables and shapes as the reads give them, alike in every doc type, as
 * the engine shares those sub-domains: a text is the path to it and its
 * blocks, a table's cell is a text, and a shape says what it is the same way
 * whatever holds it. Each doc type adds its own facts beside these: a Word
 * paragraph's style, a slide shape's box.
 */

/** A text as a read gives it: the path to it, `at`, and its paragraphs and tables in reading order. */
export interface TextRead<At, Block> {
    at: At;
    blocks: Block[];
}

/** A paragraph as a read gives it: where it starts and ends in its text, what it says, and where that is. */
export interface ParagraphRead {
    kind: "paragraph";
    start: PointerGiven;
    end: PointerGiven;
    text: string;
    source: string;
}

/** A paragraph as a read gives it, with its list level, and the label and lines its layout shows it with. */
export interface ShownParagraphRead extends ParagraphRead {
    level?: number | undefined;
    label?: string | undefined;
    lines?: number | undefined;
}

/** How a text fits its box, as a read gives it: its height beside the box's, and how far autofit shrinks it. */
export interface Fit {
    height: number;
    room?: number | undefined;
    fontScale?: number | undefined;
    lineSpacingReduction?: number | undefined;
}

/** A table, as a read gives it: each cell's text, row by row, read as any text is. */
export interface TableRead<Cell> {
    cells: Cell[][];
}

/** What a shape says of itself, as a read gives it, whatever holds it: its id, name and kind, and alt text. */
export interface ShapeHead {
    id: string;
    name: string;
    kind: ShapeKind;
    hidden?: true | undefined;
    alt?: string | undefined;
}

/** The fields of a paragraph as a read gives it, in every doc type. */
export const paragraphFields = {
    kind: z.literal("paragraph").describe("What it is."),
    start: pointer.describe("Where it starts in its text."),
    end: pointer.describe("Where it ends, short of its end."),
    text: z
        .string()
        .describe(
            "What it says, empty for an empty paragraph: a line break a line's end, `\\n`, and a field its result " +
                "as last updated.",
        ),
    source: source.describe("Where its text is."),
};

/** The fields of a paragraph's list level, and the label and lines its layout shows it with, as a read gives them. */
export const shownFields = {
    level: z
        .int()
        .min(2)
        .optional()
        .describe("Its list level, 1 the outermost, as the text tools' `level` sets it. Absent for 1."),
    label: z
        .string()
        .optional()
        .describe(
            "The bullet or number it shows before its text, such as `•` or `3.`, as laid out. Absent for one " +
                "that shows none.",
        ),
    lines: z.int().min(2).optional().describe("How many lines it takes as laid out, where it takes more than one."),
};

/** How a box's text fits it, as a read gives it. */
export const fit = z
    .object({
        height: z.number().describe("How far its lines stack down, in points, its empty paragraphs too."),
        room: z
            .number()
            .optional()
            .describe(
                "The height its box holds it in, inside the box's margins, in points. Absent where none bounds it.",
            ),
        fontScale: z
            .number()
            .optional()
            .describe("How far autofit shrinks its text, as a share of its size: `0.9` for 90%. Absent at full size."),
        lineSpacingReduction: z
            .number()
            .optional()
            .describe("How far autofit cuts its line spacing: `0.2` takes 100% to 80%. Absent for none."),
    })
    .describe("How it fits its box as laid out. Absent where it isn't laid out.");

/** What a table's `cells` are, for a description. */
export const CELLS =
    "A table's cells, row by row, each a text read as any is: its `at`, ending `{ table, row, column }`, and its " +
    "blocks.";

/** The fields of a shape as a read gives it, whatever holds it. */
export const shapeFields = {
    id: z.string().describe("Its id."),
    name: z.string().describe("Its name, such as `Picture 1`. Empty for one without."),
    kind: z
        .enum(SHAPE_KINDS)
        .describe(
            "What it is: `shape` for a text box, a placeholder or a drawn shape; `picture`; `media` for a video or " +
                "a sound; `table`; `chart`; `diagram` for a SmartArt graphic; `object` for an embedded one; `model` " +
                "for a 3D model; `group` for several; `connector`.",
        ),
    hidden: z.literal(true).optional().describe("Present for a hidden one."),
    alt: z.string().optional().describe("Its alternative text, which describes a picture to who can't see it."),
};

/**
 * `story`, which `at` reaches, read: each block of it as `block` reads it, in
 * reading order, but for one it reads as nothing.
 */
export function textRead<At, Block>(
    story: TextStory,
    at: At,
    block: (placed: PlacedBlock) => Block | undefined,
): TextRead<At, Block> {
    return { at, blocks: blocksOf(story).flatMap((placed) => block(placed) ?? []) };
}

/** Whether `story` says anything: a text with nothing but spaces in it doesn't. */
export function says(story: TextStory | undefined): story is TextStory {
    return story !== undefined && storyText(story).trim() !== "";
}

/**
 * The paragraph `paragraph`, `placed` in `story`, read: its range, its text
 * as {@link paragraphMarked} reads it, and where that is, `where` saying the
 * rest of it, such as its slide. The notes it references go on `notes`.
 */
export function paragraphRead(
    story: TextStory,
    { start, end }: PlacedBlock,
    paragraph: TextParagraph,
    where: TextSource,
    notes: NoteKey[] = [],
): ParagraphRead {
    return {
        kind: "paragraph",
        start,
        end,
        text: paragraphMarked(paragraph, notes),
        source: sourceUri({ ...where, story: story.id, start: start.offset, end: end.offset }),
    };
}

/** `paragraph`'s list level, 1 the outermost, as the text tools' `level` gives it. */
export function levelOf(paragraph: TextParagraph): number {
    for (const property of paragraph.properties.props) if ("level" in property) return property.level + 1;
    return 1;
}

/** The paragraph `placed` is: undefined for a table. */
export function paragraphOf({ block }: PlacedBlock): TextParagraph | undefined {
    return "paragraph" in block ? block.paragraph : undefined;
}

/**
 * Each cell of `table`, row by row, read by `cell` with the path to its text:
 * `at`, the path to the table's, then the cell's step, the table by `id`.
 */
export function cellsRead<const At extends readonly unknown[], Cell>(
    table: Table,
    id: string,
    at: At,
    cell: (story: TextStory, at: [...At, CellStep]) => Cell,
): Cell[][] {
    return gridOf(table, "", "").rows.map(({ cells }, r) =>
        cells.map((story, c) => cell(story, [...at, { table: id, row: r + 1, column: c + 1 }])),
    );
}

/** What a shape says of itself, read: its id, here `id`, name and kind, whether it's hidden, and its alt text. */
export function shapeHead(id: string, nonVisual: ShapeNonVisualProperties, kind: ShapeKind): ShapeHead {
    const alt = nonVisual.description?.trim();
    return {
        id,
        name: nonVisual.name,
        kind,
        ...(nonVisual.hidden ? { hidden: true as const } : {}),
        ...(alt ? { alt } : {}),
    };
}

/** A note a text references: which kind, and its id. */
export interface NoteKey {
    readonly kind: TextNoteKind;
    readonly note: string;
}

/**
 * `paragraph`'s text as a read gives it: as it reads, with what tracked
 * changes add and take away in `<ins>` and `<del>`, by who and when, a move's
 * `moved`, and its end, `¶`, where a change adds or takes it away; a line
 * break as `\n` and a page break as `\f`; a field as its result; and a note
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

/** What `span`, a leaf, reads as in a paragraph's text; a note's reference its mark, the note going on `notes`. */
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
