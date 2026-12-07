import type {
    PaintColor,
    PaintSchemeColor,
    TextCharacterProperty,
    TextCommand,
    TextParagraphProperty,
    UDocCommand,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { occurrences, storyUnits } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { shapeOn, textless } from "./shapes.ts";
import { cellsAt, editing, tableOn } from "./tables.ts";

/** The theme's colors a color can name, which change as the theme does. */
const THEME_COLORS = [
    "text1",
    "text2",
    "background1",
    "background2",
    "accent1",
    "accent2",
    "accent3",
    "accent4",
    "accent5",
    "accent6",
    "hyperlink",
] as const satisfies readonly PaintSchemeColor[];

const COLOR = new RegExp(`^(#[0-9a-fA-F]{6}|${THEME_COLORS.join("|")})$`, "u");

/** What a format sets of its text's characters. */
const characterFormat = {
    bold: z.boolean().optional().describe("Bold, or not."),
    italic: z.boolean().optional().describe("Italic, or not."),
    underline: z.boolean().optional().describe("Underlined with a single line, or not."),
    strikethrough: z.boolean().optional().describe("Struck through, or not."),
    size: z.number().min(1).max(4000).optional().describe("Its size, in points."),
    font: z.string().min(1).optional().describe("Its typeface, by name, such as `Calibri`."),
    color: z
        .string()
        .regex(COLOR, { message: `A color is \`#RRGGBB\` or a theme's: ${THEME_COLORS.join(", ")}.` })
        .optional()
        .describe(
            "Its color: `#RRGGBB`, or one of the theme's, which change as it does: `text1`, `text2`, " +
                "`background1`, `background2`, `accent1` to `accent6` and `hyperlink`.",
        ),
};

/** What a format sets of its text's paragraphs. */
const paragraphFormat = {
    align: z.enum(["left", "center", "right", "justify"]).optional().describe("How its paragraphs line up."),
    list: z.enum(["bullets", "numbers", "none"]).optional().describe("Its paragraphs bulleted, numbered, or neither."),
    level: z
        .int()
        .min(1)
        .max(9)
        .optional()
        .describe("Its paragraphs' list level, 1 the outermost: how far in each sits, and the bullet it takes."),
};

/** Where to read text to match. */
const READ = "read_slides gives text as it reads, a line per paragraph.";

const FORMATS = [...Object.keys(characterFormat), ...Object.keys(paragraphFormat)];

/** A format set on a shape's text, some of it, or a table's cells. */
export const presentationSetTextFormat = defineTool({
    name: "set_text_format",
    description:
        "Sets how a shape's text looks, as one step to undo: each of its formats that's given, on all of its text " +
        "or, with `text`, each place that text occurs in it, and the rest as it was. A paragraph format, `align`, " +
        "`list` and `level`, sets the paragraphs that text is in. In a table, it sets the cells in `row` and " +
        "`column`, every cell for neither. A typeface the document hasn't used shows in a stand-in until it " +
        "loads. Returns how many places it formatted. render_slides shows how it looks.",
    input: z
        .strictObject({
            slide: z.string().describe("The id of the slide the shape is on."),
            shape: z.string().describe("The shape's id."),
            text: z
                .string()
                .min(1)
                .optional()
                .describe(
                    "Only this text, each place it occurs, as read_slides gives it, a line per paragraph, matched " +
                        "as written. Absent for all of it.",
                ),
            row: z.int().min(1).optional().describe("A table's: only the cells in this row, counting from 1."),
            column: z.int().min(1).optional().describe("A table's: only the cells in this column, counting from 1."),
            ...characterFormat,
            ...paragraphFormat,
        })
        .refine((input) => FORMATS.some((format) => format in input), {
            message: `Give at least one format to set: ${FORMATS.map((format) => `\`${format}\``).join(", ")}.`,
        }),
    output: z.object({
        formatted: z
            .int()
            .min(0)
            .describe("How many places it formatted: each place `text` occurs, else the shape's text or each cell."),
    }),
    errors: ["no_slide", "no_shape", "no_text", "no_table", "no_cell", "no_match"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shape, text, row, column, ...format }) => {
        const characters = characterProperties(format);
        const paragraphs = paragraphProperties(format);
        const patching = (range: { start: number; end: number }) => patches(range, characters, paragraphs);
        const { node } = shapeOn(session, slide, shape);
        const commands: UDocCommand[] = [];
        let formatted = 0;
        if ("graphicFrame" in node && "table" in node.graphicFrame.graphic) {
            const table = tableOn(session, slide, shape);
            const cells = cellsAt(table, row, column);
            if (text === undefined) {
                // Each cell whole, its paragraphs' ends too, as a cell selected is.
                const refs = cells.map(({ ref }) => ref);
                if (characters.length > 0) {
                    commands.push(
                        editing(table, {
                            patchCellCharacterProperties: { cells: refs, properties: { props: characters } },
                        }),
                    );
                }
                if (paragraphs.length > 0) {
                    commands.push(
                        editing(table, {
                            patchCellParagraphProperties: { cells: refs, properties: { props: paragraphs } },
                        }),
                    );
                }
                formatted = refs.length;
            } else {
                for (const { ref, story } of cells) {
                    for (const range of occurrences(story, text)) {
                        for (const command of patching(range)) {
                            commands.push(editing(table, { editCellText: { cell: ref, command } }));
                        }
                        formatted++;
                    }
                }
                if (formatted === 0) {
                    throw new ToolError(
                        "no_match",
                        `Table ${shape}'s cells don't say \`${text}\`, as written. ${READ}`,
                    );
                }
            }
        } else {
            if (row !== undefined || column !== undefined) {
                throw new ToolError("no_table", `Shape ${shape} isn't a table: \`row\` and \`column\` are a table's.`);
            }
            if (!("shape" in node)) throw new ToolError("no_text", `Shape ${shape} ${textless(node)}`);
            const story = node.shape.textBody?.story;
            if (!story) {
                throw new ToolError("no_text", `Shape ${shape} has no text to format: set_shape_text gives it some.`);
            }
            // All of it, its last paragraph's end too, as all of it selected is.
            const ranges =
                text === undefined ? [{ start: 0, end: storyUnits(story).length }] : occurrences(story, text);
            if (ranges.length === 0) {
                throw new ToolError("no_match", `Shape ${shape}'s text doesn't say \`${text}\`, as written. ${READ}`);
            }
            for (const range of ranges) {
                for (const command of patching(range)) {
                    commands.push({
                        presentation: {
                            editShape: { container: { slide }, command: { editShapeText: { id: shape, command } } },
                        },
                    });
                }
            }
            formatted = ranges.length;
        }
        session.beginUndoGroup();
        try {
            for (const command of commands) session.execute(command);
        } finally {
            session.endUndoGroup();
        }
        return { formatted };
    },
});

type Format = {
    [Key in keyof typeof characterFormat | keyof typeof paragraphFormat]?: z.infer<
        (typeof characterFormat & typeof paragraphFormat)[Key]
    >;
};

/** The character properties `format` sets, as the editor's Text tab sets each. */
function characterProperties(format: Format): TextCharacterProperty[] {
    const set: TextCharacterProperty[] = [];
    if (format.bold !== undefined) set.push({ bold: format.bold });
    if (format.italic !== undefined) set.push({ italic: format.italic });
    // Off is the explicit none, which overrides an underline the text inherits.
    if (format.underline !== undefined) set.push({ underline: { style: format.underline ? "single" : "none" } });
    if (format.strikethrough !== undefined) set.push({ strike: format.strikethrough });
    if (format.size !== undefined) set.push({ size: format.size });
    if (format.font !== undefined) set.push({ fontLatin: { named: { name: format.font } } });
    if (format.color !== undefined) set.push({ fill: { solid: paint(format.color) } });
    return set;
}

/** The paragraph properties `format` sets, as the editor's Text tab sets each. */
function paragraphProperties(format: Format): TextParagraphProperty[] {
    const set: TextParagraphProperty[] = [];
    if (format.align !== undefined) set.push({ align: format.align });
    // No list is the explicit none, which overrides the bullets a placeholder gives.
    if (format.list === "none") set.push({ numbering: "none" });
    if (format.list === "bullets") set.push({ numbering: { inline: { format: { bullet: "•" }, textPattern: "" } } });
    if (format.list === "numbers") set.push({ numbering: { inline: { format: "decimal", textPattern: "%1." } } });
    if (format.level !== undefined) set.push({ level: format.level - 1 });
    return set;
}

/** The text commands setting `characters` and `paragraphs` over `range`: none for what's empty. */
function patches(
    range: { start: number; end: number },
    characters: TextCharacterProperty[],
    paragraphs: TextParagraphProperty[],
): TextCommand[] {
    return [
        ...(characters.length > 0 ? [{ patchCharacterProperties: { range, properties: { props: characters } } }] : []),
        ...(paragraphs.length > 0 ? [{ patchParagraphProperties: { range, properties: { props: paragraphs } } }] : []),
    ];
}

/** `color`, `#RRGGBB` or a theme's color's name, as a paint's color. */
function paint(color: string): PaintColor {
    const hex = /^#([0-9a-f]{6})$/iu.exec(color);
    if (!hex) return { base: { scheme: color as PaintSchemeColor }, transforms: [] };
    const rgb = Number.parseInt(hex[1]!, 16);
    return { base: { sRgb: { r: rgb >> 16, g: (rgb >> 8) & 0xff, b: rgb & 0xff } }, transforms: [] };
}
