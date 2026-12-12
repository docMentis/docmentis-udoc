import type { TextNumberingInstanceId, TextStory, Theme, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import {
    characterValues,
    characterValuesSet,
    type OwnResolving,
    pageParagraphValues,
    paragraphValues,
    paragraphValuesSet,
} from "../../read-properties.ts";
import { gridOf } from "../../table.ts";
import { blocksOf, regularsOf } from "../../text.ts";
import { defineTool } from "../../tool.ts";

/** The paragraph properties a style sets, as list_styles gives them. */
const paragraphSet = z
    .object({ ...paragraphValues, ...pageParagraphValues })
    .describe(
        "The paragraph properties it sets itself, by the names and in the vocabulary patch_paragraph_properties " +
            "takes them: its space before and after where it sets them in points. Absent where it sets none.",
    );

/** The character properties a style sets, as list_styles gives them. */
const characterSet = z
    .object(characterValues)
    .describe(
        "The character properties it sets itself, by the names and in the vocabulary patch_character_properties " +
            "takes them. Absent where it sets none.",
    );

/** A style, as list_styles gives it. */
const styleRead = z.object({
    name: z.string().describe("Its name, as apply_paragraph_style takes a paragraph style's and read_text gives it."),
    kind: z
        .enum(["paragraph", "character"])
        .describe("A paragraph style, which a paragraph is in, or a character style, which a run of text is in."),
    basedOn: z
        .string()
        .optional()
        .describe(
            "The style it's based on, by name, which it inherits what it doesn't set from. Absent for one based " +
                "on none, which inherits from the document's defaults.",
        ),
    default: z
        .literal(true)
        .optional()
        .describe("Whether it's the default paragraph style, which a paragraph given none is in."),
    gallery: z.literal(true).optional().describe("Whether Word's style gallery offers it."),
    next: z.string().optional().describe("The style a paragraph typed after one in it is in, by name."),
    used: z
        .int()
        .min(1)
        .optional()
        .describe(
            "How many paragraphs of the body are in it, its tables' too, or for a character style how many runs " +
                "of text. Absent for none.",
        ),
    paragraph: paragraphSet.optional(),
    character: characterSet.optional(),
});

/** A style, as list_styles gives it. */
type StyleRead = z.output<typeof styleRead>;

/** Lists a Word document's styles. */
export const wordprocessingListStyles = defineTool({
    name: "list_styles",
    description:
        "Lists the document's paragraph and character styles: each one's name, the style it's based on, what it " +
        "sets itself, and how much of the body is in it; and the document's defaults, which a style based on " +
        "none inherits. What a style sets comes by the names and in the vocabulary patch_paragraph_properties " +
        "and patch_character_properties take, as read_text_properties gives a paragraph's: a paragraph in a " +
        "style takes what the style sets, then its own, which read_text_properties' `set` names. " +
        "apply_paragraph_style puts paragraphs in a paragraph style.",
    input: z.strictObject({}),
    output: z.object({
        defaults: z
            .object({ paragraph: paragraphSet.optional(), character: characterSet.optional() })
            .describe("The document's defaults: what its text has where no style or text of its own says."),
        styles: z.array(styleRead).describe("Its styles, its paragraph styles first, each in the order it lists them."),
    }),
    errors: [],
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session) => {
        const { model } = session.wordprocessing;
        const styles = model.styles.dump();
        const theme = model.theme.dump();
        const resolving: OwnResolving = {
            colors: (color) => model.resolveColor(color),
            font: (font) => ("named" in font ? font.named.name : themeFont(theme, font.theme.collection)),
            list: (numbering, level) =>
                typeof numbering === "object" && "reference" in numbering
                    ? model.numbering.level(numbering.reference as TextNumberingInstanceId, level)
                    : typeof numbering === "object"
                      ? numbering.inline
                      : undefined,
        };
        const summaries = new Map(session.paragraphStyleSummaries().map((summary) => [summary.id, summary]));
        const paragraphNames = new Map(styles.paragraph.map(({ id, name }) => [id, name ?? id]));
        const characterNames = new Map(styles.character.map(({ id, name }) => [id, name ?? id]));
        const used = usage(session, styles.defaultParagraph ?? undefined);
        const paragraphs = styles.paragraph.map((style): StyleRead => {
            const summary = summaries.get(style.id);
            return {
                name: style.name ?? style.id,
                kind: "paragraph",
                ...named("basedOn", style.basedOn, paragraphNames),
                ...(summary?.default ? { default: true as const } : {}),
                ...(summary?.inGallery ? { gallery: true as const } : {}),
                ...named("next", style.next, paragraphNames),
                ...counted(used.paragraphs.get(style.id)),
                ...given("paragraph", paragraphValuesSet(style.paragraph.props, resolving, true)),
                ...given("character", characterValuesSet(style.character.props, resolving)),
            };
        });
        const characters = styles.character.map(
            (style): StyleRead => ({
                name: style.name ?? style.id,
                kind: "character",
                ...named("basedOn", style.basedOn, characterNames),
                ...counted(used.runs.get(style.id)),
                ...given("character", characterValuesSet(style.character.props, resolving)),
            }),
        );
        const defaults = styles.documentDefaults;
        return {
            defaults: {
                ...given("paragraph", paragraphValuesSet(defaults.paragraph?.props ?? [], resolving, true)),
                ...given("character", characterValuesSet(defaults.character.props, resolving)),
            },
            styles: [...paragraphs, ...characters],
        };
    },
});

/** The typeface `theme`'s `collection` gives Latin text: its headings' or its body's. */
function themeFont(theme: Theme | undefined, collection: "major" | "minor"): string | undefined {
    const name = theme?.fonts[collection].latin.name;
    return name ? name : undefined;
}

/** `field` naming the style `id` names, by its name in `names`, where it names one. */
function named<Field extends string>(
    field: Field,
    id: string | null,
    names: ReadonlyMap<string, string>,
): { [Key in Field]?: string } {
    return id === null ? {} : ({ [field]: names.get(id) ?? id } as { [Key in Field]?: string });
}

/** `count` as `used` gives it: absent for none. */
function counted(count: number | undefined): { used?: number } {
    return count ? { used: count } : {};
}

/** `field` holding `values`, where they hold any. */
function given<Field extends string, Values extends object>(field: Field, values: Values): { [Key in Field]?: Values } {
    return Object.keys(values).length > 0 ? ({ [field]: values } as { [Key in Field]?: Values }) : {};
}

/**
 * How many of the body's paragraphs, its tables' too, are in each paragraph
 * style, one given none in `fallback`, the default; and how many runs of text
 * are in each character style.
 */
function usage(
    session: WasmSession,
    fallback: string | undefined,
): { paragraphs: Map<string, number>; runs: Map<string, number> } {
    const paragraphs = new Map<string, number>();
    const runs = new Map<string, number>();
    const add = (counts: Map<string, number>, id: string | undefined) => {
        if (id !== undefined) counts.set(id, (counts.get(id) ?? 0) + 1);
    };
    const count = (story: TextStory) => {
        for (const { block } of blocksOf(story)) {
            if ("table" in block) {
                for (const row of gridOf(block.table.table, "", "").rows) for (const cell of row.cells) count(cell);
                continue;
            }
            const style = block.paragraph.properties.props.find((prop) => "styleRef" in prop);
            add(paragraphs, style && "styleRef" in style ? style.styleRef : fallback);
        }
        for (const { run } of regularsOf(story)) {
            const style = run.properties.props.find((prop) => "styleRef" in prop);
            if (style && "styleRef" in style) add(runs, style.styleRef);
        }
    };
    const { root } = session.wordprocessing.model;
    for (const section of root.sectionIds()) {
        const story = root.section(section).story();
        if (story) count(story);
    }
    return { paragraphs, runs };
}
