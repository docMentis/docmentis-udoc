/** Which text on the clipboard is a fragment to paste, rather than text. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { parseFragment } from "@docmentis/udoc-ui/internal";

test("a fragment says where it was copied and what", () => {
    const fragment = { portable: { source: "5", content: { pages: { pages: [] } } } };
    assert.deepEqual(parseFragment(JSON.stringify(fragment)), fragment);
});

test("one from an earlier version, or a damaged one, is none", () => {
    for (const value of [
        { portable: { pages: { pages: [] } } },
        { spreadsheet: { cells: {} } },
        { spreadsheet: { source: "5", content: null } },
        { spreadsheet: { source: "5", content: "cells" } },
        { presentation: null },
        { project: { source: "5", content: {} } },
        [],
        null,
    ]) {
        assert.equal(parseFragment(JSON.stringify(value)), null, JSON.stringify(value));
    }
    assert.equal(parseFragment("{"), null);
});
