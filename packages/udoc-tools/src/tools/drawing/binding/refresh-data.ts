import type { WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { dataMatched } from "../../../binding.ts";
import { execute } from "../../../edit.ts";
import { changedNow } from "../../../settle.ts";
import { bindingRangesIn, engineText } from "../../../text.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import type { Tracking } from "../../../track.ts";
import { addressIn, shortenedAll } from "../text/office.ts";
import { bindingData } from "./make-template.ts";
import { type OfficeBindings, automationEdit, inState } from "./office.ts";
import { dataMatch } from "./set-sample-data.ts";

/** The texts of `office`'s document, each by its address, as a key, with what it says now. */
function textsNow(session: WasmSession, office: OfficeBindings): Map<string, string> {
    return new Map(
        Array.from(office.texts(session), ({ address, story }) => [JSON.stringify(address), engineText(story)]),
    );
}

/** Fills an instance again, from new data. */
export function refreshData<Read extends TextRead<unknown, unknown>>(
    office: OfficeBindings<z.ZodRawShape, Tracking, Read>,
) {
    return defineTool({
        name: "refresh_data",
        description:
            "Fills the instance again from `data`, as the editor's Refresh does, as one step to undo: each " +
            "binding place is written again from it, and every edit made around them stays. An edit inside one is " +
            "lost, so change a bound value through its data, as list_bindings gives what the instance was last " +
            "filled with, and refresh. Take new data only from the person, or a tool that reads it: never make a " +
            "value up. Returns each text it changed, as " +
            `${office.text.reads} gives it now, and how the data matches what the bindings need.`,
        input: z.strictObject({
            data: bindingData.describe(
                "The data, whole, in place of what the instance was filled with: list_bindings' `data` with the " +
                    "values changed, or new data with the paths its `schema` says.",
            ),
        }),
        output: z.object({
            texts: z
                .array(office.text.text)
                .describe(
                    `Each text it changed, as ${office.text.reads} gives it now, laid out: its \`at\`, how it ` +
                        "fits its box, and the blocks of it binding places are in.",
                ),
            more: z
                .int()
                .min(1)
                .optional()
                .describe(
                    "How many more blocks it changed, left out to keep its answer short. Absent where it gave them all.",
                ),
            ...dataMatch,
        }),
        errors: ["not_instance", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, { data }, context) => {
            inState(
                session,
                office,
                "instance",
                "only an instance is filled again. Filling a template makes a new document, an instance of it, " +
                    "which is the host's to make.",
            );
            const before = textsNow(session, office);
            execute(session, automationEdit({ applyData: { data: data as never } }));
            const changed = Array.from(office.texts(session)).filter(
                ({ address, story }) => before.get(JSON.stringify(address)) !== engineText(story),
            );
            const now = await changedNow(session, context, office.text.reads, () =>
                shortenedAll(
                    changed.map(({ address, story }) => {
                        const stretches = [...bindingRangesIn(story).values()].map(({ start, end }) => ({
                            from: start,
                            to: end,
                        }));
                        return office.text.readText(session, addressIn(office.text, address) as never, stretches);
                    }),
                ),
            );
            return { ...now, ...dataMatched(office.report(session).schema, data) } as never;
        },
    });
}
