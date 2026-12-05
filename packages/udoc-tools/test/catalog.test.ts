/**
 * The catalog: every tool named as the APIs take it, callable by its name
 * alone within a doc type, and listable, its input expressible as JSON Schema
 * that refuses keys it doesn't name.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { TOOLS } from "../src/catalog.ts";
import { listTools } from "../src/list.ts";

const docTypes = new Set(TOOLS.flatMap((tool) => tool.docTypes));

test("every tool's name is lowercase words joined by _", () => {
    for (const tool of TOOLS) assert.match(tool.name, /^[a-z]+(_[a-z]+)*$/);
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

test("every doc type's tools list", () => {
    for (const docType of docTypes) {
        assert.doesNotThrow(() => listTools(docType), docType);
    }
});

test("every tool's input refuses keys it doesn't name", () => {
    for (const docType of docTypes) {
        for (const { name, inputSchema } of listTools(docType)) {
            assert.equal(inputSchema.additionalProperties, false, `${docType}/${name}`);
        }
    }
});
