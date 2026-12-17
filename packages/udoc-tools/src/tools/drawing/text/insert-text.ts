import type { TextStory } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital, range, rangeIn } from "../../../address.ts";
import { partOf, written } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import {
    type OfficeText,
    type OfficeTextAt,
    RANGE_ERRORS,
    type Written,
    addressIn,
    linesOf,
    paragraphsIn,
    partSaid,
    rangeGivenIn,
    rewritingAll,
    splicing,
    stretchOf,
    textChanged,
    textNow,
    textSaid,
} from "./office.ts";

/** Paragraphs inserted into a text of an Office document, as pasting them does: the engine's `replaceText` at a place. */
export function insertText<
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
        name: "insert_text",
        description:
            "Inserts paragraphs into a text, as one step to undo, as pasting them does: at the end of " +
            `${partSaid(office)}, or at its start with \`before\`, in ${office.where}; at the end of all of it ` +
            "where none of them is given. The first paragraph joins the paragraph there and each after it starts " +
            "one of its own, the last joining what follows, so to add paragraphs after a paragraph, insert at its " +
            "end, the first of them empty. They take the format where they go" +
            (office.style
                ? ", and a paragraph's `style` puts the paragraph it ends up in in that style, as the style " +
                  "gallery does."
                : ".") +
            (office.docType === "presentation" ? " A shape without text, such as a drawn rectangle, gets it." : "") +
            ` Returns where the text inserted is, and ${textSaid(office)}.`,
        input: z.strictObject({
            ...office.address,
            ...range,
            before: z.boolean().default(false).describe("At the start of the text meant, rather than at its end."),
            paragraphs: paragraphsIn(office),
            ...office.tracking.input,
        }),
        output: z.object({ ...written.shape, ...textNow(office), ...office.tracking.output }),
        errors: [
            ...office.errors,
            ...RANGE_ERRORS,
            ...(office.style ? (["no_style"] as const) : []),
            "bad_equation",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const revision = recording(session, context, trackAsked(input));
            const address = addressIn(office, input);
            const at = office.textAt(session, address);
            const given = rangeGivenIn(input);
            const { paragraphs, before } = input as unknown as { paragraphs: Written[]; before: boolean };
            const lines = linesOf(paragraphs);
            if (!at.story) {
                if (partOf(given))
                    throw new ToolError("no_text", `${capital(at.name)} is empty: insert into all of it.`);
                const all = rewritingAll(session, office, at, lines, revision);
                return {
                    ...all,
                    ...(await textChanged(session, office, address, [stretchOf(all)], context)),
                    ...trackedBy(office.tracking, revision),
                } as never;
            }
            const found = rangeIn(at.story, at.name, given);
            const place = before ? found.start : found.end;
            const now = splicing(
                session,
                office,
                at as OfficeTextAt & { story: TextStory },
                { start: place, end: place },
                lines,
                revision,
            );
            return {
                ...now,
                ...(await textChanged(session, office, address, [stretchOf(now)], context)),
                ...trackedBy(office.tracking, revision),
            } as never;
        },
    });
}
