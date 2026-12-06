import type { SearchContinuation, SearchMatch, SearchOptions, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

/** What a search takes: its query, and the engine's `SearchOptions`. */
export const searchInput = z.strictObject({
    query: z.string().min(1).describe("The text to find, or with `regex`, the regular expression."),
    caseSensitive: z.boolean().default(false).describe("Match letter case exactly."),
    fuzzy: z
        .boolean()
        .default(false)
        .describe(
            "Ignore spaces and line breaks, and read curly quotes and other typographic punctuation as plain " +
                "ASCII, so text quoted from elsewhere still matches. Doesn't apply with `regex`.",
        ),
    regex: z
        .boolean()
        .default(false)
        .describe(
            "Read `query` as a regular expression, matched against the text as it is. `\\w`, `\\d`, `\\s`, `\\b` " +
                "and ignoring case cover ASCII only, and there are no `\\p{…}` classes.",
        ),
});

/** The most matches a search gives back: enough to act on, few enough to read. */
const LIMIT = 100;

/** The session's own viewer, which every session has: the one tools search and select in. */
export const VIEWER = 0;

/**
 * The first matches of `input`'s query in the whole document, in document
 * order, at most {@link LIMIT}, and whether there are more.
 */
export function search(
    session: WasmSession,
    input: z.output<typeof searchInput>,
): { matches: SearchMatch[]; more: boolean } {
    const { query, ...options } = input;
    // One batch holds up to 1000 matches, more than are ever given back.
    const batch = session.search(VIEWER, query, options satisfies SearchOptions);
    return { matches: batch.matches.slice(0, LIMIT), more: batch.matches.length > LIMIT || batch.next !== null };
}

/** Every match of `input`'s query in the whole document, in document order. */
export function searchAll(session: WasmSession, input: z.output<typeof searchInput>): SearchMatch[] {
    const { query, ...options } = input;
    const matches: SearchMatch[] = [];
    let from: SearchContinuation | null = null;
    do {
        const batch = session.search(VIEWER, query, options satisfies SearchOptions, undefined, from);
        matches.push(...batch.matches);
        from = batch.next;
    } while (from !== null);
    return matches;
}
