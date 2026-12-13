import type { PageMargins } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { recording, trackAsked, trackedBy, WORD_TRACKING } from "../../track.ts";

/** How far a page's text stands in from one edge, or a header or footer from it, in points: Word's own limit. */
const margin = z.number().min(0).max(1584);

/** The fields of page margins, each said for a description. */
const MARGINS = {
    top: "Above the text, from the page's top edge, in points.",
    right: "Right of it, from the page's right edge.",
    bottom: "Below it, from the page's bottom edge.",
    left: "Left of it, from the page's left edge.",
    header: "The header's top, from the page's top edge.",
    footer: "The footer's bottom, from the page's bottom edge.",
} as const satisfies Record<keyof PageMargins, string>;

/** A section's page margins set, those not given kept: the engine's `setSectionPageMargins`. */
export const wordprocessingSetSectionPageMargins = defineTool({
    name: "set_section_page_margins",
    description:
        "Sets the page margins of a section of a Word document, as one step to undo, as Word's Margins do: each " +
        "margin given, the others as they are, and the section's pages laid out again. get_structure gives each " +
        "section's margins. Returns the section's margins after.",
    input: z
        .strictObject({
            section: z.string().describe("The section's id, as get_structure gives it."),
            ...(Object.fromEntries(
                Object.entries(MARGINS).map(([key, said]) => [key, margin.optional().describe(said)]),
            ) as Record<keyof PageMargins, z.ZodOptional<typeof margin>>),
            ...WORD_TRACKING.input,
        })
        .refine((given: object) => Object.keys(MARGINS).some((key) => key in given), {
            message: `Give at least one margin: ${Object.keys(MARGINS).join(", ")}.`,
        }),
    output: z.object({
        margins: z
            .object(
                Object.fromEntries(Object.keys(MARGINS).map((key) => [key, z.number()])) as Record<
                    keyof PageMargins,
                    z.ZodNumber
                >,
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
        } = input as { section: string; track?: boolean } & Partial<PageMargins>;
        const properties = session.wordprocessing.model.root.section(section).properties();
        if (!properties) {
            throw new ToolError(
                "no_section",
                `The document has no section with the id ${section}: get_structure gives them.`,
            );
        }
        // Word's own where the file states none: an inch each side, half an inch to the header and footer.
        const was = properties.pageMargins ?? { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36 };
        const margins: PageMargins = { ...was, ...given };
        execute(session, { wordprocessing: { setSectionPageMargins: { section, margins } } }, revision);
        const now = session.wordprocessing.model.root.section(section).properties()?.pageMargins ?? margins;
        return { margins: now, ...trackedBy(WORD_TRACKING, revision) } as never;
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
