import * as z from "zod";

import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, recording, trackAsked, trackedBy } from "../../../track.ts";
import {
    Finder,
    type OfficeBindings,
    ROWS_DOMAIN,
    inDomain,
    inState,
    namedIn,
    placeEdit,
    refId,
    unbindFor,
} from "../automation/office.ts";

/** Takes binding places of a template's table rows away, keeping the rows: the engine's UnbindRows. */
export function unbindRows<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    const text = office.text;
    return defineTool({
        name: "unbind_rows",
        description:
            "Takes the template's binding places of a table's rows away, as one step to undo, as the editor's " +
            "Unbind does: the rows stay whole, as rows a fill no longer repeats, keeps or chooses. unbind_text " +
            "takes text's. Returns nothing more: read_" +
            (office.docType === "presentation" ? "slides" : "text") +
            " or list_bindings reads the table and the bindings left.",
        input: z.strictObject({
            bindings: z
                .array(z.string())
                .min(1)
                .max(500)
                .describe("The ids of the binding places of rows to take away, as list_bindings gives them."),
            ...text.tracking.input,
        }),
        output: z.object({ ...text.tracking.output }),
        errors: ["not_template", "no_binding", "untrackable"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(session, office, "template", "only a template's binding places are taken away.");
            const revision = recording(session, context, trackAsked(input));
            const { bindings } = input as { bindings: string[] };
            const report = office.report(session);
            const finder = new Finder(session, office);
            const commands = bindings.map((id) => {
                const { place, option } = namedIn(report, id);
                if (option) {
                    throw new ToolError(
                        "no_binding",
                        `${id} is an option of choice ${refId(place.ref)}, not a binding place.`,
                    );
                }
                inDomain(place, ROWS_DOMAIN, id, "a binding place", unbindFor);
                return placeEdit(session, office, finder, place, { rows: { unbindRows: { bindingPlace: id } } });
            });
            executeAll(session, commands, revision);
            return { ...trackedBy(text.tracking, revision) } as never;
        },
    });
}
