import type {
    Table,
    TextCommand,
    TextStory,
    UDocCommand,
    WasmSession,
    WordprocessingSelection,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type Range, type TextAt, ordered } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { cellNumbers, cellsAt, gridOf } from "../../table.ts";
import { blocksOf, drawingsOf } from "../../text.ts";

/**
 * Where a text is in a Word document: a section's body, a cell of a table in
 * it, by its row and column, or a text box drawn in it.
 */
export const sectionAddress = {
    section: z.string().describe("The id of the section the text is in, as read_document gives it."),
    table: z
        .string()
        .optional()
        .describe("A table's id, for a cell's text with `row` and `column`, as read_document gives it."),
    row: z.int().min(1).optional().describe("A table cell's row, counting from 1, as read_document gives the cells."),
    column: z.int().min(1).optional().describe("A table cell's column, counting from 1."),
    drawing: z
        .string()
        .optional()
        .describe("A text box's id, for its text, as read_document gives it among a paragraph's drawings."),
};

/** Where a text is in a Word document, as a tool's input gives it. */
export interface SectionAddress {
    readonly section: string;
    readonly table?: string | undefined;
    readonly row?: number | undefined;
    readonly column?: number | undefined;
    readonly drawing?: string | undefined;
}

/** The story of section `section`'s body. Rejects with a `no_section` `ToolError` for a section there isn't. */
export function sectionStory(session: WasmSession, section: string): TextStory {
    const story = session.wordprocessing.model.root.section(section).story();
    if (!story) {
        throw new ToolError(
            "no_section",
            `The document has no section with the id ${section}: read_document gives them.`,
        );
    }
    return story;
}

/** `command`, run on section body `story`. */
export function sectionEdit(story: TextStory, command: TextCommand): UDocCommand {
    return { wordprocessing: { editSectionText: { story: story.id, command } } };
}

/**
 * The text `address` names. Rejects with a `no_section` `ToolError` for a
 * section there isn't, `no_table` for a table the section hasn't, `no_cell`
 * for a cell the table hasn't, `no_drawing` for a drawing it hasn't and
 * `no_text` for one that holds no text.
 */
export function sectionTextAt(session: WasmSession, address: SectionAddress): TextAt {
    const { section, table, row, column, drawing } = address;
    const body = sectionStory(session, section);
    if (table !== undefined) {
        const { offset, grid } = tableIn(body, section, table);
        if (row === undefined || column === undefined) {
            throw new ToolError("no_cell", "A cell's text takes both its `row` and its `column`.");
        }
        const [{ ref, story }] = cellsAt(grid, row, column) as [ReturnType<typeof cellsAt>[number]];
        return {
            story,
            name: `cell ${row}, ${column} of table ${table}`,
            edit: (command) =>
                sectionEdit(body, { editTable: { offset, command: { editCellText: { cell: ref, command } } } }),
        };
    }
    if (row !== undefined || column !== undefined) {
        throw new ToolError("no_table", "`row` and `column` are a table cell's: give the table's id as `table`.");
    }
    if (drawing !== undefined) {
        const found = drawingsOf(body).find((candidate) => candidate.drawing.id === drawing);
        if (!found) throw new ToolError("no_drawing", `Section ${section} has no drawing with the id ${drawing}.`);
        const { root } = found.drawing.tree;
        if (!("shape" in root) || !root.shape.textBody) {
            throw new ToolError("no_text", `Drawing ${drawing} has no text: it's a picture or a shape without any.`);
        }
        const { id } = root.shape;
        return {
            story: root.shape.textBody.story,
            name: `text box ${drawing}'s text`,
            edit: (command) =>
                sectionEdit(body, {
                    editDrawing: {
                        offset: found.offset,
                        command: { editShape: { command: { editShapeText: { id, command } } } },
                    },
                }),
        };
    }
    return { story: body, name: `section ${section}'s text`, edit: (command) => sectionEdit(body, command) };
}

/**
 * Table `table` in section body `body`, section `section`: the offset it takes
 * and its grid. Rejects with a `no_table` `ToolError` for a table the body
 * hasn't.
 */
export function tableIn(
    body: TextStory,
    section: string,
    table: string,
): { offset: number; grid: ReturnType<typeof gridOf> } {
    for (const { block, start } of blocksOf(body)) {
        if ("table" in block && block.table.table.id === table) {
            return { offset: start.offset, grid: gridOf(block.table.table, `table ${table}`, deleting) };
        }
    }
    throw new ToolError("no_table", `Section ${section} has no table with the id ${table}: read_document gives them.`);
}

/**
 * Each text in section `section`, whose body is `body`: the body's own, each
 * cell's of each table in it and each text box's, in the order they're in
 * the body, each with its address and the offset in the body it's at.
 */
export function sectionTexts(
    section: string,
    body: TextStory,
): { address: SectionAddress; story: TextStory; at: number }[] {
    const texts: { address: SectionAddress; story: TextStory; at: number }[] = [
        { address: { section }, story: body, at: 0 },
    ];
    for (const { block, start } of blocksOf(body)) {
        if (!("table" in block)) continue;
        const { table } = block.table;
        for (const [r, { cells }] of gridOf(table, "", "").rows.entries()) {
            for (const [c, story] of cells.entries()) {
                texts.push({
                    address: { section, table: table.id, row: r + 1, column: c + 1 },
                    story,
                    at: start.offset,
                });
            }
        }
    }
    for (const { drawing, offset } of drawingsOf(body)) {
        const { root } = drawing.tree;
        if (!("shape" in root) || !root.shape.textBody) continue;
        texts.push({ address: { section, drawing: drawing.id }, story: root.shape.textBody.story, at: offset });
    }
    return texts.sort((a, b) => a.at - b.at);
}

/** How a table is deleted whole, which deleting its last row or column won't do. */
const deleting = "delete_paragraphs deletes the table, as a block of the text";

/**
 * The address of the text `selection` selects, and the range it runs between:
 * a section's body's, a table cell's in it or a text box's. Undefined for
 * cells or a drawing selected whole, a header's or a footer's text, or text
 * across sections.
 */
export function sectionAddressOf(
    session: WasmSession,
    selection: WordprocessingSelection,
): (SectionAddress & Range) | undefined {
    if (selection === "none" || !("sectionText" in selection)) return undefined;
    const { section, selection: text } = selection.sectionText;
    if ("range" in text) return { section, ...ordered(text.range.anchor, text.range.focus) };
    const body = session.wordprocessing.model.root.section(section).story();
    if (!body) return undefined;
    if ("table" in text) {
        const { table } = text.table;
        if (!("cellText" in table) || !("range" in table.cellText.text)) return undefined;
        const found = blocksOf(body).find(({ start }) => start.offset === text.table.offset)?.block;
        const grid = found && "table" in found ? gridOf(found.table.table as Table, "", "") : undefined;
        const cell = grid && cellNumbers(grid, table.cellText.cell);
        const { anchor, focus } = table.cellText.text.range;
        return cell && { section, table: table.cellText.table, ...cell, ...ordered(anchor, focus) };
    }
    const { shape } = text.drawing;
    if (!("shapeText" in shape) || !("range" in shape.shapeText[1])) return undefined;
    const drawing = drawingsOf(body).find(({ offset }) => offset === text.drawing.offset)?.drawing;
    const { anchor, focus } = shape.shapeText[1].range;
    return drawing && { section, drawing: drawing.id, ...ordered(anchor, focus) };
}
