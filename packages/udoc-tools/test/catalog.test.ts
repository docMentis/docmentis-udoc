/**
 * The catalog: every tool callable by its name alone within a doc type, and
 * listable, its input expressible as JSON Schema.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { TOOLS } from "../src/catalog.ts";
import { listTools } from "../src/list.ts";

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
    for (const docType of new Set(TOOLS.flatMap((tool) => tool.docTypes))) {
        assert.doesNotThrow(() => listTools(docType), docType);
    }
});
