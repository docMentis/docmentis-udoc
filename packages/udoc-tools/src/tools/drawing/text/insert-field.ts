import * as z from "zod";

import { range, rangeIn } from "../../../address.ts";
import { execute, written } from "../../../edit.ts";
import type { TextRead } from "../../../read.ts";
import { spansIn } from "../../../text.ts";
import { defineTool } from "../../../tool.ts";
import { recording, replacedIn, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { minting } from "../table/office.ts";
import {
    type OfficeText,
    RANGE_ERRORS,
    addressIn,
    partSaid,
    rangeGivenIn,
    storyOf,
    stretchOf,
    textChanged,
    textNow,
    textSaid,
} from "./office.ts";

/**
 * A field put into a text of an Office document, as Insert Field puts one:
 * the engine's `replaceText` of a fragment holding it, at a place.
 */
export function insertField<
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
    const names = Object.keys(office.fields) as [string, ...string[]];
    const { noun } = office.pages;
    return defineTool({
        name: "insert_field",
        description:
            `Inserts a field into a text, as one step to undo, as Insert Field does: at the end of ${partSaid(office)}, ` +
            `or at its start with \`before\`, in ${office.where}. A field shows a value the ${noun}s work out, ` +
            `in the format where it goes: ${Object.entries(office.fields)
                .map(([name, field]) => `\`${name}\`, ${field.said}`)
                .join(
                    "; ",
                )}. In a ${office.docType === "wordprocessing" ? "header or a footer" : "shape on every slide"}, ` +
            `each ${noun} shows its own. Write the words around it with insert_text, such as \`Page \` before ` +
            `it. ${office.reads} reads a field as the value it holds, which one written here holds none of yet, and ` +
            `render_${noun === "page" ? "pages" : "slides"} shows each ${noun}'s. Returns where the field is, and ` +
            `${textSaid(office)}.`,
        input: z.strictObject({
            ...office.address,
            ...range,
            before: z.boolean().default(false).describe("At the start of the text meant, rather than at its end."),
            field: z.enum(names).describe("Which field."),
            ...office.tracking.input,
        }),
        output: z.object({ ...written.shape, ...textNow(office), ...office.tracking.output }),
        errors: [...office.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const address = addressIn(office, input);
            const at = office.textAt(session, address);
            const story = storyOf(at, "insert_text gives it text first.");
            const { before, field } = input as unknown as { before: boolean; field: string };
            const found = rangeIn(story, at.name, rangeGivenIn(input));
            const place = before ? found.start : found.end;
            let units = 0;
            const fragment = spansIn(story, place.offset, (characters) => {
                const spans = office.fields[field]!.spans(characters, minting(session));
                units = spans.length;
                return spans;
            });
            const outcome = execute(
                session,
                at.edit({ replaceText: { range: { start: place, end: place }, fragment } }),
                revision,
            );
            // Each of a field's spans is one unit: its marks, or the field whole.
            const inserted = replacedIn(outcome)?.inserted ?? { start: place.offset, end: place.offset + units };
            const now = { start: place, end: { offset: inserted.end } };
            return {
                ...now,
                ...(await textChanged(session, office, address, [stretchOf(now)], context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
