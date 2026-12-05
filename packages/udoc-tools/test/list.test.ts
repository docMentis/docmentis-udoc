/**
 * Listing tools: which a document gets, and what of each its caller sees.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { listIn } from "../src/list.ts";
import { setText, tools } from "./stand-ins.ts";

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
