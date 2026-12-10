import type { WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "./error.ts";
import type { ToolContext } from "./tool.ts";

/**
 * How long a tool waits for the fonts and pictures its pages ask for, in ms,
 * before it fails with `layout_not_ready` rather than answer from a stand-in.
 */
export const SETTLE_LIMIT_MS = 30_000;

/**
 * What `compose` gives once the pages it lays out are settled: laid out, and
 * every font and picture they ask for arrived or known to be missing. It
 * composes, waits for what composing put on order, and composes again once
 * something arrived, which lays the pages out anew and may order more, until
 * nothing is on order. Where the host fulfills no orders, as a stand-in
 * session's doesn't, what `compose` gives first is settled.
 *
 * Rejects with `layout_not_ready` past {@link SETTLE_LIMIT_MS}, so the answer
 * is never one laid out in a stand-in for a font still on its way: saying,
 * after an edit, that it's made, so it isn't made again, and that `reads`
 * reads what it changed.
 */
export async function settled<T>(context: ToolContext, compose: () => T, edited?: { reads: string }): Promise<T> {
    let composed = compose();
    const { settle } = context;
    if (settle === undefined) return composed;
    const limit = new AbortController();
    const timer = setTimeout(() => limit.abort(), SETTLE_LIMIT_MS);
    const { signal } = limit;
    try {
        while ((await settle(signal)) && !signal.aborted) composed = compose();
    } finally {
        clearTimeout(timer);
    }
    if (signal.aborted) {
        const waiting = `still waiting, after ${SETTLE_LIMIT_MS / 1000} seconds, for fonts or pictures they ask for to arrive`;
        throw new ToolError(
            "layout_not_ready",
            edited
                ? `The edit is made, but the pages it changed are ${waiting}. Don't make it again: read what it ` +
                      `changed with ${edited.reads} in a moment.`
                : `The pages are ${waiting}. Call it again in a moment.`,
        );
    }
    return composed;
}

/**
 * What an edit changed, as `read` reads it once the pages it lays out are
 * settled, as {@link settled} has them, `reads` being the tool that reads
 * it; with the fonts that stood in for others where any did.
 */
export async function changedNow<T extends object>(
    session: WasmSession,
    context: ToolContext,
    reads: string,
    read: () => T,
): Promise<T & { substitutions?: z.infer<typeof substitutionsOutput> }> {
    return { ...(await settled(context, read, { reads })), ...substitutionsOf(session) };
}

/** The fonts the document names that aren't here, and what stood in for each, as a tool gives them. */
export const substitutionsOutput = z
    .array(
        z.object({
            font: z.string().describe("A font the document names that isn't here."),
            with: z
                .string()
                .optional()
                .describe(
                    "The font its text was laid out and drawn in instead. Absent where the browser drew it by " +
                        "its name: in it where the device has it, which the tools can't see.",
                ),
            sameMetrics: z
                .boolean()
                .optional()
                .describe(
                    "Whether `with` is made to the font's measure, as Carlito is to Calibri's: each glyph as " +
                        "wide, so text breaks and fits as it would in the font, though it looks a little " +
                        "different. Absent with `with`.",
                ),
        }),
    )
    .optional()
    .describe(
        "The fonts the document names that aren't here, each with the font that stood in for it. A box's fit, a " +
            "line's breaks and a page's count are measured in the stand-in, and differ in the font itself unless " +
            "the stand-in has its metrics. Absent where every font is here.",
    );

/**
 * The `substitutions` of an answer from `session`'s layout, as
 * {@link substitutionsOutput} gives them, to spread into it: none where every
 * font the document names is here.
 */
export function substitutionsOf(session: WasmSession): { substitutions?: z.infer<typeof substitutionsOutput> } {
    const standIns = session.fontStandIns();
    if (standIns.length === 0) return {};
    const substitutions = standIns.map(({ family, with: standIn, sameMetrics }) => ({
        font: family,
        ...(typeof standIn === "string" ? { with: standIn, sameMetrics } : {}),
    }));
    return { substitutions };
}
