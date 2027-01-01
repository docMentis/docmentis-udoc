/**
 * Ids stay apart where a page holds several viewers and editors. This suite has
 * no DOM to mount two in, so it reads the source: every id an element is given
 * is one of `uniqueId`'s, or starts with one.
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { test } from "node:test";

import { uniqueId } from "../../src/app/unique-id.ts";

const PACKAGES = resolve(import.meta.dirname, "../../..");
const SOURCES = ["udoc-ui/src", "udoc-editor/src", "udoc-viewer/src"];

/** An element given an id, or a label the id of its field, and what it is given. */
const GIVEN = /\b\w+\.(?:id|htmlFor) = ([^;=]+);/g;
/** An id or a reference to one written out where it is given. */
const WRITTEN = /setAttribute\(\s*"(?:id|for|list|aria-[a-z]+)",\s*["`]udoc-|\bid: ["`]udoc-|url\(#udoc-/g;

/** Whether `value` is an id of `uniqueId`'s in the source `text`, or starts with one. */
function isUnique(text: string, value: string): boolean {
    if (value.startsWith("uniqueId(")) return true;
    const from = /^(?:`\$\{)?([\w.]+)\b/.exec(value)?.[1];
    return from !== undefined && text.includes(`${from} = uniqueId(`);
}

test("no two ids are the same", () => {
    const ids = [uniqueId("select"), uniqueId("select"), uniqueId("thumb")];
    assert.equal(new Set(ids).size, 3);
    for (const id of ids) assert.match(id, /^udoc-(select|thumb)-\w+-\d+$/);
});

test("nor those of two copies of the package on a page", async () => {
    // Node loads a module again under another address, which TypeScript doesn't know.
    const again = "../../src/app/unique-id.ts?again";
    const other = (await import(again)) as { uniqueId: typeof uniqueId };
    assert.notEqual(other.uniqueId, uniqueId);
    const ids = Array.from({ length: 9 }, () => [uniqueId("select"), other.uniqueId("select")]).flat();
    assert.equal(new Set(ids).size, ids.length);
});

test("every id an element is given is one of these", () => {
    const fixed: string[] = [];
    let given = 0;
    for (const source of SOURCES) {
        for (const entry of readdirSync(join(PACKAGES, source), { recursive: true, withFileTypes: true })) {
            if (!entry.isFile() || !entry.name.endsWith(".ts")) continue;
            const path = join(entry.parentPath, entry.name);
            const text = readFileSync(path, "utf8");
            const ids = [...text.matchAll(GIVEN)];
            given += ids.length;
            const wrong = [...ids.filter(([, value]) => !isUnique(text, value!)), ...text.matchAll(WRITTEN)];
            for (const [one] of wrong) fixed.push(`${relative(PACKAGES, path)}: ${one}`);
        }
    }
    assert.deepEqual(fixed, []);
    assert.ok(given > 0, "the scan found no ids, so it no longer sees how they are given");
});
