/**
 * `find_text` in a PDF, whose text is in pages, not in a text an address
 * names: what it asks the engine, how many matches it gives back, and, live,
 * what it finds in the demo's sample and where each is drawn. Presentations and Word documents have
 * their own, which give each match's address.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchContinuation, SearchMatch, WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../src/call.ts";
import { live, withSample } from "../live.ts";
import { VERSION } from "../model.ts";

/** A stand-in session whose search finds `count` matches and, with `next`, has more after them. */
function searching(count: number, next = false): { session: WasmSession; asked: unknown[][] } {
    const asked: unknown[][] = [];
    const match = (page: number): SearchMatch => ({
        location: { start: [page], end: [page] },
        plane: 0,
        page,
        quads: [],
        context: ["", "Q3", ""],
        partial: false,
    });
    const session = {
        docType: () => "portable",
        frontier: () => VERSION,
        portable: { model: { root: { pageIds: () => [] } } },
        search: (...args: unknown[]) => {
            asked.push(args);
            const matches = Array.from({ length: count }, (_, page) => match(page));
            return { matches, next: next ? ({} as SearchContinuation) : null };
        },
    } as unknown as WasmSession;
    return { session, asked };
}

test("options left out are off, and those given reach the engine as they are", async () => {
    const { session, asked } = searching(0);
    await callTool(session, "find_text", { query: "Q3" });
    await callTool(session, "find_text", { query: "Q[34]", caseSensitive: true, regex: true });
    assert.deepEqual(asked, [
        [0, "Q3", { caseSensitive: false, fuzzy: false, regex: false }],
        [0, "Q[34]", { caseSensitive: true, fuzzy: false, regex: true }],
    ]);
});

test("at most 100 matches come back, `more` saying there are others", async () => {
    const counted = async (count: number, next?: boolean) => {
        const { matches, more } = await callTool(searching(count, next).session, "find_text", { query: "Q3" });
        return [matches.length, more];
    };
    assert.deepEqual(await counted(100), [100, false]);
    assert.deepEqual(await counted(101), [100, true]);
    assert.deepEqual(await counted(5, true), [5, true]);
});

test("an empty query is refused", async () => {
    await assert.rejects(callTool(searching(0).session, "find_text", { query: "" }), { code: "invalidRequest" });
});

test("live: text is found on a PDF's pages", live, async () => {
    await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (session) => {
        const { matches, more } = await callTool(session, "find_text", { query: "Hubble" });
        assert.equal(matches.length, 26);
        assert.equal(more, false);
        assert.deepEqual(matches[0], {
            page: 1,
            before: "",
            text: "Hubble",
            // A PDF's text is in no story: where it is is its page.
            source: "udoc:text?page=1",
            after: " Space Telescope –…",
            // Where it's drawn: the title's first word, at the top left of the page.
            boxes: [{ x: 36, y: 71.6, width: 65.6, height: 21 }],
        });
        const many = await callTool(session, "find_text", { query: "e" });
        assert.equal(many.matches.length, 100);
        assert.equal(many.more, true);
    });
});

test("live: a regular expression the engine can't read is refused, saying why", live, async () => {
    await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (session) => {
        await assert.rejects(callTool(session, "find_text", { query: "Hubble (", regex: true }), (error: Error) => {
            assert.ok(error instanceof UDocError);
            assert.equal(error.code, "invalidRequest");
            return true;
        });
    });
});
