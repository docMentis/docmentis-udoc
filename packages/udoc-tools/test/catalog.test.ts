/**
 * The catalog: every tool, each callable by its name alone within a doc type.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { TOOLS } from "../src/catalog.ts";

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
