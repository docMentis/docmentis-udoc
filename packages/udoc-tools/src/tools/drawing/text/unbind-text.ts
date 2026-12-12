import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { defineTool } from "../../../tool.ts";
import type { TextRead } from "../../../read.ts";
import { type Tracking, recording, trackAsked, trackedBy } from "../../../track.ts";
import {
    Finder,
    type OfficeBindings,
    TEXT_DOMAIN,
    inDomain,
    inState,
    namedIn,
    placeEdit,
    refId,
    unbindFor,
} from "../automation/office.ts";
import { shortenedAll } from "./office.ts";

/** Takes binding places in a template's text away, keeping what they hold: the engine's UnbindText. */
export function unbindText<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    const text = office.text;
    return defineTool({
        name: "unbind_text",
        description:
            "Takes the template's binding places in text away, as one step to undo, as the editor's Unbind " +
            "does: what each holds stays, as text a fill no longer writes. A variable keeps its placeholder, or " +
            "its default's text; a choice keeps the option `keep` names, and the rest of it goes. unbind_rows" +
            (office.docType === "presentation" ? " and unbind_slides take rows' and slides'" : " takes rows'") +
            `. Returns each text it changed, as ${text.reads} gives it now.`,
        input: z.strictObject({
            bindings: z
                .array(
                    z.strictObject({
                        id: z.string().describe("Its id, as list_bindings gives it."),
                        keep: z
                            .string()
                            .optional()
                            .describe(
                                "For a choice, the id of the option it keeps, or of its otherwise, as " +
                                    "list_bindings gives its `options`. Only for one.",
                            ),
                    }),
                )
                .min(1)
                .max(500)
                .describe("The binding places in text to take away."),
            ...text.tracking.input,
        }),
        output: z.object({
            texts: z.array(text.text).describe(`Each text it changed, as ${text.reads} gives it now.`),
            more: z
                .int()
                .min(1)
                .optional()
                .describe("How many more blocks it changed, left out to keep its answer short."),
            ...text.tracking.output,
        }),
        errors: ["not_template", "no_binding", "bad_keep", "untrackable"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(session, office, "template", "only a template's binding places are taken away.");
            const revision = recording(session, context, trackAsked(input));
            const { bindings } = input as { bindings: { id: string; keep?: string | undefined }[] };
            const report = office.report(session);
            const finder = new Finder(session, office);
            const texts = new Map<string, { address: object; stretches: { from: number; to: number }[] }>();
            const commands = bindings.map(({ id, keep }) => {
                const { place, option } = namedIn(report, id);
                if (option) {
                    throw new ToolError(
                        "no_binding",
                        `${id} is an option of choice ${refId(place.ref)}: take the choice away, \`keep\` naming it.`,
                    );
                }
                inDomain(place, TEXT_DOMAIN, id, "a binding place", unbindFor);
                const choice = "choice" in place.binding;
                if (choice && !place.options.some((candidate) => candidate.id === keep)) {
                    const ids = place.options.map((candidate) => candidate.id).join(", ");
                    throw new ToolError(
                        "bad_keep",
                        `Choice ${id} keeps one of its options when it goes: give its id as \`keep\`, one of ${ids}.`,
                    );
                }
                if (!choice && keep !== undefined) {
                    throw new ToolError("bad_keep", `${id} isn't a choice: it takes no \`keep\`.`);
                }
                const held = finder.textPlace(id)!;
                const key = JSON.stringify(held.address);
                const stretches = texts.get(key) ?? { address: held.address, stretches: [] };
                texts.set(key, stretches);
                stretches.stretches.push({ from: held.start.offset, to: held.end.offset });
                return placeEdit(session, office, finder, place, {
                    text: { unbindText: { id, ...(keep !== undefined ? { keep } : {}) } },
                });
            });
            executeAll(session, commands, revision);
            const now = shortenedAll(
                [...texts.values()].map(({ address, stretches }) =>
                    text.readText(session, address as never, stretches),
                ),
            );
            return { ...now, ...trackedBy(text.tracking, revision) } as never;
        },
    });
}
