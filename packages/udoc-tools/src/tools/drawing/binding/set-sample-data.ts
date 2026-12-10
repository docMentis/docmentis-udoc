import * as z from "zod";

import { dataMatched } from "../../../binding.ts";
import { execute } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { bindingData } from "./make-template.ts";
import { type OfficeBindings, automationEdit, inState } from "./office.ts";

/** What a tool that gives a document data answers of how it matches what the bindings need. */
export const dataMatch = {
    missing: z
        .array(z.string())
        .describe(
            "Each path the bindings need and the data lacks, or holds `null` at, as list_bindings writes a path: " +
                "`funds[].name` where an item of `funds` lacks a `name`.",
        ),
    unused: z.array(z.string()).describe("Each path the data holds that no binding needs."),
};

/** Gives a template its sample data. */
export function setSampleData(office: OfficeBindings) {
    return defineTool({
        name: "set_sample_data",
        description:
            "Gives the template its sample data, in place of what it held, as the editor's Data panel does, as " +
            "one step to undo: what the template's own text said where its bindings are, which shows how each " +
            "reads filled. Returns how the data matches what the bindings need.",
        input: z.strictObject({
            data: bindingData.describe(
                "The sample data, whole: for each path the bindings need, as list_bindings' `schema` says, its " +
                    'value: `{ client: { name: "Alice" } }`, text as it should read, a list for a repeat and `true` ' +
                    "or `false` for a condition.",
            ),
        }),
        output: z.object(dataMatch),
        errors: ["not_template"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, { data }) => {
            inState(session, office, "template", "only a template has sample data.");
            execute(session, automationEdit({ setSampleData: { data: data as never } }));
            return dataMatched(office.report(session).schema, data);
        },
    });
}
