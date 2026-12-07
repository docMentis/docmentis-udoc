/**
 * `find_and_replace_text`: every match typed over, the last first, as one step to undo,
 * the selection left as it was, and, live, what it does to the demo's samples.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchContinuation, SearchMatch, UDocType, WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../src/call.ts";
import { live, withSample } from "../live.ts";

/**
 * A stand-in document of `docType` whose search finds a match at each of
 * `found`, one batch per match, and which logs what is done to it. `refuse`
 * says what the engine does with a match it is asked to select and type over:
 * `"select"` selects nothing there, `"edit"` throws `UDocError("notEntitled")`.
 */
function documentOf(
    docType: UDocType,
    found: number[],
    refuse: (at: number) => "select" | "edit" | null = () => null,
): { session: WasmSession; log: unknown[] } {
    const log: unknown[] = [];
    const match = (at: number): SearchMatch => ({
        location: { start: [at], end: [at] },
        plane: 0,
        page: 0,
        quads: [],
        context: ["", "Q3", ""],
    });
    // What's selected before the call: nothing.
    let selected = -1;
    const session = {
        docType: () => docType,
        search: (_viewer: number, _query: string, _options: unknown, _scope: unknown, from?: SearchContinuation) => {
            const next = from === undefined || from === null ? 0 : (from as unknown as number);
            return {
                matches: next < found.length ? [match(found[next]!)] : [],
                next: next + 1 < found.length ? ((next + 1) as unknown as SearchContinuation) : null,
            };
        },
        searchMatchSelection: ({ start: [at] }: SearchMatch["location"]) =>
            refuse(at!) === "select" ? undefined : { [docType]: { at } },
        selection: () => ({ [docType]: { at: selected } }),
        setSelection: (_viewer: number, selection: { [docType: string]: { at: number } }) => {
            selected = selection[docType]!.at;
            if (selected === -1) log.push("selection put back");
        },
        executeOnSelection: (_viewer: number, edit: unknown) => {
            if (refuse(selected) === "edit") throw new UDocError("notEntitled", "Editing needs a license.");
            log.push(["typed over", selected, edit]);
        },
        beginUndoGroup: () => log.push("begin"),
        endUndoGroup: () => log.push("end"),
    } as unknown as WasmSession;
    return { session, log };
}

test("every match is typed over, the last first, as one step to undo", async () => {
    const { session, log } = documentOf("presentation", [3, 5, 8]);
    const output = await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q4" });
    assert.deepEqual(output, { replaced: 3 });
    const edit = { presentation: { common: { text: { insertText: { text: "Q4" } } } } };
    assert.deepEqual(log, [
        "begin",
        ["typed over", 8, edit],
        ["typed over", 5, edit],
        ["typed over", 3, edit],
        "end",
        "selection put back",
    ]);
});

test("an empty replacement deletes each match", async () => {
    const { session, log } = documentOf("wordprocessing", [3]);
    await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "" });
    assert.deepEqual(log[1], [
        "typed over",
        3,
        { wordprocessing: { common: { text: { deleteText: { forward: true } } } } },
    ]);
});

test("a match the engine won't select or edit is passed over", async () => {
    const refuse = (at: number) => (at === 3 ? "select" : at === 5 ? "edit" : null);
    const { session } = documentOf("presentation", [3, 5, 8], refuse);
    assert.deepEqual(await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q4" }), {
        replaced: 1,
    });
});

test("with none replaced, the engine's refusal fails the call, the undo group ended", async () => {
    const { session, log } = documentOf("presentation", [3, 5], () => "edit");
    await assert.rejects(callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q4" }), {
        name: "UDocError",
        code: "notEntitled",
        message: "Editing needs a license.",
    });
    assert.deepEqual(log, ["begin", "end", "selection put back"]);
});

test("no match replaces nothing", async () => {
    const { session } = documentOf("presentation", []);
    assert.deepEqual(await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q4" }), {
        replaced: 0,
    });
});

test("live: a Word document's every match is replaced, and one undo puts them back", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const count = async (query: string) => (await callTool(session, "find_text", { query })).matches.length;
        assert.equal(await count("Artemis"), 32);
        assert.deepEqual(
            await callTool(session, "find_and_replace_text", { query: "Artemis", replacement: "Zephyr" }),
            {
                replaced: 32,
            },
        );
        assert.equal(await count("Artemis"), 0);
        assert.equal(await count("Zephyr"), 32);
        session.undo();
        assert.equal(await count("Artemis"), 32);
        assert.equal(await count("Zephyr"), 0);
    });
});

test("live: what the person has selected stays selected", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const options = { caseSensitive: false, fuzzy: false, regex: false };
        const [first] = session.search(0, "status", options).matches;
        const selected = session.searchMatchSelection(first!.location)!;
        session.setSelection(0, selected);
        assert.deepEqual(
            await callTool(session, "find_and_replace_text", { query: "Artemis", replacement: "Zephyr" }),
            {
                replaced: 32,
            },
        );
        assert.deepEqual(session.selection(), selected);
    });
});

test("live: a presentation's matches are replaced as asked, an empty replacement deleting", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const find = async (query: string) =>
            (await callTool(session, "find_text", { query, caseSensitive: true })).matches;
        const capitalized = (await find("Telescope")).length;
        const replace = { query: "Telescope", caseSensitive: true, replacement: "Observatory" };
        assert.deepEqual(await callTool(session, "find_and_replace_text", replace), { replaced: capitalized });
        assert.equal((await find("Telescope")).length, 0);
        assert.ok((await find("telescope")).length > 0, "the lowercase ones are left");
        const acronyms = (await find(" (JWST)")).length;
        assert.ok(acronyms > 0);
        assert.deepEqual(await callTool(session, "find_and_replace_text", { query: " (JWST)", replacement: "" }), {
            replaced: acronyms,
        });
        assert.equal((await find("(JWST)")).length, 0);
        assert.equal((await find("Webb Space Observatory is")).length, 1);
    });
});
