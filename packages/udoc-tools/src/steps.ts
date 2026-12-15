import type {
    ShapeCommand,
    ShapeNode,
    ShapeSelection,
    ShapeTree,
    TableCellRef,
    TableCommand,
    TableSelection,
    TextCommand,
    TextSelection,
    TextStory,
    UDocCommand,
    UDocSelection,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type Range, type TextAt, capital, ordered } from "./address.ts";
import { ToolError } from "./error.ts";
import { findShape, shapeIdOf, shapesIn, textless } from "./shapes.ts";
import { type TableGrid, cellNumbers, cellsAt, gridOf } from "./table.ts";
import { blocksOf, bodyStory, drawingsOf } from "./text.ts";

/**
 * An address's steps: the path to where a tool acts, a step a level, each
 * step one level of the command the tool runs, found in the one before
 * (docs/design/tools-addresses.md). The steps carry no descriptions: the
 * briefing and each tool's `at` say what they are.
 */

/** A Word document's section: its body's text. Always a path's first step there. */
export const sectionStep = z.strictObject({ section: z.string() });

/** A Word document's header, by its own id: its text. A read's path's first step, in place of a section. */
export const headerStep = z.strictObject({ header: z.string() });

/** A Word document's footer, by its own id: its text. */
export const footerStep = z.strictObject({ footer: z.string() });

/** A Word document's footnote, by its id, as its reference gives it: its text. */
export const footnoteStep = z.strictObject({ footnote: z.string() });

/** A Word document's endnote, by its id, as its reference gives it: its text. */
export const endnoteStep = z.strictObject({ endnote: z.string() });

/** A slide: the shapes on it. A presentation path's first step, or `notes`. */
export const slideStep = z.strictObject({ slide: z.string() });

/** A slide's speaker notes, by the slide's id: the shapes in them. */
export const notesStep = z.strictObject({ notes: z.string() });

/** A shape's text, by the shape's id, in the shapes the step before reaches, a group's too. */
export const shapeStep = z.strictObject({ shape: z.string() });

/** A table cell's text: the table by its id in what the step before reaches, the cell by its row and column. */
export const cellStep = z.strictObject({ table: z.string(), row: z.int().min(1), column: z.int().min(1) });

/** A shape's text in a drawing, the drawing by its id in the text the step before reaches. */
export const drawingStep = z.strictObject({ drawing: z.string(), shape: z.string() });

export type SectionStep = z.output<typeof sectionStep>;
export type HeaderStep = z.output<typeof headerStep>;
export type FooterStep = z.output<typeof footerStep>;
export type FootnoteStep = z.output<typeof footnoteStep>;
export type EndnoteStep = z.output<typeof endnoteStep>;
export type SlideStep = z.output<typeof slideStep>;
export type NotesStep = z.output<typeof notesStep>;
export type ShapeStep = z.output<typeof shapeStep>;
export type CellStep = z.output<typeof cellStep>;
export type DrawingStep = z.output<typeof drawingStep>;

/** The steps from a text into a text it holds: a table cell's, or a shape's in a drawing. */
export type TextStep = CellStep | DrawingStep;

/** The shapes a path reaches: a slide's, its notes', or a drawing's, and how a shape command runs on them. */
export interface TreeAt {
    /** The shape tree. None for a slide's notes that have none. */
    readonly tree: ShapeTree | undefined;
    /** What a message calls it: `slide s1`, `slide s1's speaker notes`. */
    readonly name: string;
    /** `command`, run on the tree. */
    edit(command: ShapeCommand): UDocCommand;
    /** `selection`, a selection in the tree, as the editor holds one: in what holds it, level by level. */
    select(selection: ShapeSelection): UDocSelection;
}

/** A text a path reaches, and for a shape without text yet, the command giving it some. */
export interface PathText extends TextAt {
    /** `command`, run on the shape to give it text, where it has none yet. */
    readonly add?: ((command: TextCommand) => UDocCommand) | undefined;
    /** Where it's a table cell's text, the cell, by which the layout gives its frame. */
    readonly ref?: TableCellRef | undefined;
}

/** A table a path reaches: its grid, and how a table command runs on it. */
export interface PathTable extends TableGrid {
    /** `command`, run on the table. */
    edit(command: TableCommand): UDocCommand;
    /** `selection`, a selection in the table, as the editor holds one: in what holds it, level by level. */
    select(selection: TableSelection): UDocSelection;
}

/**
 * The text step `step` reaches from `text`: a cell of a table in it, or a
 * shape's in a drawing in it. Rejects as {@link cellInText} and
 * {@link drawingInText} do.
 */
export function stepFrom(text: TextAt, step: TextStep, deleting: string): PathText {
    return "table" in step ? cellInText(text, step, deleting) : drawingInText(text, step);
}

/**
 * Table `id` in `text`: a block of it, or a table shape in a drawing in it, as
 * a slide's table pasted into a Word document is. Its grid, and how a command
 * runs on it, where it is. Rejects with a `no_table` `ToolError` for a table
 * it hasn't. `deleting` says how a block's table is deleted whole, for a
 * message; a table shape goes as a shape does.
 */
export function tableInText(text: TextAt, id: string, deleting: string): PathTable {
    for (const { block, start } of text.story ? blocksOf(text.story) : []) {
        if ("table" in block && block.table.table.id === id) {
            const { offset } = start;
            const story = text.story!.id;
            return {
                ...gridOf(block.table.table, `table ${id}`, deleting),
                edit: (command) => text.edit({ editTable: { offset, command } }),
                select: (table) => text.select({ table: { story, offset, table } }),
            };
        }
    }
    for (const placed of text.story ? drawingsOf(text.story) : []) {
        const { root } = placed.drawing.tree;
        const held = shapeIdOf(root) === id || ("group" in root && findShape(root.group, id) !== undefined);
        if (held) return tableInTree(drawingTree(text, placed), id, DELETING_TABLE_SHAPE);
    }
    throw new ToolError("no_table", `${capital(text.name)} has no table with the id ${id}.`);
}

/** How a table shape is deleted whole, for a message: as its shape. */
const DELETING_TABLE_SHAPE = "delete_shapes deletes the table";

/**
 * The text of cell `row`, `column` of table `table` in `text`. Rejects as
 * {@link tableInText} does, and with a `no_cell` `ToolError` for a cell the
 * table hasn't.
 */
export function cellInText(text: TextAt, { table, row, column }: CellStep, deleting: string): PathText {
    return cellOf(tableInText(text, table, deleting), row, column);
}

/**
 * The text of shape `shape` in drawing `drawing` in `text`. Rejects with a
 * `no_drawing` `ToolError` for a drawing it hasn't, and as
 * {@link shapeTextIn} does.
 */
export function drawingInText(text: TextAt, { drawing, shape }: DrawingStep): PathText {
    return shapeTextIn(treeInText(text, drawing), shape);
}

/** The shape tree of drawing `drawing` in `text`. Rejects with a `no_drawing` `ToolError` for a drawing it hasn't. */
export function treeInText(text: TextAt, drawing: string): TreeAt {
    const found = text.story && drawingsOf(text.story).find((candidate) => candidate.drawing.id === drawing);
    if (!found) throw new ToolError("no_drawing", `${capital(text.name)} has no drawing with the id ${drawing}.`);
    return drawingTree(text, found);
}

/** The shape tree of `placed`, a drawing in `text`: how a shape command runs on it, where it is. */
function drawingTree(text: TextAt, { drawing, offset }: ReturnType<typeof drawingsOf>[number]): TreeAt {
    // A drawing is found in the text's story, which it has.
    const story = text.story!.id;
    return {
        tree: drawing.tree,
        name: `drawing ${drawing.id}`,
        edit: (command) => text.edit({ editDrawing: { offset, command: { editShape: { command } } } }),
        select: (shape) => text.select({ drawing: { story, offset, shape } }),
    };
}

/**
 * Shape `id`'s text in `tree`, a group's shape too, and for one without text
 * yet, the command giving it some. Rejects with a `no_shape` `ToolError` for a
 * shape it hasn't, and a `no_text` one for a shape that holds no text: a
 * table's is in its cells, which a cell's step reaches.
 */
export function shapeTextIn(tree: TreeAt, id: string): PathText {
    const node = shapeNodeIn(tree, id);
    if ("graphicFrame" in node && "table" in node.graphicFrame.graphic) {
        throw new ToolError(
            "no_text",
            `Shape ${id} is a table, whose text is in its cells: give \`{ table, row, column }\` in place of ` +
                "`{ shape }`, the table's id as `table`.",
        );
    }
    if (!("shape" in node)) throw new ToolError("no_text", `Shape ${id} ${textless(node)}`);
    const story = bodyStory(node.shape.textBody);
    return {
        story,
        name: `shape ${id}'s text`,
        edit: (command) => tree.edit({ editShapeText: { id, command } }),
        select: (text) => tree.select({ shapeText: [id, text] }),
        ...(story ? {} : { add: (command: TextCommand) => tree.edit({ createShapeText: { id, command } }) }),
    };
}

/**
 * The table shape `id` in `tree` holds. Rejects with a `no_shape` `ToolError`
 * for a shape it hasn't, and a `no_table` one for a shape that isn't a table.
 * `deleting` says how the table is deleted whole, for a message.
 */
export function tableInTree(tree: TreeAt, id: string, deleting: string): PathTable {
    const node = shapeNodeIn(tree, id);
    if (!("graphicFrame" in node) || !("table" in node.graphicFrame.graphic)) {
        throw new ToolError("no_table", `Shape ${id} isn't a table: a table's cells are a table shape's.`);
    }
    return {
        ...gridOf(node.graphicFrame.graphic.table, `table ${id}`, deleting),
        edit: (command) => tree.edit({ editShapeTable: { id, command } }),
        select: (table) => tree.select({ shapeTable: [id, table] }),
    };
}

/** The text of cell `row`, `column` of table shape `table` in `tree`. Rejects as {@link tableInTree} does, and `no_cell`. */
export function cellInTree(tree: TreeAt, { table, row, column }: CellStep, deleting: string): PathText {
    return cellOf(tableInTree(tree, table, deleting), row, column);
}

/** The node of shape `id` in `tree`, a group's shape too. Rejects with a `no_shape` `ToolError` for one it hasn't. */
export function shapeNodeIn(tree: TreeAt, id: string): ShapeNode {
    const root = tree.tree?.root;
    const node = !root
        ? undefined
        : shapeIdOf(root) === id
          ? root
          : "group" in root
            ? findShape(root.group, id)?.node
            : undefined;
    if (!node) throw new ToolError("no_shape", `${capital(tree.name)} has no shape with the id ${id}.`);
    return node;
}

/** Cell `row`, `column` of `table`'s text, and how a text command runs on it. Rejects with a `no_cell` `ToolError`. */
function cellOf(table: PathTable, row: number, column: number): PathText {
    const [{ ref, story }] = cellsAt(table, row, column) as [ReturnType<typeof cellsAt>[number]];
    return {
        story,
        name: `cell ${row}, ${column} of ${table.name}`,
        edit: (command) => table.edit({ editCellText: { cell: ref, command } }),
        select: (text) => table.select({ cellText: { table: table.table.id, cell: ref, text } }),
        ref,
    };
}

/**
 * The steps from `story` to the text `selection` selects in it, and the range
 * it runs between: a range of `story` itself, or of a cell's text, or of a
 * shape's in a drawing, as deep as it goes. Undefined for cells or shapes
 * selected whole, and for what's gone.
 */
export function stepsInText(
    story: TextStory,
    selection: TextSelection,
): { steps: TextStep[]; range: Range } | undefined {
    if ("range" in selection) return { steps: [], range: ordered(selection.range.anchor, selection.range.focus) };
    if ("table" in selection) {
        const { offset, table } = selection.table;
        const block = blocksOf(story).find(({ start }) => start.offset === offset)?.block;
        if (!block || !("table" in block) || !("cellText" in table)) return undefined;
        const grid = gridOf(block.table.table, "", "");
        const at = cellNumbers(grid, table.cellText.cell);
        const cell = at && grid.rows[at.row - 1]?.cells[at.column - 1];
        const inner = cell && stepsInText(cell, table.cellText.text);
        return at && inner && { steps: [{ table: block.table.table.id, ...at }, ...inner.steps], range: inner.range };
    }
    const { offset, shape } = selection.drawing;
    const found = drawingsOf(story).find((candidate) => candidate.offset === offset)?.drawing;
    if (!found || !("shapeText" in shape)) return undefined;
    const [id, text] = shape.shapeText;
    const inside = Array.from(shapesIn(found.tree)).find((candidate) => candidate.id === id);
    const insideStory = bodyStory(inside?.textBody);
    const inner = insideStory && stepsInText(insideStory, text);
    return inner && { steps: [{ drawing: found.id, shape: id }, ...inner.steps], range: inner.range };
}

/**
 * The step from `tree` to the text `selection` selects in it, a shape's or a
 * table cell's, and the range it runs between. Undefined for shapes or cells
 * selected whole, text deeper than that, and what's gone.
 */
export function stepInShapes(
    tree: ShapeTree,
    selection: ShapeSelection,
): { step: ShapeStep | CellStep; range: Range } | undefined {
    const shapes = new Map(Array.from(shapesIn(tree), (shape) => [shape.id, shape]));
    if ("shapeText" in selection) {
        const [id, text] = selection.shapeText;
        if (!shapes.has(id) || !("range" in text)) return undefined;
        return { step: { shape: id }, range: ordered(text.range.anchor, text.range.focus) };
    }
    if (!("shapeTable" in selection)) return undefined;
    const [id, table] = selection.shapeTable;
    const graphic = shapes.get(id)?.graphic;
    if (!graphic || !("table" in graphic) || !("cellText" in table) || !("range" in table.cellText.text)) {
        return undefined;
    }
    const at = cellNumbers(gridOf(graphic.table, "", ""), table.cellText.cell);
    const { anchor, focus } = table.cellText.text.range;
    return at && { step: { table: id, ...at }, range: ordered(anchor, focus) };
}
