import * as z from "zod";

import { defineTool } from "../../../tool.ts";
import { type OfficeBindings, bindingListed, dataOf, listed, stateOf } from "./office.ts";

/** What the data a document binds must hold, as the engine's schema says it: a getter's, as it nests. */
export const bindingSchema: z.ZodType = z
    .union([
        z.object({ text: z.object({ values: z.array(z.string()) }) }),
        z.literal("bool"),
        z.object({
            get array() {
                return z.object({ item: bindingSchema.optional() });
            },
        }),
        z.object({
            get object() {
                return z.object({ properties: z.record(z.string(), bindingSchema) });
            },
        }),
    ])
    .meta({ id: "BindingSchema" });

/** The fields of what a tool answers of a document's bindings, in `office`'s documents. */
export function bindingsNow(office: OfficeBindings) {
    return {
        state: z
            .enum(["plain", "template", "instance"])
            .describe(
                `What the ${office.noun} is: \`plain\`; a \`template\`, whose binding places a fill writes from ` +
                    `data; or an \`instance\`, a ${office.noun} filled from a template's data, which a refresh fills ` +
                    "again.",
            ),
        schema: bindingSchema.describe(
            "What the data must hold, as the bindings imply it, from its root, an `object`: each name's `text`, " +
                "with the `values` a choice tells apart; `bool`, for a condition; an `array`, for a repeat, of its " +
                "`item`; or an `object` of more.",
        ),
        data: z
            .record(z.string(), z.unknown())
            .optional()
            .describe(
                "The data it keeps: a template's sample data, or the data an instance was last filled with. Absent " +
                    "for none.",
            ),
        bindings: z
            .array(bindingListed(office))
            .describe(
                "In a template or an instance, each binding place, in the order the text reads, a table's rows' " +
                    "before its cells'; in a plain " +
                    `${office.noun}, each tag in its text that will become one, and each that's wrong, as ` +
                    "make_template reads them.",
            ),
    };
}

/** What `office`'s document `session` is on binds, as a tool answers it. */
export function bindingsOf(session: Parameters<OfficeBindings["report"]>[0], office: OfficeBindings) {
    const automation = office.automation(session);
    const report = office.report(session);
    const data = dataOf(automation);
    return {
        state: stateOf(automation),
        schema: report.schema,
        ...(data !== undefined ? { data } : {}),
        bindings: listed(session, office, report),
    };
}

/** Lists the bindings of a Word document or a presentation, in any of its three states. */
export function listBindings(office: OfficeBindings) {
    return defineTool({
        name: "list_bindings",
        description:
            `Lists the ${office.noun}'s bindings, the data they need and the data it keeps. In a template or an ` +
            "instance, each binding place, the text, rows" +
            (office.docType === "presentation" ? ", shape or slides" : "") +
            " a fill writes from data: its `id`, which the rebind_ and unbind_ tools of its domain take, its tag, the `path` in the data " +
            "it binds, where it is and what's wrong with it. In a plain " +
            `${office.noun}, each tag written in its text, \`{{client.name}}\` say, as make_template will read ` +
            "it, with what's wrong with any: check them before making it a template. `schema` is what the data " +
            "must hold, as the bindings imply it, and `data` a template's sample data or what an instance was " +
            "last filled with.",
        input: z.strictObject({}),
        output: z.object(bindingsNow(office)),
        readOnly: true,
        docTypes: [office.docType],
        run: async (session) => bindingsOf(session, office) as never,
    });
}
