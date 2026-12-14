import type {
    GridBorder,
    GridBorderProperties,
    GridCellFormat,
    GridCellFormatWrite,
    GridCellRef,
    GridColor,
    GridFill,
    GridFont,
    GridPatternType,
    GridStyles,
    GridStylesAddition,
    WasmSession,
    WorksheetCommand,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../edit.ts";
import { COLORS, type Fill, color as paintColor, fillInput, FROM } from "../../paint.ts";
import { ToolError } from "../../error.ts";
import { type ToolContext, defineTool } from "../../tool.ts";
import { minting } from "../drawing/table/office.ts";
import { type Area, addressOf, blockOf } from "./a1.ts";
import { PRESETS, cellPropertiesOutput, cellPropertiesRead } from "./read-sheet-cell-properties.ts";
import { worksheetNamed } from "./read-sheet-cells.ts";

/** A color as a patch takes it: a read gives it as `#RRGGBB`. */
const color = paintColor.describe(COLORS);

/** The Excel pattern each DrawingML preset of {@link PRESETS} stands for. */
const PATTERN_OF = new Map(Object.entries(PRESETS).map(([pattern, preset]) => [preset, pattern as GridPatternType]));

/** A border edge's line, as a patch takes it: `null` takes the edge away. */
const edge = z
    .strictObject({
        style: z
            .enum([
                "thin",
                "medium",
                "thick",
                "dashed",
                "dotted",
                "double",
                "hair",
                "mediumDashed",
                "dashDot",
                "mediumDashDot",
                "dashDotDot",
                "mediumDashDotDot",
                "slantDashDot",
            ])
            .describe("Its line."),
        color,
    })
    .nullable()
    .optional();

/** What patch_sheet_cell_properties lays over each cell's format, in read_sheet_cell_properties' fields. */
const patch = {
    numberFormat: z
        .string()
        .min(1)
        .optional()
        .describe(
            "The number format its values show through, its code as Excel writes it: `General`, `0.00%`, `#,##0`, " +
                "`$#,##0.00`, `m/d/yyyy`.",
        ),
    font: z
        .strictObject({
            name: z.string().min(1).optional().describe("The font's name, such as `Arial`."),
            size: z.number().min(1).max(409).optional().describe("Its size, in points."),
            bold: z.boolean().optional(),
            italic: z.boolean().optional(),
            strike: z.boolean().optional().describe("Struck through, or not."),
            underline: z.enum(["none", "single", "double", "singleAccounting", "doubleAccounting"]).optional(),
            verticalAlign: z.enum(["baseline", "superscript", "subscript"]).optional(),
            color: color.optional(),
        })
        .optional()
        .describe("The font's fields to set, each laid over the cell's own: those left out are kept."),
    fill: fillInput({ none: true, gradients: ["linear", "rectangular"], patterns: Object.values(PRESETS) })
        .optional()
        .describe(
            `The cell's fill, whole: a color, ${COLORS} Or \`none\`; \`{ gradient }\`, stretched over each ` +
                "cell; or `{ pattern }`, one of Excel's, by its DrawingML name.",
        ),
    borders: z
        .strictObject({ left: edge, right: edge, top: edge, bottom: edge, diagonalUp: edge, diagonalDown: edge })
        .optional()
        .describe(
            "Each edge of each cell to draw, with its line, or `null` to take it away: those left out are kept. " +
                "The two diagonals share one line.",
        ),
    alignment: z
        .strictObject({
            horizontal: z
                .enum(["general", "left", "center", "right", "fill", "justify", "centerContinuous", "distributed"])
                .optional()
                .describe("`general` puts text to the left and numbers to the right."),
            vertical: z.enum(["top", "center", "bottom", "justify", "distributed"]).optional(),
            wrapText: z.boolean().optional().describe("Its text wraps at the column's width, or runs on in one line."),
            shrinkToFit: z
                .boolean()
                .optional()
                .describe("A line too wide for its cell shrinks to fit, where it doesn't wrap."),
            indent: z
                .int()
                .min(0)
                .max(250)
                .optional()
                .describe("Its indent, in steps of three spaces of the Normal style's font."),
            textRotation: z
                .int()
                .min(0)
                .max(255)
                .refine((turn) => turn <= 180 || turn === 255, "0 to 180, or 255")
                .optional()
                .describe("How its text turns: 0 to 90 degrees up, 91 to 180 that less 90 down, 255 stacked."),
        })
        .optional()
        .describe("The alignment's fields to set, each laid over the cell's own: those left out are kept."),
};

/** What patch_sheet_cell_properties lays over each cell's format. */
export type Patch = {
    [Key in keyof typeof patch]?: z.infer<(typeof patch)[Key]>;
};

/** The block of cells a tool that formats them takes. */
const block = {
    sheet: z.string().describe("The sheet's name, as get_structure gives it."),
    range: z
        .string()
        .describe(
            "The block of cells, in A1 without the sheet: `B3:F40`, or a cell, `B3`, as read_sheet_cells gives them.",
        ),
};

/** Sets how a block of a sheet's cells look, laying what's given over each cell's format. */
export const spreadsheetPatchSheetCellProperties = defineTool({
    name: "patch_sheet_cell_properties",
    description:
        "Sets how a block of a sheet's cells look, as one step to undo, as Excel's Format Cells does: their " +
        "number format, font, fill, borders and alignment, in the fields read_sheet_cell_properties gives, so a value " +
        "read passes here as it is, but a fill read as only the kind it is, `gradient` or `pattern`. What's given is laid over each cell's own format and the rest kept: a font's " +
        "and an alignment's fields one by one, a fill whole, borders edge by edge. A border is each cell's own: " +
        "`bottom` on `A1:D1` underlines each of the four, and a box round a block is its top row's `top`, its " +
        "bottom row's `bottom`, its first column's `left` and its last column's `right`. Each cell keeps its " +
        "content. Give the sheet by name and the block in A1; whole rows or columns aren't taken yet. Returns " +
        "the block as read_sheet_cell_properties reads it after.",
    input: z
        .strictObject({ ...block, ...patch })
        .refine((given: object) => Object.keys(patch).some((key) => key in given), {
            message: `Give at least one property to set: ${Object.keys(patch).join(", ")}.`,
        }),
    output: cellPropertiesOutput,
    errors: ["no_sheet", "no_cells", "bad_range", "layout_not_ready"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet: name, range, ...given }, context) =>
        await formatted(session, context, name, range, (styles) => laying(session, styles, given)),
});

/** Takes a block of a sheet's cells back to the workbook's default format. */
export const spreadsheetClearSheetCellProperties = defineTool({
    name: "clear_sheet_cell_properties",
    description:
        "Clears how a block of a sheet's cells look, as one step to undo, as Excel's Clear Formats does: each " +
        "takes the workbook's default format, the one a cell with none of its own draws with, and keeps its " +
        "content. Give the sheet by name and the block in A1; whole rows or columns aren't taken yet. " +
        "Returns the block as read_sheet_cell_properties reads it after.",
    input: z.strictObject(block),
    output: cellPropertiesOutput,
    errors: ["no_sheet", "no_cells", "bad_range", "layout_not_ready"],
    readOnly: false,
    docTypes: ["spreadsheet"],
    run: async (session, { sheet: name, range }, context) =>
        await formatted(session, context, name, range, (styles) => {
            const first = firstFormat(styles);
            return { made: () => first, styles: {} };
        }),
});

/**
 * What a format edit makes of the formats it reaches: the format `made`
 * gives for each, by its id, `undefined` for the workbook's first, and the
 * pool entries those need.
 */
interface Laying {
    made(base: string | undefined): string | undefined;
    readonly styles: GridStylesAddition;
}

/**
 * Formats the block `range` names on sheet `name` as `lay` makes the formats
 * of its cells, as one `SetCellFormats`, and answers with how it looks after.
 * A cell already in the format it'd take is left as it is.
 */
async function formatted(
    session: WasmSession,
    context: ToolContext,
    name: string,
    range: string,
    lay: (styles: GridStyles) => Laying,
): Promise<Omit<z.infer<typeof cellPropertiesOutput>, "version">> {
    const id = worksheetNamed(session, name);
    const area = blockOf(range, FORMATTING);
    const command = formatting(session, id, name, area, lay);
    if (command) execute(session, { spreadsheet: { editWorksheet: { sheet: id, command } } });
    return await cellPropertiesRead(session, context, name, id, area, { reads: "read_sheet_cell_properties" });
}

/** What the tools that format cells do to them, in their refusals. */
const FORMATTING = { act: "format", done: "formatted" } as const;

/**
 * The `SetCellFormats` that lays `patch` over the format of each cell of
 * `area`, on worksheet `id`, named `name`, as patch_sheet_cell_properties lays it:
 * none where each is in the format it'd take already.
 */
export function patching(
    session: WasmSession,
    id: string,
    name: string,
    area: Area,
    patch: Patch,
): WorksheetCommand | undefined {
    return formatting(session, id, name, area, (styles) => laying(session, styles, patch));
}

/**
 * The `SetCellFormats` that gives each cell of `area`, on worksheet `id`,
 * named `name`, the format `lay` makes of its own: none where each is in the
 * format it'd take already.
 */
function formatting(
    session: WasmSession,
    id: string,
    name: string,
    area: Area,
    lay: (styles: GridStyles) => Laying,
): WorksheetCommand | undefined {
    const pools = session.spreadsheet.model.styles.dump();
    const first = firstFormat(pools);
    const laying = lay(pools);
    const sheet = session.spreadsheet.model.sheet(id);
    const cells: GridCellFormatWrite[] = [];
    for (let row = area.top; row <= area.bottom; row++) {
        for (let column = area.left; column <= area.right; column++) {
            const address = addressOf({ row, column });
            const cell: GridCellRef | undefined = sheet.cellRef(address);
            if (!cell) throw new ToolError("bad_range", `Sheet \`${name}\` has no cell ${address}.`);
            const base = sheet.cellFormat(cell);
            const format = laying.made(base);
            if (format !== undefined && format !== (base ?? first)) cells.push({ cell, format });
        }
    }
    if (cells.length === 0) return undefined;
    // The pools' lists with nothing added are left out.
    const styles: GridStylesAddition = Object.fromEntries(
        Object.entries(laying.styles).filter(([, added]: [string, unknown[]]) => added.length > 0),
    );
    return { setCellFormats: { styles, cells } };
}

/**
 * Excel's built-in number formats in en-US, by code: the id a cell format
 * names one by, where a code is one, as Excel's own format edits name it
 * (ECMA-376 §18.8.30, with Excel's own codes for 14, 22, 37 to 40 and 47).
 */
const BUILT_IN_NUMBER_FORMATS: ReadonlyMap<string, number> = new Map(
    (
        [
            [0, "General"],
            [1, "0"],
            [2, "0.00"],
            [3, "#,##0"],
            [4, "#,##0.00"],
            [9, "0%"],
            [10, "0.00%"],
            [11, "0.00E+00"],
            [12, "# ?/?"],
            [13, "# ??/??"],
            [14, "m/d/yyyy"],
            [15, "d-mmm-yy"],
            [16, "d-mmm"],
            [17, "mmm-yy"],
            [18, "h:mm AM/PM"],
            [19, "h:mm:ss AM/PM"],
            [20, "h:mm"],
            [21, "h:mm:ss"],
            [22, "m/d/yyyy h:mm"],
            [37, "#,##0_);(#,##0)"],
            [38, "#,##0_);[Red](#,##0)"],
            [39, "#,##0.00_);(#,##0.00)"],
            [40, "#,##0.00_);[Red](#,##0.00)"],
            [45, "mm:ss"],
            [46, "[h]:mm:ss"],
            [47, "mm:ss.0"],
            [48, "##0.0E+0"],
            [49, "@"],
        ] as const
    ).map(([id, code]) => [code, id]),
);

/** The workbook's first cell format, which a cell naming none draws with: none where it holds none. */
function firstFormat(styles: GridStyles): string | undefined {
    return Object.keys(styles.cellFormats)[0];
}

/**
 * `patch` laid over each format of `styles`, as the editor's format edits lay
 * theirs: each pool entry a new format needs is the workbook's own where it
 * holds one equal, else one minted once.
 */
function laying(session: WasmSession, styles: GridStyles, patch: Patch): Laying {
    const mint = minting(session);
    const added: Required<GridStylesAddition> = {
        numberFormats: [],
        fonts: [],
        fills: [],
        borders: [],
        cellFormats: [],
    };
    /** The id of `value` in the pool `pool`: an entry equal to it, held or added, else a new one. */
    function entry<Pool extends keyof typeof added>(pool: Pool, value: (typeof added)[Pool][number][1]): string {
        const key = canonical(value);
        const held = Object.entries(styles[pool] as Record<string, unknown>).find(([, it]) => canonical(it) === key);
        if (held) return held[0];
        const list = added[pool] as [string, unknown][];
        const made = list.find(([, it]) => canonical(it) === key);
        if (made) return made[0];
        const id = mint();
        list.push([id, value]);
        return id;
    }
    const first = firstFormat(styles);
    const memo = new Map<string | undefined, string | undefined>();
    const made = (base: string | undefined): string | undefined => {
        if (memo.has(base)) return memo.get(base);
        const from = base ?? first;
        if (from === undefined) return undefined;
        const format: GridCellFormat = structuredClone(styles.cellFormats[from]) ?? {
            apply: {},
            quotePrefix: false,
            pivotButton: false,
        };
        // A format made from another is not that format, and takes none of its list.
        delete (format as { extensionList?: unknown }).extensionList;
        format.apply = { ...format.apply };
        if (patch.numberFormat !== undefined) {
            const builtIn = BUILT_IN_NUMBER_FORMATS.get(patch.numberFormat);
            format.numberFormat =
                builtIn !== undefined ? { builtIn } : { custom: entry("numberFormats", { code: patch.numberFormat }) };
            format.apply.numberFormat = true;
        }
        if (patch.font) {
            const font: GridFont = { ...(format.font !== undefined ? styles.fonts[format.font] : {}) };
            const { color: ink, ...fields } = patch.font;
            // A name set drops the theme font it follows, which would otherwise draw instead.
            if (fields.name !== undefined) delete font.scheme;
            Object.assign(font, defined(fields), ink !== undefined ? { color: gridColor(ink) } : {});
            format.font = entry("fonts", font);
            format.apply.font = true;
        }
        if (patch.fill !== undefined) {
            format.fill = entry("fills", gridFill(patch.fill));
            format.apply.fill = true;
        }
        if (patch.borders) {
            const border = structuredClone(format.border !== undefined ? styles.borders[format.border] : undefined);
            format.border = entry("borders", laidBorder(border ?? noBorder(), patch.borders));
            format.apply.border = true;
        }
        if (patch.alignment) {
            format.alignment = { ...format.alignment, ...defined(patch.alignment) };
            format.apply.alignment = true;
        }
        const id = entry("cellFormats", format);
        memo.set(base, id);
        return id;
    };
    return { made, styles: added };
}

/** `border` with the edges `edges` gives laid on it, `null` taking one away. */
function laidBorder(border: GridBorder, edges: NonNullable<Patch["borders"]>): GridBorder {
    for (const side of ["left", "right", "top", "bottom"] as const) {
        const line = edges[side];
        if (line === null) delete border[side];
        else if (line !== undefined) border[side] = borderLine(line);
    }
    // The two diagonals share one line: one laid restyles the other too, and
    // one taken away leaves the other's.
    let diagonals = false;
    for (const diagonal of ["diagonalUp", "diagonalDown"] as const) {
        const line = edges[diagonal];
        if (line === undefined) continue;
        diagonals = true;
        border[diagonal] = line !== null;
        if (line !== null) border.diagonal = borderLine(line);
    }
    if (diagonals && !border.diagonalUp && !border.diagonalDown) delete border.diagonal;
    return border;
}

/** A border with no edge drawn. */
function noBorder(): GridBorder {
    return { diagonalUp: false, diagonalDown: false, outline: false };
}

/** A border edge's line, as the model holds it. */
function borderLine({ style, color: ink }: { style: GridBorderProperties["style"]; color: string }) {
    return { style, color: gridColor(ink) } satisfies GridBorderProperties;
}

/** A fill, as the model holds it: a gradient's edges closing where DrawingML's inset rectangle does. */
function gridFill(fill: Fill): GridFill {
    if (fill === "none") return { pattern: { pattern: "none" } };
    if (typeof fill === "string") return { pattern: { pattern: "solid", foreground: gridColor(fill) } };
    if ("pattern" in fill) {
        const { pattern, color: ink, background } = fill.pattern;
        return {
            pattern: {
                pattern: PATTERN_OF.get(pattern)!,
                foreground: gridColor(ink),
                background: gridColor(background),
            },
        };
    }
    if (!("gradient" in fill)) throw new Error("A cell holds no picture.");
    const { type, angle, from, stops } = fill.gradient;
    const { left, top, right, bottom } = FROM[from ?? "center"];
    return {
        gradient: {
            kind: type === "linear" ? "linear" : "path",
            degree: type === "linear" ? (angle ?? 90) : 0,
            ...(type === "linear"
                ? { left: 0, top: 0, right: 0, bottom: 0 }
                : { left, top, right: 1 - right, bottom: 1 - bottom }),
            stops: [...stops]
                .sort((a, b) => a.position - b.position)
                .map((stop) => ({ position: stop.position / 100, color: gridColor(stop.color) })),
        },
    };
}

/** The theme's colors, by the `@theme` index Excel gives each. */
const THEME_INDEX: Readonly<Record<string, number>> = {
    background1: 0,
    text1: 1,
    background2: 2,
    text2: 3,
    accent1: 4,
    accent2: 5,
    accent3: 6,
    accent4: 7,
    accent5: 8,
    accent6: 9,
    hyperlink: 10,
};

/** A color, `#RRGGBB` or a theme's, as the model holds it: in RGB opaque, `0xAARRGGBB`. */
export function gridColor(given: string): GridColor {
    const theme = THEME_INDEX[given];
    if (theme !== undefined) return { value: { theme }, tint: 0 };
    return { value: { rgb: 0xff_00_00_00 + Number.parseInt(given.slice(1), 16) }, tint: 0 };
}

/** `fields` without those left out. */
function defined<T extends object>(fields: T): { [Key in keyof T]?: Exclude<T[Key], undefined> } {
    return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as {
        [Key in keyof T]?: Exclude<T[Key], undefined>;
    };
}

/** `value` as JSON with its keys in order, so two equal entries read the same, however they were built. */
function canonical(value: unknown): string {
    return JSON.stringify(value, (_, it: unknown) =>
        it && typeof it === "object" && !Array.isArray(it)
            ? Object.fromEntries(Object.entries(it).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
            : it,
    );
}
