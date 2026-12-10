import type { ShapeSelection, ShapeTree, Table, TableSelection, TextSelection, TextStory } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type PointerGiven, ordered, pointer } from "./address.ts";
import { textTagOf } from "./binding.ts";
import { type AnyShape, shapesIn } from "./shapes.ts";
import { cellNumbers, gridOf, tableSelectionText } from "./table.ts";
import { bindingRangesIn, blocksOf, bodyStory, drawingsOf, readUnits, storyEnd, storyText } from "./text.ts";

/**
 * A selection, as `get_editor_state` tells it: the engine's, level for level,
 * each level named by the ids an editing tool takes, a number or a name beside
 * each for the person's sake, and the innermost level what's selected, with its
 * text. The text, table and shape levels here are the ones the doc types share,
 * as the engine shares those sub-domains.
 */

/** The most characters of selected text given back: enough to see what it is, the rest a read away. */
export const EXCERPT = 300;

/** How a selection's text is cut short, for a description. */
export const excerpt = `at most ${EXCERPT} characters of it, cut short with …`;

/** `text` cut to {@link EXCERPT} characters, an ellipsis saying where. */
export function cut(text: string): string {
    const characters = Array.from(text.trim());
    return characters.length <= EXCERPT ? characters.join("") : `${characters.slice(0, EXCERPT).join("")}…`;
}

/** What's selected in a text, as told. */
export type TextTold =
    | { range: { start: PointerGiven; end: PointerGiven; text: string; bindings?: string[] | undefined } }
    | { table: { table: string; selection: TableTold } }
    | { drawing: { drawing: string; selection: ShapeTold } };

/** A table's cell, by its row and column, counting from 1. */
export interface CellTold {
    row: number;
    column: number;
}

/** What's selected in a table, as told. */
export type TableTold =
    | { cells: { from: CellTold; to: CellTold; text: string } }
    | { cellText: { row: number; column: number; selection: TextTold } };

/** A shape, by its id and its name. */
export interface ShapeNamed {
    id: string;
    name: string;
}

/** What's selected in a shape tree, as told. */
export type ShapeTold =
    | { shapes: ShapeNamed[]; text?: string | undefined }
    | { shapeText: { shape: ShapeNamed; selection: TextTold } }
    | { shapeTable: { shape: ShapeNamed; selection: TableTold } };

const shapeNamed = z.object({
    id: z.string().describe("Its id: a step's `shape`, and one of the shape tools' `shapes`."),
    name: z.string().describe("Its name, such as `Title 1`. Empty for a shape without one."),
});

const row = z.int().min(1).describe("Its row, counting from 1, as a read gives a table's cells.");
const column = z.int().min(1).describe("Its column, counting from 1.");
const cell = z.object({ row, column });

/** What's selected in a text: a range of it, or in a table or a drawing it holds. */
export const textSelection: z.ZodType<TextTold> = z
    .union([
        z.object({
            range: z
                .object({
                    start: pointer.describe("Where it starts, as the editing tools take `start`."),
                    end: pointer.describe("Where it ends, as they take `end`: `start`, for a caret."),
                    text: z
                        .string()
                        .describe(`The text selected, ${excerpt}. Empty for a caret, where what they type goes.`),
                    bindings: z
                        .array(z.string())
                        .optional()
                        .describe(
                            "The binding places it's in, in a template or an instance, each by its tag, " +
                                "outermost first, a choice's option after it, as list_bindings lists them. Absent " +
                                "for none.",
                        ),
                })
                .describe("A range of the text, or a caret in it."),
        }),
        z.object({
            table: z
                .object({
                    table: z.string().describe("The table's id: a cell's step's `table`."),
                    get selection(): z.ZodType<TableTold> {
                        return tableSelection;
                    },
                })
                .describe("A table in the text, and what's selected in it."),
        }),
        z.object({
            drawing: z
                .object({
                    drawing: z.string().describe("The drawing's id: a step's `drawing`, with the `shape` in it."),
                    get selection(): z.ZodType<ShapeTold> {
                        return shapeSelection;
                    },
                })
                .describe("A drawing in the text, such as a text box or a picture, and what's selected in it."),
        }),
    ])
    .meta({ id: "TextSelection", description: "What's selected in a text." });

/** What's selected in a table: a block of its cells, or in one cell's text. */
export const tableSelection: z.ZodType<TableTold> = z
    .union([
        z.object({
            cells: z
                .object({
                    from: cell.describe("The block's top-left cell."),
                    to: cell.describe("Its bottom-right cell: `from`, for one cell."),
                    text: z.string().describe(`Their text, ${excerpt}: a tab between cells and a line between rows.`),
                })
                .describe("A block of cells, whole."),
        }),
        z.object({
            cellText: z
                .object({
                    row,
                    column,
                    get selection(): z.ZodType<TextTold> {
                        return textSelection;
                    },
                })
                .describe("A cell, and what's selected in its text."),
        }),
    ])
    .meta({ id: "TableSelection", description: "What's selected in a table." });

/** What's selected among shapes: shapes whole, or in one shape's text or table. */
export const shapeSelection: z.ZodType<ShapeTold> = z
    .union([
        z.object({
            shapes: z.array(shapeNamed).describe("Shapes, whole."),
            text: z.string().optional().describe(`The text they hold, ${excerpt}. Absent for shapes without text.`),
        }),
        z.object({
            shapeText: z
                .object({
                    shape: shapeNamed,
                    get selection(): z.ZodType<TextTold> {
                        return textSelection;
                    },
                })
                .describe("A shape, and what's selected in its text."),
        }),
        z.object({
            shapeTable: z
                .object({
                    shape: shapeNamed,
                    get selection(): z.ZodType<TableTold> {
                        return tableSelection;
                    },
                })
                .describe("A table, and what's selected in it."),
        }),
    ])
    .meta({ id: "ShapeSelection", description: "What's selected among shapes." });

/** The tags of the binding places in `story` from `start` to `end` is in, outermost first. */
function bindingsAround(story: TextStory, start: number, end: number): string[] {
    return [...bindingRangesIn(story).values()]
        .filter((place) => place.start <= start && end <= place.end)
        .sort((a, b) => a.start - b.start || b.end - a.end)
        .map(({ binding }) => textTagOf(binding));
}

/** A story with no text, as a shape without a text body reads. */
const EMPTY = { id: "", blocks: [] } as unknown as TextStory;

/**
 * What `selection` selects in `story`, told: a range with its text, as a read
 * reads it, or a table or a drawing in the story, by id, with what's selected
 * in it. Undefined where what it names is gone.
 */
export function tellText(story: TextStory, selection: TextSelection): TextTold | undefined {
    if ("range" in selection) {
        const { start, end } = ordered(selection.range.anchor, selection.range.focus);
        // Short of the last paragraph's end, as the engine copies it.
        const text = readUnits(story)
            .slice(start.offset, Math.min(end.offset, storyEnd(story)))
            .join("");
        const bindings = bindingsAround(story, start.offset, end.offset);
        return {
            range: {
                start: given(start),
                end: given(end),
                text: cut(text),
                ...(bindings.length > 0 ? { bindings } : {}),
            },
        };
    }
    if ("table" in selection) {
        const { offset, table } = selection.table;
        const block = blocksOf(story).find(({ start }) => start.offset === offset)?.block;
        if (!block || !("table" in block)) return undefined;
        const told = tellTable(block.table.table, table);
        return told && { table: { table: block.table.table.id, selection: told } };
    }
    const { offset, shape } = selection.drawing;
    const found = drawingsOf(story).find((candidate) => candidate.offset === offset)?.drawing;
    const told = found && tellShape(found.tree, shape);
    return found && told && { drawing: { drawing: found.id, selection: told } };
}

/**
 * What `selection` selects in `table`, told: a block of cells, by its corners,
 * with their text, or a cell, by its row and column, with what's selected in
 * its text. Undefined where a cell it names is gone.
 */
export function tellTable(table: Table, selection: TableSelection): TableTold | undefined {
    const grid = gridOf(table, "", "");
    if ("cells" in selection) {
        const anchor = cellNumbers(grid, selection.cells.anchor);
        const focus = cellNumbers(grid, selection.cells.focus);
        if (!anchor || !focus) return undefined;
        return {
            cells: {
                from: { row: Math.min(anchor.row, focus.row), column: Math.min(anchor.column, focus.column) },
                to: { row: Math.max(anchor.row, focus.row), column: Math.max(anchor.column, focus.column) },
                text: cut(tableSelectionText(table, selection)),
            },
        };
    }
    const at = cellNumbers(grid, selection.cellText.cell);
    const story = at && grid.rows[at.row - 1]?.cells[at.column - 1];
    const told = story && tellText(story, selection.cellText.text);
    return at && told && { cellText: { ...at, selection: told } };
}

/**
 * What `selection` selects in `tree`, told: shapes whole, by id and name, with
 * their text, or a shape, with what's selected in its text or its table.
 * Undefined where none of the shapes it names is there.
 */
export function tellShape(tree: ShapeTree, selection: ShapeSelection): ShapeTold | undefined {
    const shapes = new Map(Array.from(shapesIn(tree), (shape) => [shape.id, shape]));
    if ("shapes" in selection) {
        const found = selection.shapes.flatMap((id) => shapes.get(id) ?? []);
        if (found.length === 0) return undefined;
        const text = cut(
            found
                .flatMap(({ textBody }) => bodyStory(textBody) ?? [])
                .map(storyText)
                .join("\n"),
        );
        return { shapes: found.map(named), ...(text ? { text } : {}) };
    }
    if ("shapeText" in selection) {
        const [id, inside] = selection.shapeText;
        const shape = shapes.get(id);
        // A caret in a shape with no text yet reads as one in an empty text.
        const told = shape && tellText(bodyStory(shape.textBody) ?? EMPTY, inside);
        return shape && told && { shapeText: { shape: named(shape), selection: told } };
    }
    const [id, inside] = selection.shapeTable;
    const shape = shapes.get(id);
    const table = shape?.graphic && "table" in shape.graphic ? shape.graphic.table : undefined;
    const told = table && tellTable(table, inside);
    return shape && told && { shapeTable: { shape: named(shape), selection: told } };
}

/** A shape, by its id and name. */
function named({ id, nonVisual }: AnyShape): ShapeNamed {
    return { id, name: nonVisual.name };
}

/** An engine pointer, as a tool takes it back. */
function given({ offset, markup }: { offset: number; markup?: string }): PointerGiven {
    return markup !== undefined ? { offset, markup } : { offset };
}
