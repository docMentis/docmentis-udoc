import type {
    Affine,
    GridPatternType,
    PaintPresetPattern,
    PaintSRgbColor,
    ResolvedCellProperties,
    ResolvedGridBorderProperties,
    ResolvedGridFill,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { concat, lifted } from "../../box.ts";
import { ToolError } from "../../error.ts";
import { fillRead, fromOf, percent } from "../../paint.ts";
import { settled, substitutionsOf, substitutionsOutput } from "../../settle.ts";
import { type ToolContext, defineTool } from "../../tool.ts";
import { type Area, LAST_COLUMN, addressOf, areaOf, columnName, inUse, onSheet, rangeOf } from "./a1.ts";
import { mergesIn, worksheetNamed } from "./read-sheet-cells.ts";

/** The most cells one call looks through, so it answers soon and short: the rest are `next`'s. */
const CELLS = 5_000;

/** Past any offset a cell's text has. */
const END = 0xffff_ffff;

/** How far, in points, a cell's text may run past where it shows before it reads as cut off: a hairline's. */
const HAIR = 0.5;

/** A color as a read gives it: `#RRGGBB`. */
const color = z.string().describe("`#RRGGBB`.");

/** A border edge as a read gives it. */
const edge = z
    .object({
        style: z.string().describe("Its line: `thin`, `medium`, `thick`, `dashed`, `dotted`, `double` and so on."),
        color,
    })
    .optional();

/** A format, as the cells that take it draw with it. */
const formatOutput = z.object({
    cells: z
        .array(z.string())
        .describe("The cells that draw with it, as A1 ranges, such as `A1:F1` or `B3`, row by row."),
    numberFormat: z
        .string()
        .describe("The number format its values show through, its code as written: `General`, `0.00%`, `m/d/yyyy`."),
    font: z.object({
        name: z.string().describe("The font's name."),
        size: z.number().describe("Its size, in points."),
        bold: z.boolean(),
        italic: z.boolean(),
        strike: z.boolean().describe("Struck through, or not."),
        underline: z.string().describe("`none`, `single`, `double`, `singleAccounting` or `doubleAccounting`."),
        verticalAlign: z.string().describe("`baseline`, `superscript` or `subscript`."),
        color,
    }),
    fill: fillRead,
    borders: z
        .object({ left: edge, right: edge, top: edge, bottom: edge, diagonalUp: edge, diagonalDown: edge })
        .optional()
        .describe("Each edge drawn, with its line and color. Absent for none."),
    alignment: z.object({
        horizontal: z
            .string()
            .describe(
                "`general`, text to the left and numbers to the right, or `left`, `center`, `right`, `fill`, " +
                    "`justify`, `centerContinuous` or `distributed`.",
            ),
        vertical: z.string().describe("`top`, `center`, `bottom`, `justify` or `distributed`."),
        wrapText: z.boolean().describe("Its text wraps at the column's width, or runs on in one line."),
        shrinkToFit: z.boolean().describe("A line too wide for its cell shrinks to fit, where it doesn't wrap."),
        indent: z.int().describe("Its indent, in steps of three spaces of the Normal style's font."),
        textRotation: z
            .int()
            .describe("How its text turns: 0 to 90 degrees up, 91 to 180 that less 90 down, 255 stacked."),
    }),
});

/** A cell's format, as a read gives it, without the cells that take it. */
type FormatRead = Omit<z.infer<typeof formatOutput>, "cells">;

/** A cell's text as its column shows it, where read_sheet_cells' text doesn't say it. */
interface ShownRead {
    shown?: string;
    lines?: number;
    spills?: string;
    cut?: true;
}

/** How a range of cells look, as read_sheet_cell_properties reads them, and as patch_sheet_cell_properties gives back. */
export const cellPropertiesOutput = z.object({
    sheet: z.string().describe("The sheet's name."),
    range: z
        .string()
        .optional()
        .describe("The cells looked through. Absent for whole columns or rows of a sheet with no cells in use."),
    columns: z
        .array(
            z.object({
                columns: z.string().describe("A run of columns alike, such as `A:C` or `D:D`."),
                width: z.number().describe("Each one's width, in points: 0 for a hidden one."),
            }),
        )
        .describe("The columns' widths, in order."),
    rows: z
        .array(
            z.object({
                rows: z.string().describe("A run of rows alike, such as `1:1` or `2:40`."),
                height: z.number().describe("Each one's height, in points: 0 for a hidden one."),
            }),
        )
        .describe("The rows' heights, in order."),
    formats: z.array(formatOutput).describe("Each format the cells draw with, once, in the order they're met."),
    text: z
        .record(
            z.string(),
            z.object({
                shown: z
                    .string()
                    .optional()
                    .describe("What it shows where its column's width makes it other than read_sheet_cells gives it."),
                lines: z
                    .int()
                    .min(2)
                    .optional()
                    .describe(
                        "How many lines it wraps onto, where it's more than one: the row's height shows how many show.",
                    ),
                spills: z
                    .string()
                    .optional()
                    .describe("The cells it runs across, its own among them, such as `B3:E3`, where it does."),
                cut: z
                    .literal(true)
                    .optional()
                    .describe(
                        "Its text runs past its left or right side, where it can't run on, and is cut off there.",
                    ),
            }),
        )
        .optional()
        .describe(
            "Where a cell's text shows otherwise than read_sheet_cells gives it, by its A1 address: in another " +
                "form, running into the cells beside it, cut off at its side, or wrapped. Absent for none.",
        ),
    merged: z
        .array(z.string())
        .optional()
        .describe("The merged areas among the cells, such as `A1:C1`: the first cell shows. Absent for none."),
    next: z
        .string()
        .optional()
        .describe("The rest of the range, where this stopped short: read it as `range`. Absent for none."),
    substitutions: substitutionsOutput,
});

/** Reads how a range of a sheet's cells look: each cell's format in effect, the columns' widths, the rows' heights. */
export const spreadsheetReadSheetCellProperties = defineTool({
    name: "read_sheet_cell_properties",
    description:
        "Reads how a range of a sheet's cells look, as the sheet draws them: each cell's number format, font, " +
        "fill, borders and alignment in effect, the cell's own with a table's style and any true conditional " +
        "format laid on it, each format given once with the cells that draw with it; each column's width and " +
        "each row's height, in points; and where a cell's text shows otherwise than read_sheet_cells gives it: in " +
        "another form, `####` or `1.2E+07`, as its column's width makes it, running into the empty cells beside " +
        "it, cut off at its side, or wrapped onto more lines than one. Give the sheet by name and the range in A1, " +
        "as read_sheet_cells takes it; without a range it " +
        `reads the used range. It looks through ${CELLS.toLocaleString("en-US")} cells a call, and \`next\` ` +
        "says where to go on. It doesn't say which of a format comes from a table's style or a conditional " +
        "format. It waits for the fonts the cells ask for, and says which fonts aren't here.",
    input: z.strictObject({
        sheet: z.string().describe("The sheet's name, as get_structure gives it."),
        range: z
            .string()
            .optional()
            .describe(
                "The cells to read, in A1 without the sheet: `B3:F40`, a cell, `B3`, whole columns, `A:C`, or " +
                    "whole rows, `3:10`, read as far as the sheet's used range reaches. Absent for the used range.",
            ),
    }),
    output: cellPropertiesOutput,
    errors: ["no_sheet", "bad_range", "no_cells", "layout_not_ready"],
    readOnly: true,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet: name, range }, context) => {
        const id = worksheetNamed(session, name);
        const given = range === undefined ? undefined : areaOf(range);
        if (range !== undefined && !given) {
            throw new ToolError(
                "bad_range",
                `\`${range}\` isn't a range of a sheet in A1: give \`B3:F40\`, \`B3\`, \`A:C\` or \`3:10\`, ` +
                    "without the sheet's name.",
            );
        }
        return await cellPropertiesRead(session, context, name, id, given);
    },
});

/**
 * How the cells `given` names on worksheet `id`, named `name`, look, as
 * read_sheet_cell_properties reads them: as far as its used range reaches, the
 * used range for none given, once the fonts they ask for are in. `edited`,
 * for an edit's answer, says the edit is made where the fonts don't come.
 */
export async function cellPropertiesRead(
    session: WasmSession,
    context: ToolContext,
    name: string,
    id: string,
    given: Area | undefined,
    edited?: { reads: string },
): Promise<Omit<z.infer<typeof cellPropertiesOutput>, "version">> {
    const plane = planeOf(session, id);
    const used = areaOf(session.spreadsheet.model.sheet(id).usedRange() ?? "");
    const area = given ? inUse(given, used) : used;
    if (!area) return { sheet: name, columns: [], rows: [], formats: [], ...substitutionsOf(session) };
    const width = area.right - area.left + 1;
    const rows = Math.max(1, Math.floor(CELLS / width));
    const read: Area = { ...area, bottom: Math.min(area.bottom, area.top + rows - 1) };
    const properties = await settled(context, () => propertiesOf(session, plane, name, read, edited), edited);
    const merged = mergesIn(session, id, read);
    return {
        sheet: name,
        range: rangeOf(read),
        ...properties,
        ...(merged.length > 0 ? { merged } : {}),
        ...(read.bottom < area.bottom ? { next: rangeOf({ ...area, top: read.bottom + 1 }) } : {}),
        ...substitutionsOf(session),
    };
}

/**
 * The cells of `area` on sheet `name`, the sheet on `plane`, as its grid
 * composes them: the widths of its columns and the heights of its rows, the
 * formats its cells draw with, and where a cell's text shows otherwise than
 * its value as displayed. `edited`, for an edit's answer, says the edit is
 * made where the sheet isn't laid out.
 */
function propertiesOf(session: WasmSession, plane: number, name: string, area: Area, edited?: { reads: string }) {
    const { columns, rows } = tracksOf(session, plane, area, edited);
    const { grid } = session.spreadsheet.layout.plane(plane);
    const columnAt = (column: number) => grid.columns.offset(column - 1);

    const formats: FormatRead[] = [];
    const keys = new Map<string, number>();
    // Each cell's format, by its index in `formats`, a row of them a row.
    const drawn: number[][] = [];
    const content = session.spreadsheet.cellContent(onSheet(name, rangeOf(area)));
    const text: Record<string, ShownRead> = {};
    for (let row = area.top; row <= area.bottom; row++) {
        const indices: number[] = [];
        for (let column = area.left; column <= area.right; column++) {
            const address = addressOf({ row, column });
            const resolved = grid.resolvedCellProperties(address);
            const format = resolved ? formatRead(resolved) : undefined;
            const key = JSON.stringify(format ?? null);
            let index = keys.get(key);
            if (index === undefined && format) {
                index = formats.length;
                keys.set(key, index);
                formats.push(format);
            }
            indices.push(index ?? -1);
            // A cell that displays nothing draws no text.
            const displayed = content[row - area.top]?.[column - area.left]?.text ?? "";
            const shown = displayed === "" ? undefined : shownOf(grid, address, displayed, columnAt);
            if (shown) text[address] = shown;
        }
        drawn.push(indices);
    }
    const cells = cellsOf(drawn, area);
    return {
        columns,
        rows,
        formats: formats.map((format, index) => ({ cells: cells[index] ?? [], ...format })),
        ...(Object.keys(text).length > 0 ? { text } : {}),
    };
}

/**
 * The widths of the columns of `area` and the heights of its rows, of the
 * sheet on `plane`, as its grid composes them, each a run of those alike.
 * Rejects with a `layout_not_ready` `ToolError` where the sheet isn't laid
 * out yet, saying the edit is made for `edited`, an edit's answer, and the
 * tool that reads what it changed.
 */
export function tracksOf(
    session: WasmSession,
    plane: number,
    area: Area,
    edited?: { reads: string },
): Pick<z.infer<typeof cellPropertiesOutput>, "columns" | "rows"> {
    const layout = session.spreadsheet.layout.plane(plane);
    layout.update({ rows: { start: area.top - 1, limit: area.bottom - 1 } });
    const { grid } = layout;
    const columnAt = (column: number) => grid.columns.offset(column - 1);
    const rowAt = (row: number) => grid.rows.offset(row - 1);
    if (columnAt(area.left) === undefined) {
        throw new ToolError(
            "layout_not_ready",
            edited
                ? "The edit is made, but the sheet isn't laid out yet. Don't make it again: read what it changed " +
                      `with ${edited.reads} in a moment.`
                : "The sheet isn't laid out yet. Call it again in a moment.",
        );
    }
    const sizes = (from: number, to: number, at: (index: number) => number | undefined) =>
        Array.from({ length: to - from + 1 }, (_, index) =>
            round((at(from + index + 1) ?? 0) - (at(from + index) ?? 0)),
        );
    const columns = runs(sizes(area.left, area.right, columnAt), area.left).map(({ from, to, value }) => ({
        columns: `${columnName(from)}:${columnName(to)}`,
        width: value,
    }));
    const rows = runs(sizes(area.top, area.bottom, rowAt), area.top).map(({ from, to, value }) => ({
        rows: `${from}:${to}`,
        height: value,
    }));
    return { columns, rows };
}

/** The plane worksheet `id` is laid out on: its place in the workbook's sheets. */
export function planeOf(session: WasmSession, id: string): number {
    return session.spreadsheet.model.root.sheetList().sheets.findIndex((sheet) => sheet.id === id);
}

/** The grid of a sheet's layout, as the reads take it. */
type Grid = ReturnType<WasmSession["spreadsheet"]["layout"]["plane"]>["grid"];

/**
 * Where the text of the cell at `address` shows otherwise than `displayed`,
 * its value as displayed, as `grid` composes it: in another form, running
 * into the cells beside it, past its side where it can't, cut off there, or
 * wrapped onto lines. None where it shows as displayed, or shows nothing.
 * `columnAt` gives where a column, counting from 1, starts.
 */
function shownOf(
    grid: Grid,
    address: string,
    displayed: string,
    columnAt: (column: number) => number | undefined,
): ShownRead | undefined {
    const cell = grid.cell(address);
    const frame = cell.frame();
    const span = cell.span();
    if (!frame || !span) return undefined;
    const [visible] = span;
    const read: ShownRead = {};
    const drawn = cell.text.frame.glyphRunTexts().join("");
    if (squeezed(drawn) !== squeezed(displayed) && drawn !== "") read.shown = drawn;
    if (visible.x0 < frame.x0 - HAIR || visible.x1 > frame.x1 + HAIR) {
        const row = Number(/\d+$/u.exec(address)![0]);
        const first = columnOf(visible.x0 + HAIR, columnAt);
        const last = columnOf(visible.x1 - HAIR, columnAt);
        read.spills = rangeOf({ top: row, bottom: row, left: first, right: last });
    }
    const placement = cell.textPlacement();
    const inner = cell.text.frame.transform();
    const rects = cell.text.frame.selectionRectsOnLines(0, END);
    const lines = new Set(rects.flatMap(([line]) => line ?? [])).size;
    if (lines > 1) read.lines = lines;
    if (placement && inner) {
        // A line's box runs from its first pen to its last across, and takes
        // its leading down: only across is it clipped where its glyphs stop.
        const onto: Affine = concat(placement, inner);
        const across = rects.map(([, rect]) => lifted(rect, onto));
        if (across.some((line) => line.x0 < visible.x0 - HAIR || line.x1 > visible.x1 + HAIR)) read.cut = true;
    }
    return Object.keys(read).length > 0 ? read : undefined;
}

/** The column, counting from 1, whose span holds `x`, `columnAt` giving where each starts. */
function columnOf(x: number, columnAt: (column: number) => number | undefined): number {
    let column = 1;
    while (column < LAST_COLUMN && (columnAt(column + 1) ?? Infinity) <= x) column++;
    return column;
}

/** `text` without its spaces and line breaks, which wrapping and spilling move about. */
function squeezed(text: string): string {
    return text.replace(/\s+/gu, "");
}

/** `value`, to a hundredth of a point. */
function round(value: number): number {
    return Math.round(value * 100) / 100;
}

/** `values`, the first at `start`, as runs of the same value, each from and to where it runs. */
function runs(values: number[], start: number): { from: number; to: number; value: number }[] {
    const found: { from: number; to: number; value: number }[] = [];
    values.forEach((value, index) => {
        const last = found[found.length - 1];
        if (last && last.value === value) last.to = start + index;
        else found.push({ from: start + index, to: start + index, value });
    });
    return found;
}

/**
 * The cells that draw with each format, by its index in `grid`, a row of
 * `area` a row: each as A1 ranges, a run of a row's cells alike and the rows
 * below that run alike over the same columns taken as one block.
 */
function cellsOf(grid: number[][], area: Area): string[][] {
    interface Block {
        index: number;
        left: number;
        right: number;
        top: number;
        bottom: number;
    }
    const done: Block[] = [];
    let open: Block[] = [];
    grid.forEach((indices, offset) => {
        const row = area.top + offset;
        const spans: Block[] = [];
        indices.forEach((index, at) => {
            const column = area.left + at;
            const last = spans[spans.length - 1];
            if (last && last.index === index) last.right = column;
            else spans.push({ index, left: column, right: column, top: row, bottom: row });
        });
        const next: Block[] = [];
        for (const span of spans) {
            const above = open.find(
                (block) => block.index === span.index && block.left === span.left && block.right === span.right,
            );
            if (above) {
                above.bottom = row;
                next.push(above);
            } else next.push(span);
        }
        for (const block of open) if (!next.includes(block)) done.push(block);
        open = next;
    });
    done.push(...open);
    done.sort((a, b) => a.top - b.top || a.left - b.left);
    const cells: string[][] = [];
    for (const block of done) {
        if (block.index < 0) continue;
        (cells[block.index] ??= []).push(rangeOf(block));
    }
    return cells;
}

/** A cell's resolved format, as a read gives it. */
function formatRead({ numberFormat, font, fill, border, alignment }: ResolvedCellProperties): FormatRead {
    const edgeRead = ({ style, color }: ResolvedGridBorderProperties) =>
        style === "none" ? undefined : { style, color: hex(color) };
    const edges = {
        left: edgeRead(border.left),
        right: edgeRead(border.right),
        top: edgeRead(border.top),
        bottom: edgeRead(border.bottom),
        diagonalUp: border.diagonalUp ? edgeRead(border.diagonal) : undefined,
        diagonalDown: border.diagonalDown ? edgeRead(border.diagonal) : undefined,
    };
    const drawn = Object.fromEntries(Object.entries(edges).filter(([, edge]) => edge !== undefined));
    return {
        numberFormat,
        font: {
            name: font.name,
            size: font.size,
            bold: font.bold,
            italic: font.italic,
            strike: font.strike,
            underline: font.underline,
            verticalAlign: font.verticalAlign,
            color: hex(font.color),
        },
        fill: fillOf(fill),
        ...(Object.keys(drawn).length > 0 ? { borders: drawn } : {}),
        alignment: {
            horizontal: alignment.horizontal,
            vertical: alignment.vertical,
            wrapText: alignment.wrapText,
            shrinkToFit: alignment.shrinkToFit,
            indent: alignment.indent,
            textRotation: alignment.textRotation,
        },
    };
}

/**
 * Excel's patterns, each by the DrawingML preset a fill names it with: the
 * one tiling the same 8×8 bitmap, `darkGray`'s and `lightTrellis`'s shifted
 * a pixel or three.
 */
export const PRESETS: Partial<Record<GridPatternType, PaintPresetPattern>> = {
    darkGray: "pct70",
    mediumGray: "pct50",
    lightGray: "pct25",
    gray125: "pct20",
    gray0625: "pct10",
    darkHorizontal: "darkHorizontal",
    darkVertical: "darkVertical",
    darkDown: "darkDownwardDiagonal",
    darkUp: "darkUpwardDiagonal",
    darkGrid: "smallCheckerBoard",
    darkTrellis: "trellis",
    lightHorizontal: "lightHorizontal",
    lightVertical: "lightVertical",
    lightDown: "lightDownwardDiagonal",
    lightUp: "lightUpwardDiagonal",
    lightGrid: "smallGrid",
    lightTrellis: "pct30",
};

/** A resolved fill, as a read gives it: as a patch takes it, where it can be said so. */
function fillOf(fill: ResolvedGridFill): FormatRead["fill"] {
    if (fill === "none") return "none";
    if ("solid" in fill) return hex(fill.solid);
    if ("pattern" in fill) {
        const { pattern, foreground, background } = fill.pattern;
        const preset = PRESETS[pattern];
        return preset
            ? { pattern: { pattern: preset, color: hex(foreground), background: hex(background) } }
            : "pattern";
    }
    const { kind, degree, left, top, right, bottom, stops } = fill.gradient;
    const read = stops.map(([position, color]) => ({ color: hex(color), position: percent(position) }));
    if (kind === "linear") return { gradient: { type: "linear", angle: degree, stops: read } };
    // Excel's edges close on the point a gradient spreads from as DrawingML's inset rectangle does.
    const from = fromOf({ left, top, right: 1 - right, bottom: 1 - bottom });
    return from ? { gradient: { type: "rectangular", from, stops: read } } : "gradient";
}

/** `color` as `#RRGGBB`. */
function hex({ r, g, b }: PaintSRgbColor): string {
    return `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}
