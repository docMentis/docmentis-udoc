/**
 * The separators a new repeat within a paragraph writes between its items: as
 * a list in the UI's language joins them, the last apart, never "A, and B".
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { listSeparators } from "../src/list-separators.ts";

test("a list's separators are its language's, the last as a list of two writes it", () => {
    assert.deepEqual(listSeparators("en"), { join: ", ", last: " and " });
    assert.deepEqual(listSeparators("en-US"), { join: ", ", last: " and " });
    assert.deepEqual(listSeparators("fr"), { join: ", ", last: " et " });
    assert.deepEqual(listSeparators("de"), { join: ", ", last: " und " });
    assert.deepEqual(listSeparators("zh-CN"), { join: "、", last: "和" });
    assert.deepEqual(listSeparators("ja"), { join: "、", last: "、" });
});
