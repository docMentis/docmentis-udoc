import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { defineTool } from "../../../tool.ts";
import type { TextRead } from "../../../read.ts";
import { type Tracking, recording, trackAsked, trackedBy } from "../../../track.ts";
import { shortenedAll } from "../text/office.ts";
import { Finder, type OfficeBindings, inState, namedIn, placeEdit, refId } from "./office.ts";

/** Takes binding places of a template's away, keeping what they hold. */
export function unbind<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    const text = office.text;
    return defineTool({
        name: "unbind",
        description:
            "Takes the template's binding places away, as one step to undo, as the editor's Unbind does: what " +
            "each holds stays, as text a fill no longer writes. A variable keeps its placeholder, or its " +
            "default's text; a choice in text keeps the option `keep` names, and the rest of it goes; rows" +
            (office.docType === "presentation" ? ", slides and a shape stay" : " stay") +
            " whole. Returns " +
            `each text it changed, as ${text.reads} gives it now.`,
        input: z.strictObject({
            bindings: z
                .array(
                    z.strictObject({
                        id: z.string().describe("Its id, as list_bindings gives it."),
                        keep: z
                            .string()
                            .optional()
                            .describe(
                                "For a choice in text, the id of the option it keeps, or of its otherwise, as " +
                                    "list_bindings gives its `options`. Only for one.",
                            ),
                    }),
                )
                .min(1)
                .max(500)
                .describe("The binding places to take away."),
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
                const { ref } = place;
                const choice = "choice" in place.binding && "text" in ref;
                if (choice && !place.options.some((candidate) => candidate.id === keep)) {
                    const ids = place.options.map((candidate) => candidate.id).join(", ");
                    throw new ToolError(
                        "bad_keep",
                        `Choice ${id} keeps one of its options when it goes: give its id as \`keep\`, one of ${ids}.`,
                    );
                }
                if (!choice && keep !== undefined) {
                    throw new ToolError("bad_keep", `${id} isn't a choice in text: it takes no \`keep\`.`);
                }
                if ("text" in ref) {
                    const held = finder.textPlace(id)!;
                    const key = JSON.stringify(held.address);
                    const stretches = texts.get(key) ?? { address: held.address, stretches: [] };
                    texts.set(key, stretches);
                    stretches.stretches.push({ from: held.start.offset, to: held.end.offset });
                    return placeEdit(session, office, finder, place, {
                        text: { unbindText: { id, ...(keep !== undefined ? { keep } : {}) } },
                    });
                }
                if ("rows" in ref) {
                    return placeEdit(session, office, finder, place, { rows: { unbindRows: { bindingPlace: id } } });
                }
                if ("slides" in ref) {
                    return placeEdit(session, office, finder, place, {
                        slides: { unbindSlides: { bindingPlace: id } },
                    });
                }
                return placeEdit(session, office, finder, place, {
                    shape: { setShapeBinding: { ids: [id], binding: null } },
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
