/**
 * `find_text` in a document laid out in pages: what it asks the engine, how
 * many matches it gives back, and, live, what it finds in the demo's samples.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchContinuation, SearchMatch, WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../src/call.ts";
import { live, withSample } from "../live.ts";

/** A stand-in session whose search finds `count` matches and, with `next`, has more after them. */
function searching(count: number, next = false): { session: WasmSession; asked: unknown[][] } {
    const asked: unknown[][] = [];
    const match = (page: number): SearchMatch => ({
        location: { start: [page], end: [page] },
        plane: 0,
        page,
        quads: [],
        context: ["", "Q3", ""],
    });
    const session = {
        docType: () => "presentation",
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
        assert.deepEqual(matches[0], { page: 1, before: "", text: "Hubble", after: " Space Telescope –…" });
    });
});

test("live: text is found on a presentation's slides, its letter case as asked", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const { matches } = await callTool(session, "find_text", { query: "telescope" });
        assert.equal(matches.length, 7);
        assert.deepEqual(matches.slice(0, 3), [
            { page: 1, before: "Space ", text: "Telescope", after: "" },
            { page: 1, before: "…most powerful space ", text: "telescope", after: " ever built" },
            { page: 2, before: "…James Webb Space ", text: "Telescope", after: " (JWST) is a…" },
        ]);
        const exact = await callTool(session, "find_text", { query: "telescope", caseSensitive: true });
        assert.ok(exact.matches.length > 0 && exact.matches.length < 7);
        assert.ok(exact.matches.every(({ text }) => text === "telescope"));
    });
});

test("live: text is found on a Word document's pages, at most 100 of it", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { matches } = await callTool(session, "find_text", { query: "Artemis" });
        assert.equal(matches.length, 32);
        assert.deepEqual(matches[0], { page: 1, before: "", text: "Artemis", after: " Program" });
        const many = await callTool(session, "find_text", { query: "e" });
        assert.equal(many.matches.length, 100);
        assert.equal(many.more, true);
    });
});

test("live: a regular expression the engine can't read is refused, saying why", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        await assert.rejects(callTool(session, "find_text", { query: "Artemis (", regex: true }), (error: Error) => {
            assert.ok(error instanceof UDocError);
            assert.equal(error.code, "invalidRequest");
            return true;
        });
    });
});
