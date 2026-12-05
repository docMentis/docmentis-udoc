/**
 * Calling a tool: the call reaching its tool, and each failure a caller can
 * act on coming back as a result rather than thrown. The session is a
 * stand-in that knows only its doc type, so no engine is loaded.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../src/call.ts";

function sessionOf(docType: UDocType | undefined): WasmSession {
    return { docType: () => docType } as unknown as WasmSession;
}

test("a call runs its tool", async () => {
    assert.deepEqual(await callTool(sessionOf("presentation"), "echo", { text: "Q3 Results" }), {
        text: "Q3 Results",
    });
});

test("a tool the document doesn't have is refused, naming those it has", async () => {
    assert.deepEqual(await callTool(sessionOf("presentation"), "add_chart", {}), {
        text: "There is no tool `add_chart` for this document. Its tools are `echo`.",
        isError: true,
    });
});

test("no document open is told as such", async () => {
    assert.deepEqual(await callTool(sessionOf(undefined), "echo", { text: "" }), {
        text: "No document is open.",
        isError: true,
    });
});

// The wording is zod's, so these check what it says rather than how.
test("input its schema doesn't take is refused, saying where", async () => {
    const wrongType = await callTool(sessionOf("presentation"), "echo", { text: 1 });
    assert.equal(wrongType.isError, true);
    assert.match(wrongType.text, /string/);
    assert.match(wrongType.text, /\btext\b/);
    const notObject = await callTool(sessionOf("presentation"), "echo", "Q3");
    assert.equal(notObject.isError, true);
    assert.match(notObject.text, /object/);
});

test("a key its schema doesn't name is refused, not dropped", async () => {
    const result = await callTool(sessionOf("presentation"), "echo", { text: "Q3", txet: "Q4" });
    assert.equal(result.isError, true);
    assert.match(result.text, /\btxet\b/);
});
