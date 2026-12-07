import type {
    ShapeCommand,
    ShapeContainerRef,
    ShapeGroup,
    ShapeNode,
    ShapeSelection,
    TextCommand,
    UDocCommand,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type Range, type TextAt, ordered } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { findShape } from "../../shapes.ts";
import { cellNumbers, cellsAt, gridOf } from "../../table.ts";
import { textless } from "./shapes.ts";
import { slideNamed } from "./slides.ts";

/**
 * Where a text is in a presentation: a shape's, on a slide or in its speaker
 * notes, or a table cell's, by its row and column.
 */
export const slideAddress = {
    slide: z.string().describe("The id of the slide the text is on, or in the speaker notes of."),
    notes: z.literal(true).optional().describe("Present for text in the slide's speaker notes."),
    shape: z.string().describe("The id of the shape it's in: a table's, for a cell's text."),
    row: z
        .int()
        .min(1)
        .optional()
        .describe("A table cell's row, counting from 1, as read_slides gives the cells. With `column`."),
    column: z.int().min(1).optional().describe("A table cell's column, counting from 1. With `row`."),
};

/** Where a text is in a presentation, as a tool's input gives it. */
export interface SlideAddress {
    readonly slide: string;
    readonly notes?: true | undefined;
    readonly shape: string;
    readonly row?: number | undefined;
    readonly column?: number | undefined;
}

/** A shape's text, or a table cell's, as `slideTextAt` finds it: and for a shape without text, the command giving it some. */
export interface SlideText extends TextAt {
    /** `command`, run on the shape to give it text, where it has none yet. */
    readonly add?: (command: TextCommand) => UDocCommand;
}

/**
 * The text `address` names. Rejects with a `no_slide` `ToolError` for a slide
 * there isn't, `no_shape` for a shape it hasn't, `no_text` for one that holds
 * no text, `no_table` for a cell of a shape that isn't a table, and `no_cell`
 * for a cell it hasn't.
 */
export function slideTextAt(session: WasmSession, address: SlideAddress): SlideText {
    const { slide, notes, shape, row, column } = address;
    const container: ShapeContainerRef = notes ? { notes: slide } : { slide };
    const { node } = shapeIn(session, container, shape);
    const editShape = (command: ShapeCommand): UDocCommand => ({ presentation: { editShape: { container, command } } });
    if (row !== undefined || column !== undefined) {
        const table = tableIn(node, shape);
        if (row === undefined || column === undefined) {
            throw new ToolError("no_cell", "A cell's text takes both its `row` and its `column`.");
        }
        const grid = gridOf(table, `table ${shape}`, "delete_shapes deletes the table");
        const [{ ref, story }] = cellsAt(grid, row, column) as [ReturnType<typeof cellsAt>[number]];
        return {
            story,
            name: `cell ${row}, ${column} of table ${shape}`,
            edit: (command) =>
                editShape({ editShapeTable: { id: shape, command: { editCellText: { cell: ref, command } } } }),
        };
    }
    if ("graphicFrame" in node && "table" in node.graphicFrame.graphic) {
        throw new ToolError(
            "no_text",
            `Shape ${shape} is a table, whose text is in its cells: give the cell's \`row\` and \`column\`.`,
        );
    }
    if (!("shape" in node)) throw new ToolError("no_text", `Shape ${shape} ${textless(node)}`);
    const story = node.shape.textBody?.story;
    return {
        story,
        name: `shape ${shape}'s text`,
        edit: (command) => editShape({ editShapeText: { id: shape, command } }),
        ...(story ? {} : { add: (command: TextCommand) => editShape({ addShapeText: { id: shape, command } }) }),
    };
}

/** The table `node`, shape `id`, holds. Rejects with a `no_table` `ToolError` for one that isn't a table. */
function tableIn(node: ShapeNode, id: string) {
    if (!("graphicFrame" in node) || !("table" in node.graphicFrame.graphic)) {
        throw new ToolError("no_table", `Shape ${id} isn't a table: \`row\` and \`column\` are a table cell's.`);
    }
    return node.graphicFrame.graphic.table;
}

/**
 * The shape `id` in `container`'s shape tree, a slide's or its notes', with
 * the groups it's in. Rejects with a `no_slide` `ToolError` for a slide there
 * isn't, and a `no_shape` one for a shape it hasn't.
 */
export function shapeIn(
    session: WasmSession,
    container: ShapeContainerRef,
    id: string,
): { node: ShapeNode; groups: ShapeGroup[] } {
    const slide = "notes" in container ? container.notes : container.slide;
    slideNamed(session, slide);
    const tree = session.presentation.model.shapeTree(container).dump();
    const found = tree && "group" in tree.root ? findShape(tree.root.group, id) : undefined;
    if (!found) {
        const where = "notes" in container ? `Slide ${slide}'s speaker notes have` : `Slide ${slide} has`;
        throw new ToolError("no_shape", `${where} no shape with the id ${id}.`);
    }
    return found;
}

/**
 * The address of the text `selection` selects in `container`, a slide's or its
 * notes' shape tree, and the range it runs between: a shape's text or a table
 * cell's. Undefined for a selection of shapes or cells whole, or of what's no
 * longer there.
 */
export function slideAddressOf(
    session: WasmSession,
    container: ShapeContainerRef,
    selection: ShapeSelection,
): (SlideAddress & Range) | undefined {
    const at = "notes" in container ? { slide: container.notes, notes: true as const } : { slide: container.slide };
    if ("shapeText" in selection) {
        const [shape, text] = selection.shapeText;
        return "range" in text ? { ...at, shape, ...ordered(text.range.anchor, text.range.focus) } : undefined;
    }
    if (!("shapeTable" in selection)) return undefined;
    const [shape, table] = selection.shapeTable;
    if (!("cellText" in table) || !("range" in table.cellText.text)) return undefined;
    const tree = session.presentation.model.shapeTree(container).dump();
    const root: ShapeGroup | undefined = tree && "group" in tree.root ? tree.root.group : undefined;
    const node = root && findShape(root, shape)?.node;
    if (!node || !("graphicFrame" in node) || !("table" in node.graphicFrame.graphic)) return undefined;
    const cell = cellNumbers(gridOf(node.graphicFrame.graphic.table, "", ""), table.cellText.cell);
    const { anchor, focus } = table.cellText.text.range;
    return cell && { ...at, shape, ...cell, ...ordered(anchor, focus) };
}
