import type { SlideSectionCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { slidesNamed } from "./slides.ts";

/** What a section tool answers: the deck's sections after, as get_structure gives them. */
const sectionsNow = z.object({
    sections: z
        .array(
            z.object({
                id: z.string(),
                name: z.string(),
                from: z.int().min(1).optional().describe("Its first slide's number. Absent for an empty section."),
                to: z.int().min(1).optional().describe("Its last slide's number. Absent for an empty section."),
            }),
        )
        .describe("The sections the slides are grouped in now, in order, as get_structure gives them. Empty for none."),
});

/** The deck's sections, as get_structure gives them. */
function sectionsOf(session: WasmSession): z.output<typeof sectionsNow> {
    const { root } = session.presentation.model;
    const numbers = new Map(root.slideIds().map((id, index) => [id, index + 1]));
    return {
        sections: root.slideSectionList().sections.map(({ id, name, slideIds }) => {
            const slides = slideIds.flatMap((slide) => numbers.get(slide) ?? []);
            return slides.length === 0
                ? { id, name }
                : { id, name, from: Math.min(...slides), to: Math.max(...slides) };
        }),
    };
}

/** `command`, run on the deck's sections. */
function editSections(session: WasmSession, command: SlideSectionCommand): void {
    session.execute({ presentation: { editSlideSection: { command } } });
}

/**
 * The ids `ids` of the deck's sections, each once. Rejects with a
 * `no_section` `ToolError` naming every id the deck has no section by.
 */
function sectionsNamed(session: WasmSession, ids: readonly string[]): string[] {
    const held = new Set(session.presentation.model.root.slideSectionList().sections.map(({ id }) => id));
    const unknown = ids.filter((id) => !held.has(id));
    if (unknown.length > 0) {
        throw new ToolError(
            "no_section",
            `The presentation has no section with the id ${unknown.join(", ")}: get_structure lists its sections.`,
        );
    }
    return [...new Set(ids)];
}

/** A section started at a slide: the engine's `createSlideSection`. */
export const presentationCreateSlideSection = defineTool({
    name: "create_slide_section",
    description:
        "Starts a section of the slides, as one step to undo, as the editor's Add Section does: named `name`, " +
        "starting at slide `at` and holding it and the slides after it in the section it was in. A presentation " +
        "without sections first gets a Default Section holding the slides before it. Returns the sections after.",
    input: z.strictObject({
        at: z.string().describe("The id of the slide it starts at."),
        name: z.string().min(1).describe("Its name, as the slide list shows it."),
    }),
    output: sectionsNow,
    errors: ["no_slide"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { at, name }) => {
        const [slide] = slidesNamed(session, [at]);
        editSections(session, { createSlideSection: { at: slide!, name } });
        return sectionsOf(session);
    },
});

/** A section renamed: the engine's `renameSlideSection`. */
export const presentationRenameSlideSection = defineTool({
    name: "rename_slide_section",
    description: "Renames a section of the slides, as one step to undo. Returns the sections after.",
    input: z.strictObject({
        section: z.string().describe("The section's id, as get_structure gives it."),
        name: z.string().min(1).describe("Its new name."),
    }),
    output: sectionsNow,
    errors: ["no_section"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { section, name }) => {
        const [id] = sectionsNamed(session, [section]);
        editSections(session, { renameSlideSection: { id: id!, name } });
        return sectionsOf(session);
    },
});

/** Sections deleted, their slides kept or with them: the engine's `deleteSlideSections`. */
export const presentationDeleteSlideSections = defineTool({
    name: "delete_slide_sections",
    description:
        "Deletes sections of the slides, as one step to undo, as the editor's Remove Section does: each one's " +
        "slides joining the section before it, the first section staying while another does; or with " +
        "`withSlides`, as Remove Section & Slides does, their slides deleted with them. The first section stays " +
        "while another does, but deleted with its slides; deleting every section leaves the presentation without " +
        "sections. Returns the sections after.",
    input: z.strictObject({
        sections: z.array(z.string()).min(1).describe("The sections' ids, as get_structure gives them."),
        withSlides: z.boolean().optional().describe("Whether their slides go with them. Not where not given."),
    }),
    output: sectionsNow,
    errors: ["no_section", "first_section"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { sections, withSlides }) => {
        const ids = sectionsNamed(session, sections);
        const all = session.presentation.model.root.slideSectionList().sections.map(({ id }) => id);
        if (!withSlides && ids.includes(all[0]!) && all.some((id) => !ids.includes(id))) {
            throw new ToolError(
                "first_section",
                "The first section stays while another does, its slides having no section before it to join: " +
                    "delete the others too, or it with its slides, `withSlides`.",
            );
        }
        editSections(session, { deleteSlideSections: { ids, withSlides: withSlides ?? false } });
        return sectionsOf(session);
    },
});

/** Sections moved, with their slides: the engine's `reorderSlideSections`. */
export const presentationReorderSlideSections = defineTool({
    name: "reorder_slide_sections",
    description:
        "Moves sections of the slides together, with their slides, in the order given, as one step to undo: the " +
        "first takes number `to` among the sections, the others follow it. Returns the sections after.",
    input: z.strictObject({
        sections: z
            .array(z.string())
            .min(1)
            .describe("The ids of the sections to move, in the order they're to go, as get_structure gives them."),
        to: z
            .int()
            .min(1)
            .describe("The number the first of them is to have, counting from 1. Past the last moves them to the end."),
    }),
    output: sectionsNow,
    errors: ["no_section"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { sections, to }) => {
        const ids = sectionsNamed(session, sections);
        editSections(session, { reorderSlideSections: { ids, to: to - 1 } });
        return sectionsOf(session);
    },
});
