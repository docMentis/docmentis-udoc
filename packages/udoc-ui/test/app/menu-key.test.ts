/** Which keys open a context menu, and which `contextmenu` events a key made. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { isMenuKey, madeByKey } from "../../src/app/menu-key.ts";

const press = (
    key: string,
    held: { shiftKey?: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean } = {},
) => isMenuKey({ key, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...held });

test("the Menu key and Shift+F10 open a menu, and no others", () => {
    assert.equal(press("ContextMenu"), true);
    assert.equal(press("F10", { shiftKey: true }), true);
    assert.equal(press("F10"), false);
    assert.equal(press("ContextMenu", { shiftKey: true }), false);
    for (const key of ["ctrlKey", "altKey", "metaKey"]) {
        assert.equal(press("ContextMenu", { [key]: true }), false, key);
        assert.equal(press("F10", { shiftKey: true, [key]: true }), false, key);
    }
});

test("a pointer's event isn't taken for a key's", () => {
    assert.equal(madeByKey({ button: -1, ctrlKey: false, pointerType: "mouse" }), true);
    assert.equal(madeByKey({ button: 0, ctrlKey: false, pointerType: "" }), true);
    assert.equal(madeByKey({ button: 0, ctrlKey: false }), true);
    assert.equal(madeByKey({ button: 2, ctrlKey: false, pointerType: "mouse" }), false);
    // A Mac's Ctrl+click, and a finger or a pen held down.
    assert.equal(madeByKey({ button: 0, ctrlKey: true, pointerType: "mouse" }), false);
    assert.equal(madeByKey({ button: 0, ctrlKey: false, pointerType: "touch" }), false);
    assert.equal(madeByKey({ button: 0, ctrlKey: false, pointerType: "pen" }), false);
});
