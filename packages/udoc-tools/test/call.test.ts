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

test("input its schema doesn't take is refused, saying where", async () => {
    assert.deepEqual(await callTool(sessionOf("presentation"), "echo", { text: 1 }), {
        text: "✖ Invalid input: expected string, received number\n  → at text",
        isError: true,
    });
    assert.deepEqual(await callTool(sessionOf("presentation"), "echo", "Q3"), {
        text: "✖ Invalid input: expected object, received string",
        isError: true,
    });
});
