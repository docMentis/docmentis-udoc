/**
 * Listing tools: which a document gets, and what of each its caller sees.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { listTools } from "../src/list.ts";

test("a document's tools come with their input and output as JSON Schema", () => {
    assert.deepEqual(listTools("presentation"), [
        {
            name: "echo",
            description: "Says back the text it's given. It reads and changes nothing.",
            inputSchema: {
                $schema: "https://json-schema.org/draft/2020-12/schema",
                type: "object",
                properties: { text: { type: "string", description: "The text to say back." } },
                required: ["text"],
                additionalProperties: false,
            },
            outputSchema: {
                $schema: "https://json-schema.org/draft/2020-12/schema",
                type: "object",
                properties: { text: { type: "string", description: "The text it was given." } },
                required: ["text"],
                additionalProperties: false,
            },
            readOnly: true,
        },
    ]);
});

test("a document open read-only keeps the tools that only read", () => {
    assert.deepEqual(
        listTools("portable", { readOnly: true }).map(({ name }) => name),
        ["echo"],
    );
});
