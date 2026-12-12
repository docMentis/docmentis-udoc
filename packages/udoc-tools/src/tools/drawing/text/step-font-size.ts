import * as z from "zod";

import { range } from "../../../address.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { execute } from "../../../edit.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import {
    type OfficeText,
    RANGE_ERRORS,
    partSaid,
    propertiesAt,
    addressIn,
    stretchOf,
    textChanged,
    textNow,
    textSaid,
} from "./office.ts";

/** Text's font size stepped one size up or down the editor's ladder of sizes: the engine's `stepFontSize`. */
export function stepFontSize<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Read extends TextRead<unknown, unknown>,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(
    office: OfficeText<
        Address,
        Paragraph,
        Code,
        z.ZodRawShape,
        Read,
        TextRead<unknown, unknown>,
        Tracking<TrackIn, TrackOut>
    >,
) {
    return defineTool({
        name: "step_font_size",
        description:
            "Makes text one font size bigger or smaller, as one step to undo, as the editor's Increase and " +
            `Decrease Font Size do: of ${partSaid(office)}, in ${office.where}, each run from the size it shows ` +
            "to the next on the editor's list of sizes, such as 12 to 14, so text of two sizes stays two. Text " +
            "already at the list's end stays. patch_character_properties sets a size itself." +
            ` Returns ${textSaid(office)}.`,
        input: z.strictObject({
            ...office.address,
            ...range,
            increase: z.boolean().describe("Whether to make it bigger: false makes it smaller."),
            ...office.tracking.input,
        }),
        output: z.object({ ...textNow(office), ...office.tracking.output }),
        errors: [...office.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const { at, range } = propertiesAt(session, office, input);
            const { increase } = input as unknown as { increase: boolean };
            execute(session, at.edit({ stepFontSize: { range, increase } }), revision);
            return {
                ...(await textChanged(session, office, addressIn(office, input), [stretchOf(range)], context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
