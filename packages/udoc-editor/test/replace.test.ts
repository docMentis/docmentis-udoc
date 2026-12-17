/**
 * Replace over search matches: the matches it types over, and those it passes
 * over.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchMatch } from "@docmentis/udoc-wasm";

import type { EditHost } from "../src/edit-client.ts";
import { replaceMatches } from "../src/replace.ts";

/** A host that records what it was asked to replace, and replaces all of it. */
function recording(): { host: EditHost; asked: unknown[][] } {
    const asked: unknown[][] = [];
    const host = {
        commit: (edit: () => Promise<unknown>) => edit(),
        edit: {
            replaceMatches: (locations: unknown[]) => {
                asked.push(locations);
                return Promise.resolve({ replaced: locations.length, layout: null });
            },
        },
    };
    return { host: host as unknown as EditHost, asked };
}

const match = (location: string, partial = false): SearchMatch =>
    ({ location, ...(partial && { partial }) }) as unknown as SearchMatch;

test("a match of part of an equation is passed over", async () => {
    const { host, asked } = recording();
    const replaced = await replaceMatches(host, [match("a"), match("inside an equation", true), match("b")], "x");
    assert.equal(replaced, 2);
    assert.deepEqual(asked, [["a", "b"]]);
});

test("nothing to replace is no edit", async () => {
    const { host, asked } = recording();
    assert.equal(await replaceMatches(host, [match("inside an equation", true)], "x"), 0);
    assert.deepEqual(asked, []);
});
