/**
 * Calling a tool: the call reaching its tool and resolving with what it
 * returns, and each failure rejected, its message saying why. The session is
 * a stand-in that knows only its doc type, so no engine is loaded.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../src/call.ts";

function sessionOf(docType: UDocType | undefined): WasmSession {
    return { docType: () => docType } as unknown as WasmSession;
}

test("a call returns what its tool returns, typed by the tool's name", async () => {
    const { text } = await callTool(sessionOf("presentation"), "echo", { text: "Q3 Results" });
    assert.equal(text, "Q3 Results");
});

test("a tool the document doesn't have is refused, naming those it has", async () => {
    // @ts-expect-error: no tool has the name, which the types know too.
    await assert.rejects(callTool(sessionOf("presentation"), "add_chart", {}), {
        code: "notFound",
        message: "There is no tool `add_chart` for this document. Its tools are `echo`.",
    });
});

test("no document open is told as such", async () => {
    await assert.rejects(callTool(sessionOf(undefined), "echo", { text: "" }), {
        code: "invalidRequest",
        message: "No document is open.",
    });
});

// A model's call, its tool named only at run time, so its input is unchecked
// until the call checks it.
const echo: string = "echo";

// The wording is zod's, so these check what it says rather than how.
test("input its schema doesn't take is refused, saying where", async () => {
    await assert.rejects(callTool(sessionOf("presentation"), echo, { text: 1 }), (error: Error) => {
        assert.match(error.message, /string/);
        assert.match(error.message, /\btext\b/);
        return true;
    });
    await assert.rejects(callTool(sessionOf("presentation"), echo, "Q3"), /object/);
});

test("a key its schema doesn't name is refused, not dropped", async () => {
    await assert.rejects(callTool(sessionOf("presentation"), echo, { text: "Q3", txet: "Q4" }), /\btxet\b/);
});
