import * as z from "zod";

import { kindOf } from "../../../binding.ts";
import { inOneStep } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, recorded, recording, trackAsked, trackedBy } from "../../../track.ts";
import { choicesNow, choicesRead } from "../automation/choices.ts";
import { Finder, type OfficeBindings, inState, namedIn, placeEdit, refId } from "../automation/office.ts";

/** Moves an option of a choice in text before another: the engine's `reorderTextBindingOption`. */
export function reorderTextBindingOption<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    const text = office.text;
    return defineTool({
        name: "reorder_text_binding_option",
        description:
            "Moves an option of a choice in text, with what it holds, before another option of the same choice, " +
            "or before its otherwise, as one step to undo: the choice keeps the first option whose values match, " +
            "so order decides which one a value two match keeps. The otherwise stays last. A choice of rows" +
            (office.docType === "presentation" ? " or slides" : "") +
            " can't be reordered. Returns the choice, as list_bindings gives it now, with the text it's in, as " +
            `${text.reads} gives it.`,
        input: z.strictObject({
            option: z.string().describe("The option's id, as list_bindings gives a choice's `options`."),
            before: z
                .string()
                .optional()
                .describe(
                    "The id of the option of the same choice it goes before. Absent for last, before its otherwise.",
                ),
            ...text.tracking.input,
        }),
        output: z.object(choicesNow(office)),
        errors: ["not_template", "no_binding", "untrackable"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(session, office, "template", "only a template's choices have options.");
            const revision = recording(session, context, trackAsked(input));
            const { option, before } = input as { option: string; before?: string };
            const report = office.report(session);
            const { place, option: moved } = namedIn(report, option);
            if (!moved || kindOf(moved.binding) === "otherwise") {
                throw new ToolError(
                    "no_binding",
                    `${option} isn't a choice's option: list_bindings gives each choice's \`options\`; its ` +
                        "otherwise stays last.",
                );
            }
            if (!("text" in place.ref)) {
                throw new ToolError(
                    "no_binding",
                    `${option} is an option of a choice of ${"rows" in place.ref ? "rows" : "slides"}, whose ` +
                        "options can't be reordered: only a choice in text's can.",
                );
            }
            if (before !== undefined) {
                const target = place.options.find((candidate) => candidate.id === before);
                if (!target || kindOf(target.binding) === "otherwise" || before === option) {
                    throw new ToolError(
                        "no_binding",
                        `${before} isn't another option of the choice ${option} is in: its options are ` +
                            `${place.options
                                .filter((candidate) => kindOf(candidate.binding) !== "otherwise")
                                .map(({ id }) => id)
                                .join(", ")}.`,
                    );
                }
            }
            const finder = new Finder(session, office);
            const command = placeEdit(session, office, finder, place, {
                text: { reorderTextBindingOption: { option, ...(before !== undefined ? { before } : {}) } },
            });
            inOneStep(session, () => session.execute(revision ? recorded(command, revision) : command));
            const choices = new Set([refId(place.ref)]);
            return { ...choicesRead(session, office, choices), ...trackedBy(text.tracking, revision) } as never;
        },
    });
}
