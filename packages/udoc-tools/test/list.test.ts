/**
 * Listing tools: which a document gets, and what of each its caller sees.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocType } from "@docmentis/udoc-wasm";
import type * as z from "zod";

import { listTools } from "../src/list.ts";

/** Each property of `schema`'s, as `[name, type, default]`. */
function propertiesOf(schema: z.core.JSONSchema.JSONSchema): [string, unknown, unknown][] {
    return Object.entries(schema.properties ?? {}).map(([name, property]) => {
        const { type, default: fallback } = property as z.core.JSONSchema.JSONSchema;
        return [name, type, fallback];
    });
}

test("a document's tools come with their input and output as JSON Schema", () => {
    const tools = listTools("presentation");
    assert.deepEqual(
        tools.map(({ name, readOnly }) => ({ name, readOnly })),
        [
            { name: "find_text", readOnly: true },
            { name: "find_and_replace_text", readOnly: false },
        ],
    );
    const { inputSchema, outputSchema } = tools[0]!;
    assert.equal(inputSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
    assert.deepEqual(propertiesOf(inputSchema), [
        ["query", "string", undefined],
        ["caseSensitive", "boolean", false],
        ["fuzzy", "boolean", false],
        ["regex", "boolean", false],
    ]);
    assert.deepEqual(inputSchema.required, ["query"]);
    assert.equal(outputSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
    assert.deepEqual(propertiesOf(outputSchema), [
        ["matches", "array", undefined],
        ["more", "boolean", undefined],
    ]);
    assert.deepEqual(outputSchema.required, ["matches", "more"]);
    assert.equal(outputSchema.additionalProperties, false);
});

test("a tool's name is one tool for each doc type, with what it returns there", () => {
    const matchOf = (docType: UDocType): string[] => {
        const [tool] = listTools(docType);
        const matches = tool!.outputSchema.properties!["matches"] as z.core.JSONSchema.JSONSchema;
        return propertiesOf(matches.items as z.core.JSONSchema.JSONSchema).map(([name]) => name);
    };
    assert.deepEqual(matchOf("portable"), ["page", "before", "text", "after"]);
    assert.deepEqual(matchOf("spreadsheet"), ["sheet", "cell", "before", "text", "after"]);
});

test("a document with no text has no tool to find it", () => {
    assert.deepEqual(listTools("image"), []);
});

test("a document open read-only keeps the tools that only read", () => {
    assert.deepEqual(
        listTools("presentation", { readOnly: true }).map(({ name }) => name),
        ["find_text"],
    );
});
