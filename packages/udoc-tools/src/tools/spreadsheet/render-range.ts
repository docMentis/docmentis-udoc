import type { WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { png, pngOutput } from "../../image.ts";
import { LIMIT, MOST_SCALE, SIZES, pagePicture, size } from "../../render.ts";
import { settled, substitutionsOf, substitutionsOutput } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import { type Area, LAST_COLUMN, LAST_ROW, areaOf, onSheet, rangeOf, sheetNamed } from "./a1.ts";

/** A range of a sheet's cells, as it looks. */
export const spreadsheetRenderRange = defineTool({
    name: "render_range",
    description:
        "Renders a range of a sheet's cells as a picture, as the sheet shows it, to see what read_cells can't " +
        "say: the cells' fills, borders and fonts, whether text fits its column, and the charts, pictures and " +
        "shapes over them. Give the sheet by name and the range in A1, as read_cells takes it; without a range it " +
        `renders the used range. A picture at the \`standard\` size is ${SIZES.standard} pixels on its long side, ` +
        `a \`thumbnail\` ${SIZES.thumbnail}, and at most ${MOST_SCALE} pixels to a point, so a large range draws ` +
        "small: render a part of it to read its text. A sheet in Page Layout view draws the range on each " +
        `printed page it reaches, a picture a page, at most ${LIMIT}. A chartsheet renders whole, without a ` +
        "range. Hidden rows and columns don't show, and the column letters and row numbers aren't drawn. It " +
        "waits for the fonts and pictures the cells ask for, and says which fonts aren't here.",
    input: z.strictObject({
        sheet: z.string().describe("The sheet's name, as get_structure gives it."),
        range: z
            .string()
            .optional()
            .describe(
                "The cells to render, in A1 without the sheet: `B3:F40`, a cell, `B3`, whole columns, `A:C`, or " +
                    "whole rows, `3:10`, rendered as far as the sheet's used range reaches. Absent for the used " +
                    "range.",
            ),
        size,
    }),
    output: z.object({
        sheet: z.string().describe("The sheet's name."),
        range: z
            .string()
            .optional()
            .describe(
                "The cells rendered: those asked for, grown to hold whole the merged cells they meet. Absent for " +
                    "a chartsheet, or for whole columns or rows of a sheet with no cells in use.",
            ),
        pictures: z
            .array(
                z.object({
                    page: z
                        .int()
                        .min(1)
                        .optional()
                        .describe(
                            "The printed page it's on, counting from 1, where the sheet shows in Page Layout view. " +
                                "Absent in Normal view.",
                        ),
                    image: pngOutput,
                }),
            )
            .describe(
                "The range as it shows: one picture in Normal view, and in Page Layout view one for each printed " +
                    "page it reaches. None where nothing is rendered.",
            ),
        more: z
            .int()
            .min(1)
            .optional()
            .describe(
                `How many printed pages the range reaches past the ${LIMIT} rendered: render a smaller range to ` +
                    "see them. Absent for none.",
            ),
        substitutions: substitutionsOutput,
    }),
    errors: ["no_sheet", "bad_range", "no_cells", "layout_not_ready"],
    readOnly: true,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet: name, range, size: asked }, context) => {
        const id = sheetNamed(session, name);
        const plane = session.spreadsheet.model.root.sheetList().sheets.findIndex((sheet) => sheet.id === id);
        const sheet = session.spreadsheet.model.sheet(id);
        if (!sheet.cellRef("A1")) {
            if (range !== undefined) {
                throw new ToolError(
                    "no_cells",
                    `Sheet \`${name}\` is a chartsheet, a chart alone: it has no cells. Render it without a range.`,
                );
            }
            const image = await settled(context, () => pagePicture(session, plane, 0, SIZES[asked]));
            return { sheet: name, pictures: [{ image }], ...substitutionsOf(session) };
        }
        const given = range === undefined ? undefined : areaOf(range);
        if (range !== undefined && !given) {
            throw new ToolError(
                "bad_range",
                `\`${range}\` isn't a range of a sheet in A1: give \`B3:F40\`, \`B3\`, \`A:C\` or \`3:10\`, ` +
                    "without the sheet's name.",
            );
        }
        const used = areaOf(sheet.usedRange() ?? "");
        const area = given ? inUse(given, used) : used;
        if (!area) return { sheet: name, pictures: [] };
        const rendered = await settled(context, () =>
            rangeRendered(session, plane, onSheet(name, rangeOf(area)), asked),
        );
        return { sheet: name, ...rendered, ...substitutionsOf(session) };
    },
});

/**
 * `area`, whole columns or rows cut to the rows or columns `used` reaches:
 * none where they reach none. A block stays as it is, whatever is in use.
 */
function inUse(area: Area, used: Area | undefined): Area | undefined {
    const allRows = area.top === 1 && area.bottom === LAST_ROW;
    const allColumns = area.left === 1 && area.right === LAST_COLUMN;
    if (!allRows && !allColumns) return area;
    if (!used) return undefined;
    return {
        top: allRows ? used.top : area.top,
        bottom: allRows ? used.bottom : area.bottom,
        left: allColumns ? used.left : area.left,
        right: allColumns ? used.right : area.right,
    };
}

/**
 * `range`, A1 text naming its sheet, the sheet on `plane`, rendered as it
 * shows: the range measured, and a picture of each rect it stands in, at most
 * {@link LIMIT}, all at one scale, the longest side `size` pixels.
 */
function rangeRendered(session: WasmSession, plane: number, range: string, size: keyof typeof SIZES) {
    const measured = session.spreadsheet.cellRects(range);
    const paged = session.spreadsheet.sheetLayoutMode(plane) === "print";
    // A rect of hidden rows or columns alone has no width or height to draw.
    const shown = measured.rects.filter(({ rect }) => rect.x1 > rect.x0 && rect.y1 > rect.y0);
    const drawn = shown.slice(0, LIMIT);
    const long = Math.max(...drawn.map(({ rect }) => Math.max(rect.x1 - rect.x0, rect.y1 - rect.y0)));
    const scale = Math.min(SIZES[size] / long, MOST_SCALE);
    const pictures = drawn.map(({ page, rect }) => ({
        ...(paged ? { page: page + 1 } : {}),
        image: png(session.exportPageRectToBytes(plane, page, { png: { scale } }, rect)),
    }));
    const more = shown.length - drawn.length;
    return {
        range: measured.range.slice(measured.range.lastIndexOf("!") + 1),
        pictures,
        ...(more > 0 ? { more } : {}),
    };
}
