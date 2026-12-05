/**
 * Listing tools and running a call: which tools a document gets, and each
 * failure a caller can act on coming back as a result rather than thrown.
 *
 * The tools here are stand-ins and the session a stand-in that knows only its
 * doc type, so no engine is loaded.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";

import { TOOLS } from "../src/catalog.ts";
import { callIn, listIn } from "../src/run.ts";
import { ToolError } from "../src/tool.ts";
import type { Tool } from "../src/tool.ts";

function sessionOf(docType: UDocType | undefined): WasmSession {
    return { docType: () => docType } as unknown as WasmSession;
}

const calls: { session: WasmSession; input: Record<string, unknown> }[] = [];

const getOutline: Tool = {
    name: "get_outline",
    description: "The deck's slides.",
    inputSchema: { type: "object", properties: {} },
    outputSchema: { type: "object", properties: { slides: { type: "array" } } },
    readOnly: true,
    docTypes: ["presentation"],
    run: () => ({ text: "Slide 1", data: { slides: [] } }),
};

const setText: Tool = {
    name: "set_text",
    description: "Replace a shape's text.",
    inputSchema: {
        type: "object",
        properties: { shape_id: { type: "string" }, text: { type: "string" } },
        required: ["shape_id", "text"],
    },
    readOnly: false,
    docTypes: ["presentation", "wordprocessing"],
    run: async (session, input) => {
        calls.push({ session, input });
        if (input.shape_id === "gone") throw new ToolError("No shape `gone`. Call `get_outline` for the current ids.");
        if (input.shape_id === "fault") throw new Error("the engine failed");
        return { text: `Replaced the text of ${String(input.shape_id)}.` };
    },
};

const tools = [getOutline, setText];

test("a doc type gets its own tools, as definitions only", () => {
    assert.deepEqual(listIn(tools, "presentation", {}), [
        {
            name: "get_outline",
            description: "The deck's slides.",
            inputSchema: { type: "object", properties: {} },
            outputSchema: { type: "object", properties: { slides: { type: "array" } } },
            readOnly: true,
        },
        {
            name: "set_text",
            description: "Replace a shape's text.",
            inputSchema: setText.inputSchema,
            readOnly: false,
        },
    ]);
    assert.deepEqual(
        listIn(tools, "wordprocessing", {}).map(({ name }) => name),
        ["set_text"],
    );
    assert.deepEqual(listIn(tools, "spreadsheet", {}), []);
});

test("a document open read-only gets only the tools that read", () => {
    assert.deepEqual(
        listIn(tools, "presentation", { readOnly: true }).map(({ name }) => name),
        ["get_outline"],
    );
});

test("a call runs its tool on the session, with its input", async () => {
    calls.length = 0;
    const session = sessionOf("presentation");
    const input = { shape_id: "s1", text: "Q3 Results" };
    assert.deepEqual(await callIn(tools, session, "set_text", input), { text: "Replaced the text of s1." });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.session, session);
    assert.deepEqual(calls[0]!.input, input);
});

test("a tool the document doesn't have is refused, naming those it has", async () => {
    assert.deepEqual(await callIn(tools, sessionOf("presentation"), "add_chart", {}), {
        text: "There is no tool `add_chart` for this document. Its tools are `get_outline`, `set_text`.",
        isError: true,
    });
    assert.deepEqual(await callIn(tools, sessionOf("wordprocessing"), "get_outline", {}), {
        text: "There is no tool `get_outline` for this document. Its tools are `set_text`.",
        isError: true,
    });
    assert.deepEqual(await callIn(tools, sessionOf("spreadsheet"), "set_text", {}), {
        text: "There is no tool `set_text` for this document. It has none.",
        isError: true,
    });
});

test("no document open is told as such", async () => {
    assert.deepEqual(await callIn(tools, sessionOf(undefined), "get_outline", {}), {
        text: "No document is open.",
        isError: true,
    });
});

test("input its schema doesn't take is refused before the tool runs", async () => {
    calls.length = 0;
    assert.deepEqual(await callIn(tools, sessionOf("presentation"), "set_text", { shape_id: "s1" }), {
        text: "`text` is required.",
        isError: true,
    });
    assert.equal(calls.length, 0);
});

test("what a tool finds wrong comes back as a result", async () => {
    assert.deepEqual(await callIn(tools, sessionOf("presentation"), "set_text", { shape_id: "gone", text: "" }), {
        text: "No shape `gone`. Call `get_outline` for the current ids.",
        isError: true,
    });
});

test("a fault in a tool is thrown", async () => {
    await assert.rejects(callIn(tools, sessionOf("presentation"), "set_text", { shape_id: "fault", text: "" }), {
        message: "the engine failed",
    });
});

test("no two tools share a name within a doc type", () => {
    const seen = new Set<string>();
    for (const tool of TOOLS) {
        for (const docType of tool.docTypes) {
            const key = `${docType}/${tool.name}`;
            assert.ok(!seen.has(key), `two tools named ${tool.name} for ${docType}`);
            seen.add(key);
        }
    }
});
