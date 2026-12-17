import type { TextStory } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { EQUATION_WRITTEN } from "../../../equation.ts";
import type { TextRead } from "../../../read.ts";
import { searchAll, searchInput } from "../../../search.ts";
import { changedNow, substitutionsOutput } from "../../../settle.ts";
import { defineTool } from "../../../tool.ts";
import { recording, trackAsked, trackedBy, type Tracking } from "../../../track.ts";
import { type OfficeText, type OfficeTextAt, addressIn, linesOf, shortenedAll, spliced } from "./office.ts";

/**
 * Every match of a search replaced, as the editor's Replace All replaces
 * them: the engine's `replaceText` on the text of each, run where it is
 * rather than on a selection, so no one's selection moves.
 */
export function findAndReplaceText<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Properties extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(
    office: OfficeText<
        Address,
        Paragraph,
        Code,
        Properties,
        Read,
        TextRead<unknown, unknown>,
        Tracking<TrackIn, TrackOut>
    >,
) {
    return defineTool({
        name: "find_and_replace_text",
        description:
            "Replaces text in the document, as the editor's Replace All does: every match of the query, as " +
            "find_text finds them, made `replacement` as replace_text writes it, only what differs, all as one " +
            "step to undo. Returns how many it replaced, and the paragraphs it changed, as " +
            `${office.reads} gives them now, laid out, and how their text fits its box.`,
        input: searchInput.extend({
            replacement: z
                .string()
                .describe(`The text to put in place of each match. Empty deletes them. ${EQUATION_WRITTEN}`),
            ...office.tracking.input,
        }),
        output: z.object({
            replaced: z.int().min(0).describe("How many matches it replaced."),
            skipped: z
                .int()
                .min(1)
                .optional()
                .describe(
                    "How many it left as they were: where no `at` reaches, or in a part of an equation, which is " +
                        "only replaced whole.",
                ),
            texts: z
                .array(office.text)
                .describe(
                    `Each text it changed, as ${office.reads} gives it now, laid out: its \`at\`, how it fits its ` +
                        "box, and the blocks it changed in it, in the order find_text finds them.",
                ),
            more: z
                .int()
                .min(1)
                .optional()
                .describe(
                    "How many more blocks it changed, left out to keep its answer short: find_text finds what it " +
                        "wrote. Absent where it gave them all.",
                ),
            substitutions: substitutionsOutput,
            ...office.tracking.output,
        }),
        errors: ["bad_equation", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            // `track` asks to record it, which is no part of the search.
            const { replacement, query, caseSensitive, fuzzy, regex } = input as z.infer<typeof searchInput> & {
                replacement: string;
            };
            const search = { query, caseSensitive, fuzzy, regex };
            const revision = recording(session, context, trackAsked(input));
            const lines = linesOf([{ text: replacement }]);
            // The last first, so each match before it stays where the search found
            // it, all in one undo group. A match the engine won't edit is passed
            // over; with none replaced, the first refusal is the failure.
            let [replaced, skipped] = [0, 0];
            let refused: unknown = null;
            // Each text it changed, by its address, with what it wrote there: the last first, as it writes them.
            const changed = new Map<
                string,
                { address: z.output<z.ZodObject<Address>>; stretches: { from: number; to: number }[] }
            >();
            session.beginUndoGroup();
            try {
                for (const { location, partial } of searchAll(session, search).reverse()) {
                    const selection = partial ? undefined : session.searchMatchSelection(location);
                    const address = selection && office.addressOf(session, selection);
                    const at = address && office.textAt(session, address);
                    if (!address || !at?.story) {
                        skipped++;
                        continue;
                    }
                    const { start, end } = address;
                    const textAt = at as OfficeTextAt & { story: TextStory };
                    try {
                        const { written, moved } = spliced(session, office, textAt, { start, end }, lines, revision);
                        replaced++;
                        const own = addressIn(office, address);
                        const key = JSON.stringify(own);
                        const text = changed.get(key) ?? { address: own, stretches: [] };
                        changed.set(key, text);
                        // What it wrote after this, in the same text, moves on by what this one moved it.
                        for (const stretch of text.stretches) {
                            stretch.from += moved;
                            stretch.to += moved;
                        }
                        text.stretches.unshift({ from: written.start.offset, to: written.end.offset });
                    } catch (error) {
                        refused ??= error;
                    }
                }
            } finally {
                session.endUndoGroup();
            }
            if (replaced === 0 && refused !== null) throw refused;
            // In the order find_text finds them, each text's blocks it changed.
            const texts = [...changed.values()].reverse();
            const now = await changedNow(session, context, office.reads, () =>
                shortenedAll(texts.map(({ address, stretches }) => office.readText(session, address, stretches))),
            );
            return {
                replaced,
                ...(skipped > 0 ? { skipped } : {}),
                ...now,
                ...(replaced > 0 ? trackedBy(office.tracking, revision) : {}),
            } as never;
        },
    });
}
