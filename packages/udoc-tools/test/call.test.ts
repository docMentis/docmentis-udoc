/**
 * Calling a tool: the call reaching its tool, and each failure a caller can
 * act on coming back as a result rather than thrown.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callIn } from "../src/call.ts";
import { calls, sessionOf, tools } from "./stand-ins.ts";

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
