import type { SectionPageMargins, SectionProperties, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { recording, trackAsked, trackedBy, WORD_TRACKING } from "../../track.ts";

/** How far a page's text stands in from one edge, or a header or footer from it, in points: Word's own limit. */
const margin = z.number().min(0).max(1584);

/** A margin the tool sets: a section's binding margin stays as it is. */
type Margin = Exclude<keyof SectionPageMargins, "gutter" | "rtlGutter">;

/** The fields of page margins, each said for a description. */
const MARGINS = {
    top: "Above the text, from the page's top edge, in points.",
    right: "Right of it, from the page's right edge.",
    bottom: "Below it, from the page's bottom edge.",
    left: "Left of it, from the page's left edge.",
    header: "The header's top, from the page's top edge.",
    footer: "The footer's bottom, from the page's bottom edge.",
} as const satisfies Record<Margin, string>;

/** Which section a tool sets: its number, counting from 1. */
const sectionNumber = z.int().min(1).describe("The section's number, counting from 1, as get_structure gives it.");

/**
 * The properties of section `section`, counting from 1. Rejects with a
 * `no_section` `ToolError` for a section there isn't.
 */
function sectionProperties(session: WasmSession, section: number): SectionProperties {
    const { root } = session.wordprocessing.model;
    const properties = root.section(section - 1).properties();
    if (!properties) {
        throw new ToolError(
            "no_section",
            `The document has no section ${section}: it has ${root.sectionCount()}, as get_structure gives them.`,
        );
    }
    return properties;
}

/** A section's page margins set, those not given kept: the engine's `patchSectionProperties`. */
export const wordprocessingSetSectionPageMargins = defineTool({
    name: "set_section_page_margins",
    description:
        "Sets the page margins of a section of a Word document, as one step to undo, as Word's Margins do: each " +
        "margin given, the others as they are, and the section's pages laid out again. get_structure gives each " +
        "section's margins. Returns the section's margins after.",
    input: z
        .strictObject({
            section: sectionNumber,
            ...(Object.fromEntries(
                Object.entries(MARGINS).map(([key, said]) => [key, margin.optional().describe(said)]),
            ) as Record<Margin, z.ZodOptional<typeof margin>>),
            ...WORD_TRACKING.input,
        })
        .refine((given: object) => Object.keys(MARGINS).some((key) => key in given), {
            message: `Give at least one margin: ${Object.keys(MARGINS).join(", ")}.`,
        }),
    output: z.object({
        margins: z
            .object(
                Object.fromEntries(Object.keys(MARGINS).map((key) => [key, z.number()])) as Record<Margin, z.ZodNumber>,
            )
            .describe("The section's margins now, in points."),
        ...WORD_TRACKING.output,
    }),
    errors: ["no_section"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, input, context) => {
        const revision = recording(session, context, trackAsked(input));
        const {
            section,
            track: _track,
            ...given
        } = input as { section: number; track?: boolean } & Partial<Pick<SectionPageMargins, Margin>>;
        const properties = sectionProperties(session, section);
        // Word's own where the file states none: an inch each side, half an inch to the header and footer.
        const was = properties.pageMargins ?? { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36 };
        const margins: SectionPageMargins = { ...was, ...given };
        execute(
            session,
            { wordprocessing: { patchSectionProperties: { section: section - 1, pageMargins: margins } } },
            revision,
        );
        const now = session.wordprocessing.model.root.section(section - 1).properties()?.pageMargins ?? margins;
        const said = Object.fromEntries((Object.keys(MARGINS) as Margin[]).map((key) => [key, now[key]]));
        return { margins: said, ...trackedBy(WORD_TRACKING, revision) } as never;
    },
});

/** Whether the document says its changes are tracked: the engine's `setTrackRevisions`. */
export const wordprocessingSetTrackRevisions = defineTool({
    name: "set_track_revisions",
    description:
        "Sets whether a Word document says its revisions are tracked, as one step to undo: Word's Track " +
        "Changes switch as the file saves it, which Word starts with when the file is opened next, so the next person's " +
        "edits are revisions, suggestions. It doesn't change whether edits here are: get_editor_state's " +
        "`trackRevisions` says that, and the editor's Review mode sets it. Returns what it's set to.",
    input: z.strictObject({
        on: z.boolean().describe("Whether the document is to say its changes are tracked."),
    }),
    output: z.object({ on: z.boolean().describe("Whether the document now says its changes are tracked.") }),
    errors: [],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, { on }) => {
        session.execute({ wordprocessing: { setTrackRevisions: { trackRevisions: on } } });
        return { on };
    },
});

/** The slots a section names a header or a footer in, as get_structure gives them. */
const SLOT = z
    .enum(["default", "first", "even"])
    .default("default")
    .describe(
        "Which: `default` for its pages but those the two others take; `first` for its first page, where " +
            "get_structure's `differentFirstPage` gives it its own; `even` for its even pages, where " +
            "`differentOddAndEvenPages` gives them their own. One in a slot that isn't in use doesn't show.",
    );

/**
 * A section given a header or a footer of its own, `band` says which, as
 * Word's Edit Header makes one: the engine's `createHeader` or `createFooter`.
 */
function createBand<Band extends "header" | "footer">(band: Band) {
    const command = band === "header" ? "createHeader" : "createFooter";
    const code = band === "header" ? "has_header" : "has_footer";
    return defineTool({
        name: `create_${band}` as `create_${Band}`,
        description:
            `Gives a section of a Word document a ${band} of its own, as one step to undo, as Word's Edit ` +
            `${band === "header" ? "Header" : "Footer"} makes one. insert_text and the other text, table and ` +
            `shape tools edit it at \`at: [{ ${band}: id }]\`, and the section's pages show it. Where the ` +
            `section showed the ${band} of a section before it, it shows its own after, a copy of that one, as ` +
            `turning off Link to Previous does, and the sections after it that show the section's show this ` +
            `one; where it showed none, its own is an empty paragraph in Word's ${band} style, where the ` +
            `document defines it. get_structure gives each section's own ${band}s by slot. Returns the ` +
            `${band}'s id.`,
        input: z.strictObject({
            section: sectionNumber,
            slot: SLOT,
        }),
        output: z.object({
            [band]: z.string().describe(`The ${band}'s id, as \`at\`'s \`{ ${band} }\` step takes it.`),
        } as Record<Band, z.ZodString>),
        errors: ["no_section", code],
        readOnly: false,
        docTypes: ["wordprocessing"],
        run: async (session, { section, slot }) => {
            const properties = sectionProperties(session, section);
            const held = (band === "header" ? properties.headers : properties.footers).find(
                ({ kind }) => kind === slot,
            );
            if (held) {
                throw new ToolError(
                    code,
                    `Section ${section} has a ${band} of its own in the ${slot} slot already, ${held.id}: the text ` +
                        `tools edit it at \`at: [{ ${band}: "${held.id}" }]\`.`,
                );
            }
            const outcome = session.execute({
                wordprocessing: { [command]: { section: section - 1, kind: slot } },
            } as UDocCommand);
            const made =
                outcome && "wordprocessing" in outcome
                    ? (outcome.wordprocessing as Record<string, { header?: string; footer?: string } | undefined>)
                    : undefined;
            const id = band === "header" ? made?.headerInserted?.header : made?.footerInserted?.footer;
            if (id === undefined) throw new Error(`The engine made the section no ${band}.`);
            return { [band]: id } as never;
        },
    });
}

/** A section given a header of its own: the engine's `createHeader`. */
export const wordprocessingCreateHeader = createBand("header");

/** A section given a footer of its own: the engine's `createFooter`. */
export const wordprocessingCreateFooter = createBand("footer");
