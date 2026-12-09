/**
 * `undo` and `redo`: a step undone and redone, as the editor's Undo and Redo
 * do; nothing where there's no step; and, live, a Replace All undone and
 * redone in the demo's sample Word document.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../src/call.ts";
import { live, withSample } from "../live.ts";
import { VERSION } from "../model.ts";

/** A stand-in Word document with `undos` steps to undo and `redos` to redo, which logs what is done to it. */
function documentOf(undos: number, redos: number): { session: WasmSession; log: string[] } {
    const log: string[] = [];
    const session = {
        docType: () => "wordprocessing",
        frontier: () => VERSION,
        canUndo: () => undos > 0,
        canRedo: () => redos > 0,
        undo: () => {
            log.push("undo");
            undos--;
            redos++;
        },
        redo: () => {
            log.push("redo");
            redos--;
            undos++;
        },
    } as unknown as WasmSession;
    return { session, log };
}

test("undo undoes a step and redo redoes it, until there's none", async () => {
    const { session, log } = documentOf(1, 0);
    assert.deepEqual(await callTool(session, "redo", {}), { redone: false, version: VERSION });
    assert.deepEqual(await callTool(session, "undo", {}), { undone: true, version: VERSION });
    assert.deepEqual(await callTool(session, "undo", {}), { undone: false, version: VERSION });
    assert.deepEqual(await callTool(session, "redo", {}), { redone: true, version: VERSION });
    assert.deepEqual(await callTool(session, "redo", {}), { redone: false, version: VERSION });
    assert.deepEqual(log, ["undo", "redo"]);
});

test("live: a Replace All undone at once and redone, and nothing to redo after a new edit", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const count = async (query: string) => (await callTool(session, "find_text", { query })).matches.length;
        assert.deepEqual(
            await callTool(session, "undo", {}),
            { undone: false, version: session.frontier() },
            "opening it is no step",
        );
        await callTool(session, "find_and_replace_text", { query: "Artemis", replacement: "Zephyr" });
        assert.equal(await count("Zephyr"), 32);

        assert.deepEqual(await callTool(session, "undo", {}), { undone: true, version: session.frontier() });
        assert.equal(await count("Artemis"), 32);
        assert.equal(await count("Zephyr"), 0);
        assert.deepEqual(await callTool(session, "undo", {}), { undone: false, version: session.frontier() });

        assert.deepEqual(await callTool(session, "redo", {}), { redone: true, version: session.frontier() });
        assert.equal(await count("Zephyr"), 32);
        assert.deepEqual(await callTool(session, "redo", {}), { redone: false, version: session.frontier() });

        await callTool(session, "undo", {});
        await callTool(session, "find_and_replace_text", { query: "NASA", replacement: "ESA" });
        assert.deepEqual(
            await callTool(session, "redo", {}),
            { redone: false, version: session.frontier() },
            "the new edit ends the redo",
        );
        assert.equal(await count("Zephyr"), 0);
    });
});
