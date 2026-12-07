import type {
    PaintColor,
    PaintSchemeColor,
    TextCharacterProperty,
    TextCommand,
    TextParagraphProperty,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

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

/**
 * What a text format tool sets, each left as it is where it's absent: its
 * text's characters' bold, italic, underline, strikethrough, size, typeface
 * and color, and its paragraphs' alignment, list and list level. A text
 * story's in any document, a slide's shape's, a table cell's or a Word
 * document's, takes them alike.
 */
export const textFormat = {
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
    align: z.enum(["left", "center", "right", "justify"]).optional().describe("How its paragraphs line up."),
    list: z.enum(["bullets", "numbers", "none"]).optional().describe("Its paragraphs bulleted, numbered, or neither."),
    level: z
        .int()
        .min(1)
        .max(9)
        .optional()
        .describe("Its paragraphs' list level, 1 the outermost: how far in each sits, and the bullet it takes."),
};

/** A text format, as a tool's input gives it. */
export type TextFormat = { [Key in keyof typeof textFormat]?: z.infer<(typeof textFormat)[Key]> };

const FORMATS = Object.keys(textFormat);

/** Whether `input` gives a format to set: a text format tool's input refuses one that gives none. */
export function givesFormat(input: object): boolean {
    return FORMATS.some((format) => format in input);
}

/** Why an input that gives no format is refused. */
export const NO_FORMAT = `Give at least one format to set: ${FORMATS.map((format) => `\`${format}\``).join(", ")}.`;

/** The properties `format` sets of its text's characters and of its paragraphs, as the editor's Text tab sets each. */
export interface FormatProperties {
    readonly characters: TextCharacterProperty[];
    readonly paragraphs: TextParagraphProperty[];
}

/** The properties `format` sets. */
export function formatProperties(format: TextFormat): FormatProperties {
    const characters: TextCharacterProperty[] = [];
    if (format.bold !== undefined) characters.push({ bold: format.bold });
    if (format.italic !== undefined) characters.push({ italic: format.italic });
    // Off is the explicit none, which overrides an underline the text inherits.
    if (format.underline !== undefined) characters.push({ underline: { style: format.underline ? "single" : "none" } });
    if (format.strikethrough !== undefined) characters.push({ strike: format.strikethrough });
    if (format.size !== undefined) characters.push({ size: format.size });
    if (format.font !== undefined) characters.push({ fontLatin: { named: { name: format.font } } });
    if (format.color !== undefined) characters.push({ fill: { solid: paint(format.color) } });

    const paragraphs: TextParagraphProperty[] = [];
    if (format.align !== undefined) paragraphs.push({ align: format.align });
    // No list is the explicit none, which overrides the bullets a placeholder gives.
    if (format.list === "none") paragraphs.push({ numbering: "none" });
    if (format.list === "bullets") {
        paragraphs.push({ numbering: { inline: { format: { bullet: "•" }, textPattern: "" } } });
    }
    if (format.list === "numbers")
        paragraphs.push({ numbering: { inline: { format: "decimal", textPattern: "%1." } } });
    if (format.level !== undefined) paragraphs.push({ level: format.level - 1 });
    return { characters, paragraphs };
}

/**
 * The text commands setting `properties` over `range` of a story: its
 * characters there, and the paragraphs it touches. None for what sets none.
 */
export function patches(
    range: { start: number; end: number },
    { characters, paragraphs }: FormatProperties,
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
