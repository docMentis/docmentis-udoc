import type { ShapeTree, Theme, ThemeFontCollection, ThemeSchemeColorPalette, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { automationRead, automationSaid } from "../../automation.ts";
import { shapesOf } from "../../shapes.ts";
import { bodyStory, oneLine, storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { showLoops } from "./slide-show.ts";

/** A theme's typefaces for one kind of text, by the script they set. */
const fonts = z.object({
    latin: z.string().describe("Latin, Greek and Cyrillic text's."),
    eastAsian: z.string().optional().describe("East Asian text's. Absent where the theme names none."),
    complexScript: z
        .string()
        .optional()
        .describe("Arabic, Hebrew and other complex scripts' text's. Absent where the theme names none."),
});

/** A color as `#rrggbb`. */
const color = z.string().describe("As `#rrggbb`.");

/**
 * A presentation's structure: its slides in order, each with its title, its
 * slide layout and whether it's hidden, the themes they take, what groups and
 * plays them, and whether it's a template.
 */
export const presentationGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the presentation's structure without its content: every slide in order, by number and id, with " +
        "its title, its slide layout and whether it's hidden; the theme's fonts and colors, which text and shapes " +
        "take where they set none of their own; the sections the slides are grouped in and the custom shows; the " +
        "slide size; whether the slide show loops; and whether it's a template, or an instance made from one. Call it first, to find your way " +
        "around and decide what to read. It reads every slide, so on a large presentation it takes a moment. " +
        "Others may be adding, moving and deleting slides as you work, which changes a slide's number but never " +
        "its id.",
    input: z.strictObject({}),
    output: z.object({
        slideSize: z
            .object({ width: z.number(), height: z.number() })
            .optional()
            .describe("Every slide's size, in points, 72 to the inch. Absent where the file gives none."),
        firstSlideNumber: z
            .int()
            .min(0)
            .optional()
            .describe(
                "The number people see on the first slide, from which the rest count on, where it isn't 1. Where it " +
                    "is 5, the slide they call 7 has the `n` 3: tell them the numbers they see, and give the tools `n`.",
            ),
        themes: z
            .array(
                z.object({
                    n: z.int().min(1).describe("Its number, counting from 1, as a slide's `theme` names it."),
                    name: z.string().describe("The theme's name, such as `Office Theme`."),
                    fonts: z.object({
                        headings: fonts.describe("What titles take."),
                        body: fonts.describe("What other text takes."),
                    }),
                    colors: z
                        .object({
                            text1: color,
                            background1: color,
                            text2: color,
                            background2: color,
                            accent1: color,
                            accent2: color,
                            accent3: color,
                            accent4: color,
                            accent5: color,
                            accent6: color,
                            hyperlink: color,
                            followedHyperlink: color,
                        })
                        .optional()
                        .describe(
                            "Its theme colors, as the color pickers offer them on its first slide, the first four as " +
                                "`Text 1`. Absent where no slide takes it.",
                        ),
                }),
            )
            .describe(
                "The themes of the presentation's slide masters, in their order, one for most presentations: what " +
                    "text and shapes take where they set no font or color of their own, and what a theme color " +
                    "such as `Accent 1` is. Empty where no theme loads.",
            ),
        automation: automationSaid("presentation"),
        sections: z
            .array(
                z.object({
                    id: z.string().describe("Its id, which the section tools take."),
                    name: z.string(),
                    from: z.int().min(1).optional().describe("Its first slide's number. Absent for an empty section."),
                    to: z.int().min(1).optional().describe("Its last slide's number. Absent for an empty section."),
                }),
            )
            .optional()
            .describe("The sections the slides are grouped in, in order. Absent for a presentation without sections."),
        customShows: z
            .array(
                z.object({
                    name: z.string(),
                    slides: z.array(z.int().min(1)).describe("The numbers of the slides it shows, in its order."),
                }),
            )
            .optional()
            .describe(
                "Named orders of some of the slides, which a slide show can show instead of the whole " +
                    "presentation. Absent for a presentation without any.",
            ),
        loops: z
            .literal(true)
            .optional()
            .describe(
                "Present where the slide show starts again after its last slide, until someone ends it, which " +
                    "patch_slide_show sets.",
            ),
        slides: z.array(
            z.object({
                n: z
                    .int()
                    .min(1)
                    .describe(
                        "Its number, counting from 1, which the other tools take. People see the same number, " +
                            "unless there is a `firstSlideNumber`.",
                    ),
                id: z.string().describe("Its id, which stays the same as slides are added, moved and deleted."),
                title: z
                    .string()
                    .optional()
                    .describe("The text of its title, on one line. Absent for a slide without one."),
                layout: z
                    .string()
                    .optional()
                    .describe("The name of the slide layout it's built on, such as `Title and Content`."),
                theme: z
                    .int()
                    .min(1)
                    .optional()
                    .describe("The number of the theme it takes. Absent where the presentation has one theme."),
                hidden: z.literal(true).optional().describe("Present for a slide the slide show skips."),
            }),
        ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session) => {
        const { root, automation, slideMasters } = session.presentation.model;
        const ids = root.slideIds();
        const numbers = new Map(ids.map((id, index) => [id, index + 1]));
        // A slide deleted since stays named by a show until a save drops it.
        const numbered = (ids: readonly string[]) => ids.flatMap((id) => numbers.get(id) ?? []);
        const slideSize = root.slideSize();
        const firstSlideNumber = root.firstSlideNumber();
        const sections = root.slideSectionList().sections.map(({ id, name, slideIds }) => {
            const slides = numbered(slideIds);
            return slides.length === 0
                ? { id, name }
                : { id, name, from: Math.min(...slides), to: Math.max(...slides) };
        });
        const customShows = root.customShows().map(({ name, slideIds }) => ({ name, slides: numbered(slideIds) }));
        const { themes, layouts } = themesOf(session, slideMasters.summary());
        const slides = ids.map((id, index) => {
            const slide = session.presentation.model.slide(id);
            const layout = layouts.get(slide.slideLayoutId());
            const theme = layout?.theme;
            // A theme's colors are those its first slide's color pickers offer.
            if (theme && !theme.colors) {
                const palette = slide.themePalette();
                if (palette) theme.colors = colorsOf(palette);
            }
            const title = titleOf(session.presentation.model.shapeTree({ slide: id }).dump());
            return {
                n: index + 1,
                id,
                ...(title ? { title } : {}),
                ...(layout?.name !== undefined ? { layout: layout.name } : {}),
                ...(themes.length > 1 && theme ? { theme: theme.n } : {}),
                ...(slide.hidden() ? { hidden: true as const } : {}),
            };
        });
        return {
            ...(slideSize !== undefined ? { slideSize: { width: slideSize.width, height: slideSize.height } } : {}),
            ...(firstSlideNumber !== 1 ? { firstSlideNumber } : {}),
            themes,
            ...automationRead(automation.dump()),
            ...(sections.length > 0 ? { sections } : {}),
            ...(customShows.length > 0 ? { customShows } : {}),
            ...(showLoops(session).loops ? { loops: true as const } : {}),
            slides,
        };
    },
});

/** A theme as get_structure tells it, its colors once a slide shows them. */
interface ToldTheme {
    n: number;
    name: string;
    fonts: { headings: z.infer<typeof fonts>; body: z.infer<typeof fonts> };
    colors?: Omit<ThemeSchemeColorPalette, "name">;
}

/**
 * The themes of `masters`, numbered in their order, those that load, and each
 * slide layout's name and the theme of its master, by its id.
 */
function themesOf(
    session: WasmSession,
    masters: ReturnType<WasmSession["presentation"]["model"]["slideMasters"]["summary"]>,
) {
    const themes: ToldTheme[] = [];
    const layouts = new Map<string, { name?: string; theme?: ToldTheme }>();
    for (const master of masters) {
        const theme = themeOf(session, master.id);
        const told = theme && { n: themes.length + 1, name: theme.name, fonts: fontsOf(theme) };
        if (told) themes.push(told);
        for (const { id, name } of master.slideLayouts) {
            layouts.set(id, { ...(name !== null ? { name } : {}), ...(told ? { theme: told } : {}) });
        }
    }
    return { themes, layouts };
}

/** The theme slide master `id` takes, or none where it fails to load. */
function themeOf(session: WasmSession, id: string): Theme | undefined {
    try {
        return session.presentation.model.slideMaster(id).theme.dump();
    } catch {
        return undefined;
    }
}

/** `theme`'s fonts: its heading fonts and its body fonts, each script's that it names. */
function fontsOf({ fonts: { major, minor } }: Theme): ToldTheme["fonts"] {
    const scripts = ({ latin, eastAsian, complexScript }: ThemeFontCollection): z.infer<typeof fonts> => ({
        latin: latin.name,
        ...(eastAsian.name ? { eastAsian: eastAsian.name } : {}),
        ...(complexScript.name ? { complexScript: complexScript.name } : {}),
    });
    return { headings: scripts(major), body: scripts(minor) };
}

/** `palette`'s twelve colors, without its scheme's name. */
function colorsOf({ name: _scheme, ...colors }: ThemeSchemeColorPalette): Omit<ThemeSchemeColorPalette, "name"> {
    return colors;
}

/** The text of a slide's first title placeholder that holds any, a title slide's included, on one line. */
function titleOf(tree: ShapeTree | undefined): string | undefined {
    for (const { nonVisual, textBody } of tree ? shapesOf(tree) : []) {
        const kind = nonVisual.placeholder?.kind;
        const story = bodyStory(textBody);
        if ((kind === "title" || kind === "centeredTitle") && story) {
            const title = oneLine(storyText(story));
            if (title) return title;
        }
    }
    return undefined;
}
