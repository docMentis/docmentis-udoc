import type { SearchContinuation, SearchMatch, SearchOptions, TextStory, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { isEquation } from "./equation.ts";
import { readUnits } from "./text.ts";

/** What a search takes: its query, and the engine's `SearchOptions`. */
export const searchInput = z.strictObject({
    query: z
        .string()
        .min(1)
        .describe(
            "The text to find, or with `regex`, the regular expression. An equation's is looked for as a person " +
                "reads it, such as `a/b`, or with LaTeX in the query, such as `\\(\\frac{a}{b}\\)`, in LaTeX.",
        ),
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

/**
 * What a match with an equation in it says, as a read gives it, so as a tool's
 * `quote` takes it: the text at `at` from `start` to `end`, each equation whole,
 * in LaTeX, where the match's own text has it as it was looked for, or the part
 * of it that matched. Undefined for a match with none, whose own text is that.
 * `story` gives the text at an `at`, asked once for each.
 */
export function quotesIn<At>(
    story: (at: At) => TextStory | undefined,
): (match: { at: At; start: { offset: number }; end: { offset: number } }) => string | undefined {
    const texts = new Map<string, readonly string[]>();
    return ({ at, start, end }) => {
        const key = JSON.stringify(at);
        let units = texts.get(key);
        if (!units) {
            const found = story(at);
            texts.set(key, (units = found ? readUnits(found) : []));
        }
        const matched = units.slice(start.offset, end.offset);
        return matched.some(isEquation) ? matched.join("") : undefined;
    };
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
