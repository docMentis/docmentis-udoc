import type {
    PaintColor,
    PaintFill,
    PaintLine,
    ResolvedCharacterProperties,
    ResolvedParagraphProperties,
    ResolvedShapeProperties,
    ShapeNode,
    TextBaselineAlign,
    TextBodyProperties,
    TextCharacterProperty,
    TextFont,
    TextLineSpacing,
    TextNumberFormat,
    TextNumbering,
    TextNumberingLevel,
    TextParagraph,
    TextParagraphProperty,
    TextParagraphSpacing,
    TextStory,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type PointerGiven, pointer } from "./address.ts";
import type { LaidOutText, ShapesLayout } from "./laid-out.ts";
import { adjustOf, adjusts } from "./geometry.ts";
import { colorName, fillRead, readFill } from "./paint.ts";
import { type Stretch, type TextRead, paragraphHead, shapeHead, textRead } from "./read.ts";
import { anyShape, kindOf } from "./shapes.ts";
import {
    type CharacterName,
    type ParagraphName,
    characterNamesOf,
    CHARACTER_NAMES,
    paragraphNamesOf,
} from "./text-properties.ts";
import { type PlacedBlock, type Regular, regularsOf, storyUnits } from "./text.ts";

/**
 * Properties as the reads give them, alike in every doc type, as the engine
 * shares the text and shape sub-domains: what the patch tools take, by their
 * names and in their vocabulary, so a value read passes to a patch as it is;
 * each the value in effect, as the layout composes the text or the shape; and
 * which of them are set on the text or the shape itself, which a `clear_`
 * tool takes back.
 */

/** How a doc type resolves a color to the `#rrggbb` it paints as: undefined where it can't. */
export type ColorResolver = (color: PaintColor) => string | undefined;

// ---- What a color reads as ------------------------------------------------

/** What a fill or a paint reads as: a color as the tools take it, or the kind of paint it is. */
const paintRead = z
    .string()
    .describe(
        "`#RRGGBB`, or a theme's color by name, `text1`, `accent1` and so on, as the tools take a color: a " +
            "theme's color shaded or tinted as the `#RRGGBB` it shows. Where it isn't one color, `none`, " +
            "`gradient`, `pattern` or `picture`.",
    );

/** What `fill`, a text's or a line's, reads as: a color as the tools take it, or the kind of paint it is. */
function colorRead(fill: PaintFill, colors: ColorResolver): string | undefined {
    if (fill === "none") return "none";
    if (typeof fill === "string") return undefined;
    if ("solid" in fill) return colorName(fill.solid, colors);
    if ("gradient" in fill) return "gradient";
    if ("pattern" in fill) return "pattern";
    return "picture";
}

// ---- Text -----------------------------------------------------------------

/** A run's character properties in effect, as a read gives them: what `patch_character_properties` takes. */
export const characterValues = {
    bold: z.boolean().optional().describe("Bold, or not."),
    italic: z.boolean().optional().describe("Italic, or not."),
    underline: z.boolean().optional().describe("Underlined, or not."),
    strikethrough: z.boolean().optional().describe("Struck through, or not."),
    size: z.number().optional().describe("Its size, in points, before autofit shrinks it."),
    font: z.string().optional().describe("The typeface its Latin text shows in: a theme's font by the one it names."),
    color: paintRead.optional().describe(`Its color. ${paintRead.description}`),
    highlight: paintRead
        .optional()
        .describe("The color it's highlighted in, as with a highlighter pen. Absent for none."),
    caps: z.boolean().optional().describe("In capitals whatever case it's typed in, or not."),
    smallCaps: z.boolean().optional().describe("In small capitals, or not."),
    baseline: z
        .enum(["superscript", "subscript", "baseline"])
        .optional()
        .describe("Raised as a superscript, lowered as a subscript, or on the baseline."),
    letterSpacing: z.number().optional().describe("Space added between its letters, in points."),
    link: z.string().optional().describe("The web address it links to. Absent for none."),
};

/** A run's character properties in effect, as a read gives them. */
export type CharacterValues = { [Name in keyof typeof characterValues]?: z.output<(typeof characterValues)[Name]> };

/** `resolved`, a run's character properties in effect, as a read gives them, its colors resolved by `colors`. */
function characterValuesOf(resolved: ResolvedCharacterProperties, colors: ColorResolver): CharacterValues {
    const color = colorRead(resolved.fill, colors);
    const highlight = resolved.highlight ? colorName(resolved.highlight, colors) : undefined;
    const target = resolved.hyperlink?.target;
    const link = target && "url" in target ? target.url : undefined;
    return {
        bold: resolved.bold,
        italic: resolved.italic,
        underline: resolved.underline !== null && resolved.underline.style !== "none",
        strikethrough: resolved.strikethrough !== "none",
        size: hundredths(resolved.size),
        font: resolved.fonts.latin,
        ...(color !== undefined ? { color } : {}),
        ...(highlight !== undefined ? { highlight } : {}),
        caps: resolved.caps === "all",
        smallCaps: resolved.caps === "small",
        baseline: baselineOf(resolved.baselineAlign),
        letterSpacing: hundredths(resolved.letterSpacing),
        ...(link !== undefined ? { link } : {}),
    };
}

/** A paragraph's properties in effect, as a read gives them: what `patch_paragraph_properties` takes. */
export const paragraphValues = {
    align: z
        .enum(["left", "center", "right", "justify", "distributed"])
        .optional()
        .describe("How its lines line up: `distributed`, justified with its last line too, no tool sets."),
    list: z.enum(["bullets", "numbers", "none"]).optional().describe("Bulleted, numbered, or neither."),
    level: z.int().min(1).optional().describe("Its list level, 1 the outermost."),
    indentLeft: z.number().optional().describe("How far in its lines are on the left, in points."),
    indentRight: z.number().optional().describe("How far in they are on the right, in points."),
    indentFirstLine: z
        .number()
        .optional()
        .describe("How much further in its first line is, in points: negative for a hanging indent."),
    spaceBefore: z.number().optional().describe("The space above it, in points."),
    spaceAfter: z.number().optional().describe("The space below it, in points."),
    lineSpacing: z
        .union([
            z.number(),
            z.object({ exactly: z.number().describe("In points.") }),
            z.object({ atLeast: z.number().describe("In points.") }),
        ])
        .optional()
        .describe(
            "Its line spacing, in lines, 1 single, as the tools take it; or a line's height in points, " +
                "`{ exactly }` or `{ atLeast }`, which no tool sets.",
        ),
};

/** How a paragraph of text laid out in pages, a Word document's, breaks across them, in effect. */
export const pageParagraphValues = {
    keepWithNext: z.boolean().optional().describe("Kept on the page of the paragraph after it."),
    keepLinesTogether: z.boolean().optional().describe("Kept on one page, not split across two."),
    pageBreakBefore: z.boolean().optional().describe("Starting a new page."),
};

/** A paragraph's properties in effect, as a read gives them. */
export type ParagraphValues = {
    [Name in keyof typeof paragraphValues | keyof typeof pageParagraphValues]?: z.output<
        ({ [Key in keyof typeof paragraphValues]: (typeof paragraphValues)[Key] } & {
            [Key in keyof typeof pageParagraphValues]: (typeof pageParagraphValues)[Key];
        })[Name]
    >;
};

/** What a list's level draws with `format`, as `list` reads: bullets, numbers, or neither. */
function listOf(format: TextNumberFormat | undefined): ParagraphValues["list"] {
    if (format === undefined || format === "none") return "none";
    return typeof format === "object" ? "bullets" : "numbers";
}

/** `resolved`, a paragraph's properties in effect, as a read gives them: how it breaks across pages too, `pages`. */
function paragraphValuesOf(resolved: ResolvedParagraphProperties, pages: boolean): ParagraphValues {
    return {
        align: resolved.align,
        list: listOf(resolved.numbering?.format),
        level: resolved.level + 1,
        indentLeft: hundredths(resolved.indentLeft),
        indentRight: hundredths(resolved.indentRight),
        indentFirstLine: hundredths(resolved.indentFirstLine),
        spaceBefore: hundredths(resolved.spacingBefore),
        spaceAfter: hundredths(resolved.spacingAfter),
        lineSpacing: lineSpacingOf(resolved.lineSpacing),
        ...(pages
            ? {
                  keepWithNext: resolved.keepWithNext,
                  keepLinesTogether: resolved.keepLinesTogether,
                  pageBreakBefore: resolved.pageBreakBefore,
              }
            : {}),
    };
}

/** `spacing` as a read gives it: in lines where it's a share of a line, else a line's height in points. */
function lineSpacingOf(spacing: TextLineSpacing): ParagraphValues["lineSpacing"] {
    if ("percent" in spacing) return hundredths(spacing.percent);
    if ("exact" in spacing) return { exactly: hundredths(spacing.exact) };
    return { atLeast: hundredths(spacing.atLeast) };
}

/**
 * How a doc type resolves what properties set of their own name, as a read
 * gives them: a color, a theme's font, and the level of a list a paragraph is
 * in. Undefined where it can't.
 */
export interface OwnResolving {
    readonly colors: ColorResolver;
    font(font: TextFont): string | undefined;
    list(numbering: TextNumbering, level: number): TextNumberingLevel | undefined;
}

/** The character properties `props` sets, as a read gives them: those a patch takes, by its names. */
export function characterValuesSet(props: readonly TextCharacterProperty[], resolving: OwnResolving): CharacterValues {
    const values: CharacterValues = {};
    let strike: boolean | undefined;
    for (const prop of props) {
        if ("bold" in prop) values.bold = prop.bold;
        else if ("italic" in prop) values.italic = prop.italic;
        else if ("size" in prop) values.size = hundredths(prop.size);
        else if ("fontLatin" in prop) values.font = resolving.font(prop.fontLatin);
        else if ("fill" in prop) values.color = colorRead(prop.fill, resolving.colors);
        else if ("highlight" in prop) values.highlight = colorName(prop.highlight, resolving.colors);
        else if ("underline" in prop) values.underline = prop.underline.style !== "none";
        // Struck through once or twice, either way.
        else if ("strike" in prop) strike = (strike ?? false) || prop.strike;
        else if ("doubleStrike" in prop) strike = (strike ?? false) || prop.doubleStrike;
        else if ("caps" in prop) values.caps = prop.caps;
        else if ("smallCaps" in prop) values.smallCaps = prop.smallCaps;
        else if ("baselineAlign" in prop) values.baseline = baselineOf(prop.baselineAlign);
        else if ("letterSpacing" in prop) values.letterSpacing = hundredths(prop.letterSpacing);
        else if ("hyperlink" in prop) {
            const target = prop.hyperlink.target;
            if (target && "url" in target) values.link = target.url;
        }
    }
    if (strike !== undefined) values.strikethrough = strike;
    return withoutUndefined(values);
}

/**
 * The paragraph properties `props` sets, as a read gives them: those a patch
 * takes, by its names; how a paragraph breaks across pages too, `pages`. Its
 * space before and after where it sets them in points, as a patch does.
 */
export function paragraphValuesSet(
    props: readonly TextParagraphProperty[],
    resolving: OwnResolving,
    pages: boolean,
): ParagraphValues {
    const values: ParagraphValues = {};
    let numbering: TextNumbering | undefined;
    let level = 0;
    for (const prop of props) {
        if ("align" in prop) values.align = prop.align;
        else if ("numbering" in prop) numbering = prop.numbering;
        else if ("level" in prop) {
            level = prop.level;
            values.level = prop.level + 1;
        } else if ("indentLeft" in prop) values.indentLeft = hundredths(prop.indentLeft);
        else if ("indentRight" in prop) values.indentRight = hundredths(prop.indentRight);
        else if ("indentFirstLine" in prop) values.indentFirstLine = hundredths(prop.indentFirstLine);
        else if ("spacingBefore" in prop) values.spaceBefore = pointsOf(prop.spacingBefore);
        else if ("spacingAfter" in prop) values.spaceAfter = pointsOf(prop.spacingAfter);
        else if ("lineSpacing" in prop) values.lineSpacing = lineSpacingOf(prop.lineSpacing);
        else if (pages && "keepWithNext" in prop) values.keepWithNext = prop.keepWithNext;
        else if (pages && "keepLinesTogether" in prop) values.keepLinesTogether = prop.keepLinesTogether;
        else if (pages && "pageBreakBefore" in prop) values.pageBreakBefore = prop.pageBreakBefore;
    }
    if (numbering !== undefined) {
        values.list = numbering === "none" ? "none" : listOf(resolving.list(numbering, level)?.format);
    }
    return withoutUndefined(values);
}

/** `align`, a baseline's, as `baseline` reads: raised by any share of the size, a superscript. */
function baselineOf(align: TextBaselineAlign): CharacterValues["baseline"] {
    if (typeof align === "string") return align;
    return align.percent > 0 ? "superscript" : align.percent < 0 ? "subscript" : "baseline";
}

/** `spacing` in points, where it's given in points. */
function pointsOf(spacing: TextParagraphSpacing): number | undefined {
    return typeof spacing === "object" && "points" in spacing ? hundredths(spacing.points) : undefined;
}

/** `values` without the fields it holds no value in. */
function withoutUndefined<Values extends object>(values: Values): Values {
    return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Values;
}

/** The properties set on the text itself, by name, as a read gives them. */
function setOf<Name extends string>(names: readonly Name[]) {
    return z
        .array(z.enum(names as [Name, ...Name[]]))
        .describe(
            "Those of its properties set on it, by name, which the `clear_` tools take back: it inherits the " +
                "rest, from its paragraph, its style, its placeholder or the document's defaults.",
        );
}

/** A run of a paragraph, as a read gives it: where it is, what it says, its properties in effect and those set on it. */
export const runRead = z.object({
    start: pointer.describe("Where it starts in its text."),
    end: pointer.describe("Where it ends, short of its end."),
    text: z.string().describe("What it says."),
    ...characterValues,
    set: setOf(CHARACTER_NAMES),
});

/** A run of a paragraph, as a read gives it. */
export type RunRead = z.output<typeof runRead>;

/**
 * The fields of a paragraph as a read of properties gives it, of a doc type
 * whose paragraphs take `names`, with its own fields `own` after where it is:
 * where it is, its properties in effect, those set on it, and its runs.
 */
export function paragraphPropertiesFields<Own extends z.ZodRawShape, Values extends z.ZodRawShape>(
    own: Own,
    values: Values,
    names: readonly ParagraphName[],
) {
    return {
        ...paragraphHead,
        ...own,
        ...values,
        set: setOf(names),
        runs: z
            .array(runRead)
            .describe(
                "Its text in runs of like properties, in order, each with its properties in effect, as laid out, " +
                    "and those set on it. Absent values where it isn't laid out.",
            ),
    };
}

/** A paragraph, as a read of properties gives it. */
export interface ParagraphPropertiesRead extends ParagraphValues {
    kind: "paragraph";
    start: PointerGiven;
    end: PointerGiven;
    set: ParagraphName[];
    runs: RunRead[];
}

/**
 * How a doc type reads a text's properties: how it resolves a color, which
 * paragraph properties its paragraphs take, and how a page breaks them.
 */
export interface PropertiesReading {
    readonly colors: ColorResolver;
    readonly paragraphNames: readonly ParagraphName[];
    readonly pages: boolean;
}

/**
 * `story`, which `at` reaches, read for its properties: each block as
 * `block` reads it, the blocks `stretch` takes in, all of them where it's
 * absent.
 */
export function textPropertiesRead<At, Block>(
    story: TextStory,
    at: At,
    block: (placed: PlacedBlock, story: StoryRuns) => Block | undefined,
    stretch?: Stretch,
): TextRead<At, Block> {
    const runs = new StoryRuns(story);
    return textRead(story, at, (placed) => block(placed, runs), undefined, stretch && [stretch]);
}

/** A story's text, offset by offset, and its runs, each with the properties set on it: read once for its paragraphs. */
export class StoryRuns {
    readonly units: readonly string[];
    readonly regulars: readonly Regular[];

    constructor(story: TextStory) {
        this.units = storyUnits(story);
        this.regulars = regularsOf(story);
    }
}

/**
 * The paragraph `paragraph`, `placed` in a story whose runs are `runs`,
 * read for its properties as `laid` lays it out, `reading` its doc type's
 * way: where it is, its own fields `own`, its properties in effect, those set
 * on it, and its runs. Its values are absent where it isn't laid out.
 */
export function paragraphPropertiesRead<Tag, Own extends object>(
    placed: PlacedBlock,
    paragraph: TextParagraph,
    runs: StoryRuns,
    laid: LaidOutText<Tag> | undefined,
    reading: PropertiesReading,
    own: Own,
): ParagraphPropertiesRead & Own {
    const [start, end] = [placed.start.offset, placed.end.offset];
    const resolved = laid?.paragraphProperties(start, end);
    return {
        kind: "paragraph",
        start: placed.start,
        end: placed.end,
        ...own,
        ...(resolved ? paragraphValuesOf(resolved, reading.pages) : {}),
        set: paragraphNamesOf(paragraph.properties.props, reading.paragraphNames),
        runs: runsOf(start, end, runs, laid, reading.colors),
    };
}

/** A stretch of a paragraph with one set of properties in effect, and one set on it where a run of text holds it. */
interface Piece {
    readonly start: number;
    readonly end: number;
    readonly values: CharacterValues;
    readonly set: CharacterName[] | undefined;
}

/**
 * The runs of the paragraph from `start` to short of `end`: stretches of
 * like properties in effect, as `laid` composes them, and like properties set
 * on them, `runs`' own. A stretch no run of text holds, such as a tab, takes
 * the set of the run beside it.
 */
function runsOf<Tag>(
    start: number,
    end: number,
    runs: StoryRuns,
    laid: LaidOutText<Tag> | undefined,
    colors: ColorResolver,
): RunRead[] {
    const composed = laid?.characterRuns(start, end) ?? [];
    const regulars = runs.regulars.filter((regular) => regular.end > start && regular.start < end);
    const cuts = new Set([start, end]);
    for (const run of [...composed, ...regulars]) {
        if (run.start > start && run.start < end) cuts.add(run.start);
        if (run.end > start && run.end < end) cuts.add(run.end);
    }
    const points = [...cuts].sort((a, b) => a - b);
    const pieces: Piece[] = [];
    for (let i = 0; i + 1 < points.length; i++) {
        const [from, to] = [points[i]!, points[i + 1]!];
        const run = composed.find((candidate) => candidate.start <= from && candidate.end > from);
        const regular = regulars.find((candidate) => candidate.start <= from && candidate.end > from);
        pieces.push({
            start: from,
            end: to,
            values: run ? characterValuesOf(run.properties, colors) : {},
            set: regular && characterNamesOf(regular.run.properties.props),
        });
    }
    const merged: Piece[] = [];
    for (const piece of pieces) {
        const last = merged.at(-1);
        if (last && alike(last, piece)) {
            merged[merged.length - 1] = { ...last, end: piece.end, set: last.set ?? piece.set };
        } else merged.push(piece);
    }
    return merged.map(({ start: from, end: to, values, set }) => ({
        start: { offset: from },
        end: { offset: to },
        text: runs.units.slice(from, to).join(""),
        ...values,
        set: set ?? [],
    }));
}

/** Whether `a` and `b` have their properties in effect alike, and those set on them, where both say. */
function alike(a: Piece, b: Piece): boolean {
    if (JSON.stringify(a.values) !== JSON.stringify(b.values)) return false;
    return a.set === undefined || b.set === undefined || a.set.join() === b.set.join();
}

// ---- Shapes ---------------------------------------------------------------

/** A shape's text body properties in effect, as a read gives them: what `patch_shape_text_body_properties` takes. */
export const textBodyValues = z
    .object({
        anchor: z
            .enum(["top", "middle", "bottom", "justify", "distributed"])
            .describe("Where its text sits, top to bottom."),
        insetLeft: z.number().describe("How far its text is from its left edge, in points."),
        insetRight: z.number().describe("From its right edge, in points."),
        insetTop: z.number().describe("From its top edge, in points."),
        insetBottom: z.number().describe("From its bottom edge, in points."),
        wrap: z.boolean().describe("Whether its text wraps at its width, or runs on in one line."),
        autofit: z
            .enum(["none", "shrinkText", "resizeShape"])
            .describe("What gives where its text outgrows it: nothing, its text's size, or its height."),
    })
    .describe("How its text sits in it, in effect: its own, else its placeholder's. Absent for a shape without text.");

/** The names of a shape's properties a read says are set on it. */
const SHAPE_NAMES = [
    "geometry",
    "adjust",
    "fill",
    "line",
    "anchor",
    "insetLeft",
    "insetRight",
    "insetTop",
    "insetBottom",
    "wrap",
    "autofit",
] as const;

/** A shape's properties, as a read gives them: what the shape tools take, in effect, and those set on it. */
export const shapePropertiesRead = z.object({
    id: z.string().describe("Its id."),
    name: z.string().describe("Its name."),
    kind: z.string().describe("What it is, as the reads give it."),
    geometry: z
        .string()
        .optional()
        .describe(
            "Its outline's shape, as `set_shape_geometry` takes it: a preset's name, such as `rect`, `roundRect` " +
                "or `ellipse`; or `custom`, drawn point by point, which no tool sets.",
        ),
    adjust: z
        .record(z.string(), z.number())
        .optional()
        .describe(
            "The adjust values that tune its outline's shape, by name, as `set_shape_geometry` takes them: each " +
                "its own, else its preset's default. Absent for a shape with none, such as `rect`.",
        ),
    fill: fillRead
        .optional()
        .describe(
            `${fillRead.description} On a slide, also \`slideBackground\`: the part of the slide's background behind it.`,
        ),
    line: z
        .union([
            z.literal("none"),
            z.object({
                color: paintRead.optional().describe(`Its color. ${paintRead.description}`),
                width: z.number().optional().describe("How thick it is, in points. Absent for the default."),
                dash: z
                    .string()
                    .optional()
                    .describe("Whether it's solid, dotted or dashed, as `set_shape_line` takes it."),
            }),
        ])
        .optional()
        .describe("Its outline, as `set_shape_line` takes it, or `none`."),
    textBody: textBodyValues.optional(),
    set: z
        .array(z.enum(SHAPE_NAMES))
        .describe(
            "Those of its properties set on it, by name: it inherits the rest from its placeholder or its theme's " +
                "style.",
        ),
});

/** A shape's properties, as a read gives them. */
export type ShapePropertiesRead = z.output<typeof shapePropertiesRead>;

/** The insets a text body's unset sides frame at, in points: DrawingML's default, a tenth and a twentieth of an inch. */
const DEFAULT_INSETS = { x: 7.2, y: 3.6 };

/**
 * `node` read for its properties as `layout` lays it out, its colors resolved
 * by `colors`: what it is, its properties in effect, absent where it isn't
 * laid out or has none, a group's or a table's, and those set on it.
 */
export function shapePropertiesOf(
    node: ShapeNode,
    layout: ShapesLayout | undefined,
    colors: ColorResolver,
): ShapePropertiesRead {
    const own =
        "shape" in node
            ? node.shape
            : "picture" in node
              ? node.picture
              : "connector" in node
                ? node.connector
                : undefined;
    const { id, nonVisual } = anyShape(node);
    const head = shapeHead(id, nonVisual, kindOf(node));
    const resolved = layout?.resolved(id);
    const body = "shape" in node ? layout?.textBody(id)?.properties() : undefined;
    const properties = own?.properties;
    const ownBody: TextBodyProperties = ("shape" in node && node.shape.textBody?.properties) || {};
    const set = SHAPE_NAMES.filter((name) => {
        if (name === "geometry" || name === "fill" || name === "line") return properties?.[name] != null;
        if (name === "adjust") return adjusts(properties?.geometry ?? null);
        if (name === "autofit") return ownBody.autoFit !== undefined;
        return ownBody[name] !== undefined;
    });
    return {
        id: head.id,
        name: head.name,
        kind: head.kind,
        ...(resolved ? resolvedShapeValues(resolved, colors) : {}),
        ...(body ? { textBody: textBodyValuesOf(body) } : {}),
        set,
    };
}

/** `resolved`, a shape's properties in effect, as a read gives them. */
function resolvedShapeValues(
    resolved: ResolvedShapeProperties,
    colors: ColorResolver,
): Pick<ShapePropertiesRead, "geometry" | "adjust" | "fill" | "line"> {
    const geometry =
        resolved.geometry === null
            ? "rect"
            : "preset" in resolved.geometry
              ? resolved.geometry.preset.preset
              : "custom";
    const adjust = adjustOf(resolved.geometry);
    const fill = readFill(resolved.fill, colors);
    return {
        geometry,
        ...(Object.keys(adjust).length > 0 ? { adjust } : {}),
        ...(fill !== undefined ? { fill } : {}),
        line: lineRead(resolved.line, colors),
    };
}

/** `line`, a shape's outline in effect, as a read gives it. */
function lineRead(line: PaintLine | null, colors: ColorResolver): ShapePropertiesRead["line"] {
    if (line === null || line.fill === "none") return "none";
    const color = line.fill ? colorRead(line.fill, colors) : undefined;
    const dash = line.dash === null ? "solid" : "preset" in line.dash ? line.dash.preset : "custom";
    return {
        ...(color !== undefined ? { color } : {}),
        ...(line.width !== null ? { width: hundredths(line.width) } : {}),
        dash,
    };
}

/** `body`, a shape's text body properties in effect, as a read gives them, its unset insets at their default. */
function textBodyValuesOf(body: TextBodyProperties): z.output<typeof textBodyValues> {
    const { autoFit } = body;
    return {
        anchor: body.anchor === "center" ? "middle" : (body.anchor ?? "top"),
        insetLeft: hundredths(body.insetLeft ?? DEFAULT_INSETS.x),
        insetRight: hundredths(body.insetRight ?? DEFAULT_INSETS.x),
        insetTop: hundredths(body.insetTop ?? DEFAULT_INSETS.y),
        insetBottom: hundredths(body.insetBottom ?? DEFAULT_INSETS.y),
        wrap: body.wrap !== "none",
        autofit: autoFit === "shape" ? "resizeShape" : typeof autoFit === "object" ? "shrinkText" : "none",
    };
}

/** `value` to a hundredth. */
function hundredths(value: number): number {
    return Math.round(value * 100) / 100;
}
