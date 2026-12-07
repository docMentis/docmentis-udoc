import type {
    PaintColor,
    PaintSchemeColor,
    TextCharacterProperty,
    TextCharacterPropertyKey,
    TextParagraphProperty,
    TextParagraphPropertyKey,
    UDocType,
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

/** A color, `#RRGGBB` or a theme's, as a property takes one. */
const color = z.string().regex(COLOR, { message: `A color is \`#RRGGBB\` or a theme's: ${THEME_COLORS.join(", ")}.` });

/** How a color is given, said in a property's description. */
const COLORS =
    "`#RRGGBB`, or one of the theme's, which change as it does: `text1`, `text2`, `background1`, " +
    "`background2`, `accent1` to `accent6` and `hyperlink`.";

/**
 * The character properties a text tool sets, each left as it is where it's
 * absent, as the editor's Text tab sets them: a text's in any Office
 * document, a slide's shape's, a table cell's or a Word document's, takes
 * them alike.
 */
export const characterProperties = {
    bold: z.boolean().optional().describe("Bold, or not."),
    italic: z.boolean().optional().describe("Italic, or not."),
    underline: z.boolean().optional().describe("Underlined with a single line, or not."),
    strikethrough: z.boolean().optional().describe("Struck through, or not."),
    size: z.number().min(1).max(4000).optional().describe("Its size, in points."),
    font: z
        .string()
        .min(1)
        .optional()
        .describe(
            "Its typeface, by name, such as `Calibri`. One the document hasn't used shows in a stand-in until it " +
                "loads.",
        ),
    color: color.optional().describe(`Its color: ${COLORS}`),
    highlight: color.optional().describe(`The color it's highlighted in, as with a highlighter pen: ${COLORS}`),
    caps: z.boolean().optional().describe("In capitals whatever case it's typed in, or not."),
    smallCaps: z.boolean().optional().describe("In small capitals, its lowercase letters as small capitals, or not."),
    baseline: z
        .enum(["superscript", "subscript", "baseline"])
        .optional()
        .describe("Raised as a superscript, lowered as a subscript, or on the baseline."),
    letterSpacing: z
        .number()
        .min(-100)
        .max(100)
        .optional()
        .describe("Space added between its letters, in points: negative draws them closer."),
    link: z.url().optional().describe("The web address it links to, such as `https://example.com`."),
};

/** The paragraph properties a text tool sets, each left as it is where it's absent, as the Paragraph controls set them. */
export const paragraphProperties = {
    align: z.enum(["left", "center", "right", "justify"]).optional().describe("How its lines line up."),
    list: z.enum(["bullets", "numbers", "none"]).optional().describe("Bulleted, numbered, or neither."),
    level: z
        .int()
        .min(1)
        .max(9)
        .optional()
        .describe("Its list level, 1 the outermost: how far in it sits, and the bullet it takes."),
    indentLeft: z.number().min(-1584).max(1584).optional().describe("How far in its lines are on the left, in points."),
    indentRight: z.number().min(-1584).max(1584).optional().describe("How far in they are on the right, in points."),
    indentFirstLine: z
        .number()
        .min(-1584)
        .max(1584)
        .optional()
        .describe("How much further in its first line is, in points: negative for a hanging indent, as a list's."),
    spaceBefore: z.number().min(0).max(1584).optional().describe("The space above it, in points."),
    spaceAfter: z.number().min(0).max(1584).optional().describe("The space below it, in points."),
    lineSpacing: z
        .number()
        .min(0.25)
        .max(10)
        .optional()
        .describe("Its line spacing, in lines: 1 single, 1.5, 2 double."),
};

/** The paragraph properties of text laid out in pages, a Word document's: how a paragraph breaks across them. */
export const pageParagraphProperties = {
    keepWithNext: z.boolean().optional().describe("Kept on the page of the paragraph after it, as a heading is."),
    keepLinesTogether: z.boolean().optional().describe("Kept on one page, not split across two."),
    pageBreakBefore: z.boolean().optional().describe("Starting a new page."),
};

/** The character properties, by name, each with the engine's keys it sets. */
const CHARACTER_KEYS = {
    bold: ["bold"],
    italic: ["italic"],
    underline: ["underline"],
    strikethrough: ["strike"],
    size: ["size"],
    font: ["fontLatin"],
    color: ["fill"],
    highlight: ["highlight"],
    caps: ["caps"],
    smallCaps: ["smallCaps"],
    baseline: ["baselineAlign"],
    letterSpacing: ["letterSpacing"],
    link: ["hyperlink"],
} as const satisfies { [Name in keyof typeof characterProperties]: readonly TextCharacterPropertyKey[] };

/** The paragraph properties, by name, each with the engine's keys it sets. */
const PARAGRAPH_KEYS = {
    align: ["align"],
    list: ["numbering"],
    level: ["level"],
    indentLeft: ["indentLeft"],
    indentRight: ["indentRight"],
    indentFirstLine: ["indentFirstLine"],
    spaceBefore: ["spacingBefore"],
    spaceAfter: ["spacingAfter"],
    lineSpacing: ["lineSpacing"],
    keepWithNext: ["keepWithNext"],
    keepLinesTogether: ["keepLinesTogether"],
    pageBreakBefore: ["pageBreakBefore"],
} as const satisfies {
    [Name in
        | keyof typeof paragraphProperties
        | keyof typeof pageParagraphProperties]: readonly TextParagraphPropertyKey[];
};

/** The names of the character properties, as a clear tool takes them. */
export const CHARACTER_NAMES = Object.keys(CHARACTER_KEYS) as [
    keyof typeof CHARACTER_KEYS,
    ...(keyof typeof CHARACTER_KEYS)[],
];

/** The name of a paragraph property, as a clear tool takes it: one of text laid out in pages too. */
export type ParagraphName = keyof typeof PARAGRAPH_KEYS;

/** Character properties, as a tool's input gives them. */
export type CharacterGiven = {
    [Name in keyof typeof characterProperties]?: z.output<(typeof characterProperties)[Name]>;
};

/** Paragraph properties, as a tool's input gives them. */
export type ParagraphGiven = {
    [Name in keyof typeof PARAGRAPH_KEYS]?: z.output<
        ({ [Key in keyof typeof paragraphProperties]: (typeof paragraphProperties)[Key] } & {
            [Key in keyof typeof pageParagraphProperties]: (typeof pageParagraphProperties)[Key];
        })[Name]
    >;
};

/** Whether `given` gives a property to set: a patch tool's input refuses one that gives none. */
export function givesProperty(given: object): boolean {
    return Object.keys(given).some((key) => key in CHARACTER_KEYS || key in PARAGRAPH_KEYS);
}

/**
 * The character properties `given` sets, as the editor's Text tab sets each
 * in a document of `docType`: a Word document's superscript is a superscript,
 * and a presentation's text raised by a share of its size, as each suite
 * writes it.
 */
export function characterPatch(given: CharacterGiven, docType: UDocType): TextCharacterProperty[] {
    const set: TextCharacterProperty[] = [];
    if (given.bold !== undefined) set.push({ bold: given.bold });
    if (given.italic !== undefined) set.push({ italic: given.italic });
    // Off is the explicit none, which overrides an underline the text inherits.
    if (given.underline !== undefined) set.push({ underline: { style: given.underline ? "single" : "none" } });
    if (given.strikethrough !== undefined) set.push({ strike: given.strikethrough });
    if (given.size !== undefined) set.push({ size: given.size });
    if (given.font !== undefined) set.push({ fontLatin: { named: { name: given.font } } });
    if (given.color !== undefined) set.push({ fill: { solid: paint(given.color) } });
    if (given.highlight !== undefined) set.push({ highlight: paint(given.highlight) });
    if (given.caps !== undefined) set.push({ caps: given.caps });
    if (given.smallCaps !== undefined) set.push({ smallCaps: given.smallCaps });
    if (given.baseline !== undefined) {
        const categorical = docType === "wordprocessing";
        const raised = categorical ? "superscript" : { percent: 0.3 };
        const lowered = categorical ? "subscript" : { percent: -0.25 };
        set.push({
            baselineAlign:
                given.baseline === "superscript" ? raised : given.baseline === "subscript" ? lowered : "baseline",
        });
    }
    if (given.letterSpacing !== undefined) set.push({ letterSpacing: given.letterSpacing });
    if (given.link !== undefined) set.push({ hyperlink: { target: { url: given.link } } });
    return set;
}

/** The paragraph properties `given` sets, as the editor's Paragraph controls set each. */
export function paragraphPatch(given: ParagraphGiven): TextParagraphProperty[] {
    const set: TextParagraphProperty[] = [];
    if (given.align !== undefined) set.push({ align: given.align });
    // No list is the explicit none, which overrides the bullets a placeholder or a style gives.
    if (given.list === "none") set.push({ numbering: "none" });
    if (given.list === "bullets") set.push({ numbering: { inline: { format: { bullet: "•" }, textPattern: "" } } });
    if (given.list === "numbers") set.push({ numbering: { inline: { format: "decimal", textPattern: "%1." } } });
    if (given.level !== undefined) set.push({ level: given.level - 1 });
    if (given.indentLeft !== undefined) set.push({ indentLeft: given.indentLeft });
    if (given.indentRight !== undefined) set.push({ indentRight: given.indentRight });
    if (given.indentFirstLine !== undefined) set.push({ indentFirstLine: given.indentFirstLine });
    if (given.spaceBefore !== undefined) set.push({ spacingBefore: { points: given.spaceBefore } });
    if (given.spaceAfter !== undefined) set.push({ spacingAfter: { points: given.spaceAfter } });
    if (given.lineSpacing !== undefined) set.push({ lineSpacing: { percent: given.lineSpacing } });
    if (given.keepWithNext !== undefined) set.push({ keepWithNext: given.keepWithNext });
    if (given.keepLinesTogether !== undefined) set.push({ keepLinesTogether: given.keepLinesTogether });
    if (given.pageBreakBefore !== undefined) set.push({ pageBreakBefore: given.pageBreakBefore });
    return set;
}

/** The engine's keys of the character properties `names`. */
export function characterKeys(names: readonly (keyof typeof CHARACTER_KEYS)[]): TextCharacterPropertyKey[] {
    return [...new Set(names.flatMap((name) => CHARACTER_KEYS[name]))];
}

/** The engine's keys of the paragraph properties `names`. */
export function paragraphKeys(names: readonly ParagraphName[]): TextParagraphPropertyKey[] {
    return [...new Set(names.flatMap((name) => PARAGRAPH_KEYS[name]))];
}

/** `color`, `#RRGGBB` or a theme's color's name, as a paint's color. */
function paint(color: string): PaintColor {
    const hex = /^#([0-9a-f]{6})$/iu.exec(color);
    if (!hex) return { base: { scheme: color as PaintSchemeColor }, transforms: [] };
    const rgb = Number.parseInt(hex[1]!, 16);
    return { base: { sRgb: { r: rgb >> 16, g: (rgb >> 8) & 0xff, b: rgb & 0xff } }, transforms: [] };
}
