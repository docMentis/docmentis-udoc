import type {
    ShapeNode,
    ShapeNonVisualProperties,
    Table,
    TableCellRef,
    TextNoteKind,
    TextParagraph,
    TextRevision,
    TextSpan,
    TextStory,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type PointerGiven, pointer, source } from "./address.ts";
import { type RowBindingRead, rowBindingsOf, shapeTagOf, textTagOf } from "./binding.ts";
import { boxOf } from "./box.ts";
import { EQUATION_READ, equationUnit, textUnits } from "./equation.ts";
import type { LaidOutText, ShapesLayout, Shown, TableLayout, TextBodyLayout } from "./laid-out.ts";
import { anyShape, kindOf, SHAPE_KINDS, type ShapeKind } from "./shapes.ts";
import { sourceUri, type TextSource } from "./source.ts";
import type { CellStep } from "./steps.ts";
import { gridOf, type MergeRead, mergesOf } from "./table.ts";
import { blocksOf, bodyStory, idOf, type PlacedBlock, storyText, type Wrap, wrappedLeavesOf } from "./text.ts";

/**
 * Text, tables and shapes as the reads give them, alike in every doc type, as
 * the engine shares those sub-domains: a text is the path to it, how it fits
 * its box and its blocks; a paragraph says where it is, how the layout shows
 * it and what it says; a table's cell is a text; and a shape says what it is,
 * where it stands and what it holds the same way whatever holds it. The
 * layout's facts come from {@link LaidOutText} and the rest of `laid-out.ts`,
 * one reading for every doc type. Each doc type adds its own facts beside
 * these, in their place: a Word paragraph's page and style, a slide shape's
 * placeholder.
 */

/** A text as a read gives it: the path to it, `at`, how it fits its box, and its paragraphs and tables in reading order. */
export interface TextRead<At, Block> {
    at: At;
    fit?: Fit | undefined;
    blocks: Block[];
}

/** A paragraph as a read gives it: where it starts and ends in its text, what it says, and where that is. */
export interface ParagraphRead {
    kind: "paragraph";
    start: PointerGiven;
    end: PointerGiven;
    bindings?: string[] | undefined;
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
    binding?: string | undefined;
    alt?: string | undefined;
}

/** A shape as a read gives it, whatever holds it: what it is, where it stands, and what it holds. */
export interface ShapeRead<Text> extends ShapeHead {
    x?: number | undefined;
    y?: number | undefined;
    width?: number | undefined;
    height?: number | undefined;
    rotation?: number | undefined;
    text?: Text | undefined;
    rowBindings?: RowBindingRead[] | undefined;
    merges?: MergeRead[] | undefined;
    cells?: Text[][] | undefined;
    shapes?: ShapeRead<Text>[] | undefined;
}

/** Where a paragraph is in its text: the first of a paragraph's fields, in every doc type. */
export const paragraphHead = {
    kind: z.literal("paragraph").describe("What it is."),
    start: pointer.describe("Where it starts in its text."),
    end: pointer.describe("Where it ends, short of its end."),
};

/** How the layout shows a paragraph: its fields after where it is, in every doc type. */
export const shownFields = {
    level: z
        .int()
        .min(2)
        .optional()
        .describe(
            "Its list level, 1 the outermost, as the text tools' `level` sets it: the level in effect where it's " +
                "laid out, its style's where it sets none, else its own. Absent for 1.",
        ),
    label: z
        .string()
        .optional()
        .describe(
            "The bullet or number it shows before its text, such as `•`, `3.2` or `a)`, as laid out. Absent for " +
                "one that shows none, and for text the read doesn't lay out.",
        ),
    lines: z
        .int()
        .min(2)
        .optional()
        .describe("How many lines it takes as laid out, on all its pages, where it takes more than one."),
};

/** The block binding places a paragraph or a table is in: a field before what it says, in every doc type. */
export const bindingsFields = {
    bindings: z
        .array(z.string())
        .optional()
        .describe(
            "The binding places around whole paragraphs it's in, in a template or an instance, each by its tag, " +
                "outermost first: `{{#fund in funds}}`, or a choice's `{{#choose fund.rating}}` and its option's " +
                '`{{:when "low"}}`. Absent for none.',
        ),
};

/** What a paragraph says, and where that is: its last fields but what it holds, in every doc type. */
export const saysFields = {
    text: z
        .string()
        .describe(
            "What it says, empty for an empty paragraph, with tracked changes as markup and a note's mark, " +
                "`[^id]`, where it's referenced: a line break a line's end, `\\n`, a page break a form feed, " +
                `\`\\f\`, a field its result as last updated, and ${EQUATION_READ}. In a template or an instance, a ` +
                "binding place within it is `<bind tag='…'>` markup around what it holds, by its tag: " +
                "`<bind tag='{{client.name}}'/>` for a template's variable, which holds only its placeholder, and " +
                "`<bind tag='{{client.name}}'>Alice</bind>` for an instance's, filled; braces typed outside it are " +
                "only text. A choice holds each option it has as a `<bind>` of its own.",
        ),
    source: source.describe("Where its text is."),
};

/** The fields of a paragraph as a read gives it, in every doc type, in order: where it is, how it shows, what it says. */
export const paragraphFields = { ...paragraphHead, ...shownFields, ...bindingsFields, ...saysFields };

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
    .describe("How a shape's text fits its box as laid out. Absent for other text, and text not laid out.");

/** What a table's `cells` are, for a description. */
export const CELLS =
    "A table's cells, row by row, each a text read as any is: its `at`, ending `{ table, row, column }`, and its " +
    "blocks.";

/** What a table's merged cells are, as a read gives them. */
export const merges = z
    .array(
        z.object({
            row: z.int().min(1).describe("The row of its top-left cell, counting from 1, as the table tools do."),
            column: z.int().min(1).describe("The column of its top-left cell."),
            rows: z.int().min(1).describe("How many rows it takes."),
            columns: z.int().min(1).describe("How many columns it takes."),
        }),
    )
    .optional()
    .describe(
        "Its merged cells, row by row: each one cell over a block, its text its top-left cell's. The cells it " +
            "covers are in `cells` too, by their own rows and columns, and any text of theirs doesn't show. " +
            "Absent for none.",
    );

/** `table`'s merged cells, as a read gives them: none where it has none. */
export function mergesRead(table: Table): { merges?: MergeRead[] } {
    const found = mergesOf(table);
    return found.length > 0 ? { merges: found } : {};
}

/** The fields of a shape as a read gives it, whatever holds it: what it is. */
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
    binding: z
        .string()
        .optional()
        .describe(
            "In a template or an instance, the binding that keeps it shown or hides it, by its tag, such as " +
                "`{{#if deal.hasFees}}`. Absent for none.",
        ),
    alt: z.string().optional().describe("Its alternative text, which describes a picture to who can't see it."),
};

/** Where a shape stands on its page or slide as laid out, as a read gives it, whatever holds it. */
export const boxFields = {
    x: z
        .number()
        .optional()
        .describe(
            "How far its left edge is from its page's or slide's, in points, as it would stand unturned. Absent, " +
                "with `y`, for a hidden shape, one the read doesn't lay out, and one with nowhere to stand: a " +
                "placeholder its slide layout has no place for, or a shape without a position.",
        ),
    y: z
        .number()
        .optional()
        .describe("How far its top edge is from its page's or slide's, in points, as it would stand unturned."),
    width: z
        .number()
        .optional()
        .describe("Its width, in points, 72 to the inch: as laid out, else as the file sizes it. Absent for neither."),
    height: z.number().optional().describe("Its height, in points."),
    rotation: z
        .number()
        .optional()
        .describe("How far it's turned clockwise about its center, in degrees. Absent for one that isn't."),
};

/**
 * A stretch of a text, by offsets, whose blocks a read gives: from the block
 * `from` is in to the one `to` is in, to the text's end where `to` is absent.
 */
export interface Stretch {
    readonly from: number;
    readonly to?: number | undefined;
}

/**
 * `story`, which `at` reaches, read: how it fits its box where it's a
 * shape's text `body` lays out, then each block of it as `block` reads it,
 * in reading order, but for one it reads as nothing: all of them, or those of
 * the `stretches` an edit changed.
 */
export function textRead<At, Block>(
    story: TextStory,
    at: At,
    block: (placed: PlacedBlock) => Block | undefined,
    fit?: Fit,
    stretches?: readonly Stretch[],
): TextRead<At, Block> {
    const placed = blocksOf(story);
    const changed = stretches && new Set(stretches.flatMap((stretch) => blocksIn(placed, stretch)));
    const blocks = placed.flatMap((candidate) => (changed && !changed.has(candidate) ? [] : (block(candidate) ?? [])));
    return fit ? { at, fit, blocks } : { at, blocks };
}

/**
 * The blocks of `placed`, a text's, from the one `from` is in to the one `to`
 * is in, as a read of a stretch gives them: the block `to` is at the start of
 * is left out, but for the one the stretch starts in.
 */
export function blocksIn(placed: readonly PlacedBlock[], { from, to }: Stretch): PlacedBlock[] {
    const opening = placed.findIndex((candidate) => reaches(candidate, from));
    if (opening < 0) return [];
    return placed.filter(
        (candidate, i) => i === opening || (i > opening && (to === undefined || candidate.start.offset < to)),
    );
}

/** Whether `placed` is at `offset` or past it: a paragraph through its end, a table short of the block after. */
export function reaches({ block, end }: PlacedBlock, offset: number): boolean {
    return "table" in block ? end.offset > offset : end.offset >= offset;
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
    placed: PlacedBlock,
    paragraph: TextParagraph,
    where: TextSource,
    notes: NoteKey[] = [],
): ParagraphRead {
    const { start, end } = placed;
    return {
        kind: "paragraph",
        start,
        end,
        ...bindingsRead(placed),
        text: paragraphMarked(paragraph, notes),
        source: sourceUri({ ...where, story: story.id, start: start.offset, end: end.offset }),
    };
}

/** The block binding places `placed` is in, as a read gives them: by their tags. Nothing for none. */
export function bindingsRead({ bindings }: PlacedBlock): { bindings?: string[] } {
    return bindings.length > 0 ? { bindings: bindings.map(textTagOf) } : {};
}

/**
 * The paragraph `paragraph`, `placed` in `story`, read as
 * {@link paragraphRead} reads it, with how `laid`, the layout of its text,
 * shows it: its level in effect, its label and its lines. Its own level where
 * its text isn't laid out, or the layout hides it. Beside it, `shown`, what
 * the layout shows of it, for a doc type's own facts.
 */
export function shownParagraphRead<Tag>(
    story: TextStory,
    placed: PlacedBlock,
    paragraph: TextParagraph,
    where: TextSource,
    laid: LaidOutText<Tag> | undefined,
    notes: NoteKey[] = [],
): { read: ShownParagraphRead; shown: Shown<Tag> | undefined } {
    const shown = laid?.paragraph(placed.start.offset, placed.end.offset);
    const level = shown?.level ?? levelOf(paragraph);
    const read = {
        ...paragraphRead(story, placed, paragraph, where, notes),
        ...(level > 1 ? { level } : {}),
        ...(shown?.label !== undefined ? { label: shown.label } : {}),
        ...(shown && shown.lines > 1 ? { lines: shown.lines } : {}),
    };
    return { read, shown };
}

/** `paragraph`'s own list level, 1 the outermost, as the text tools' `level` gives it. */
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
 * `at`, the path to the table's, then the cell's step, the table by `id`;
 * and the cell's ref, by which the layout gives its text frame.
 */
export function cellsRead<const At extends readonly unknown[], Cell>(
    table: Table,
    id: string,
    at: At,
    cell: (story: TextStory, at: [...At, CellStep], ref: TableCellRef) => Cell,
): Cell[][] {
    const grid = gridOf(table, "", "");
    return grid.rows.map(({ id: row, cells }, r) =>
        cells.map((story, c) =>
            cell(story, [...at, { table: id, row: r + 1, column: c + 1 }], { row, column: grid.columns[c]! }),
        ),
    );
}

/**
 * What a shape says of itself, read: its id, here `id`, name and kind,
 * whether it's hidden, the binding that keeps it shown or hides it, and its
 * alt text.
 */
export function shapeHead(id: string, nonVisual: ShapeNonVisualProperties, kind: ShapeKind): ShapeHead {
    const alt = nonVisual.description?.trim();
    return {
        id,
        name: nonVisual.name,
        kind,
        ...(nonVisual.hidden ? { hidden: true as const } : {}),
        ...(nonVisual.binding ? { binding: shapeTagOf(nonVisual.binding) } : {}),
        ...(alt ? { alt } : {}),
    };
}

/**
 * How a doc type reads a shape: its own facts beside what it is, `own`, such
 * as the placeholder it fills; and what it holds, its text as `body` lays it
 * out and a table's cells as `table` does.
 */
export interface ShapeReading<Text, Own extends object = object> {
    own?(node: ShapeNode): Own;
    text(id: string, story: TextStory, body: TextBodyLayout | undefined): Text;
    cells(id: string, table: Table, layout: TableLayout | undefined): Text[][];
}

/**
 * `node` read as every doc type reads a shape: what it is and what `reading`
 * adds of its own, where it stands as `layout` lays it out, but for a hidden
 * one, and what it holds: its text and a table's cells, as `reading` reads
 * them, and a group's shapes, each read alike.
 */
export function shapeRead<Text, Own extends object = object>(
    node: ShapeNode,
    layout: ShapesLayout | undefined,
    reading: ShapeReading<Text, Own>,
): ShapeRead<Text> & Own {
    const { id, nonVisual, textBody, graphic } = anyShape(node);
    const placement = nonVisual.hidden ? undefined : layout?.placement(id);
    const shape = {
        ...shapeHead(id, nonVisual, kindOf(node)),
        ...(reading.own?.(node) as Own),
        ...(placement && boxOf(...placement)),
    };
    if ("group" in node) {
        return { ...shape, shapes: node.group.children.map((child) => shapeRead(child, layout, reading)) };
    }
    if (graphic && "table" in graphic) {
        const rows = rowBindingsOf(graphic.table.rows);
        return {
            ...shape,
            ...(rows.length > 0 ? { rowBindings: rows } : {}),
            ...mergesRead(graphic.table),
            cells: reading.cells(id, graphic.table, layout?.table(id)),
        };
    }
    const story = bodyStory(textBody);
    return says(story) ? { ...shape, text: reading.text(id, story, layout?.textBody(id)) } : shape;
}

/** A note a text references: which kind, and its id. */
export interface NoteKey {
    readonly kind: TextNoteKind;
    readonly note: string;
}

/**
 * `paragraph`'s text as a read gives it: as it reads, with what tracked
 * changes add and take away in `<ins>` and `<del>`, by who and when, a move's
 * `moved`, and its end, `¶`, where a change adds or takes it away; a binding
 * place in `<bind>` by its tag, a variable's placeholder as nothing inside
 * it; a line break as `\n` and a page break as `\f`; a field as its result;
 * an equation as its LaTeX, `\(…\)`; and a note `[^id]` where it's referenced, the note going on `notes`.
 */
function paragraphMarked(paragraph: TextParagraph, notes: NoteKey[]): string {
    const pieces: Piece[] = [];
    for (const [span, wraps] of wrappedLeavesOf(paragraph.spans)) {
        const text = spanText(span, notes);
        // A placeholder says nothing, but shows where its binding place is.
        if (text || "placeholder" in span) pieces.push({ tags: wraps.map(tagOfWrap), text });
    }
    const mark = paragraph.end !== undefined && paragraph.end !== "none" ? (paragraph.end.mark.revisions ?? []) : [];
    for (const revision of mark) pieces.push({ tags: [revisionTag(revision)], text: "¶" });
    return marked(pieces);
}

/** A run of text and the markup it's in, each as the tag that opens it, outermost first. */
interface Piece {
    readonly tags: readonly Tag[];
    readonly text: string;
}

/**
 * Markup around a run of text, as a read writes it: what opens it and closes
 * it, what it's written as with nothing in it, where that's shorter, and what
 * it's the same markup as the next run's by.
 */
interface Tag {
    readonly key: string;
    readonly open: string;
    readonly close: string;
    readonly empty?: string;
}

/** `pieces`, one after another, each in its markup's tags: a tag the next is in too left open for it. */
function marked(pieces: readonly Piece[]): string {
    let open: readonly Tag[] = [];
    const out: string[] = [];
    const close = (tags: readonly Tag[]) => {
        for (const tag of [...tags].reverse()) {
            // Nothing written since it opened: written empty, where it has a way to be.
            if (tag.empty !== undefined && out.at(-1) === tag.open) out[out.length - 1] = tag.empty;
            else out.push(tag.close);
        }
    };
    for (const { tags, text } of pieces) {
        let kept = 0;
        while (kept < open.length && kept < tags.length && open[kept]!.key === tags[kept]!.key) kept++;
        close(open.slice(kept));
        out.push(...tags.slice(kept).map(({ open }) => open));
        if (text) out.push(text);
        open = tags;
    }
    close(open);
    return out.join("");
}

/** The tag of `wrap`, what a run of text is in. */
function tagOfWrap(wrap: Wrap): Tag {
    if ("revision" in wrap) return revisionTag(wrap.revision);
    const tag = textTagOf(wrap.binding);
    return {
        key: `bind ${idOf(wrap.binding)}`,
        open: `<bind tag='${tag}'>`,
        close: "</bind>",
        empty: `<bind tag='${tag}'/>`,
    };
}

/** The tag of `revision`'s text: `<ins>` or `<del>`, `moved` for a move's, by who and when. */
function revisionTag(revision: TextRevision): Tag {
    const [kind, { author, date }] =
        "insertion" in revision
            ? (["ins", revision.insertion] as const)
            : "deletion" in revision
              ? (["del", revision.deletion] as const)
              : "moveTo" in revision
                ? (["ins moved", revision.moveTo] as const)
                : (["del moved", revision.moveFrom] as const);
    const open = `<${kind}${author !== undefined ? ` by="${author}"` : ""}${date !== undefined ? ` date="${date}"` : ""}>`;
    return { key: open, open, close: kind.startsWith("ins") ? "</ins>" : "</del>" };
}

/** What `span`, a leaf, reads as in a paragraph's text; a note's reference its mark, the note going on `notes`. */
function spanText(span: TextSpan, notes: NoteKey[]): string {
    if ("regular" in span) return textUnits(span.regular.text).join("");
    if ("math" in span) return equationUnit(span.math);
    if ("break" in span) return span.break.kind === "page" ? "\f" : "\n";
    if ("tab" in span) return "\t";
    if ("simpleField" in span) return span.simpleField.result ?? "";
    if ("noteRef" in span) {
        notes.push({ kind: span.noteRef.kind, note: span.noteRef.note });
        return `[^${span.noteRef.note}]`;
    }
    return "";
}
