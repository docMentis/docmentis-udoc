/**
 * When the button with the focus shows its tooltip. On stand-in elements, as this suite has no
 * DOM.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import { createFocusTooltip } from "../../src/app/focus-tooltip.ts";

/** Longer than the focus has to rest, and than it takes to see that a button went. */
const LONG = 1000;

/** A button, with the focus ring where `ring`. */
const button = (title: string, textContent = "", ring = true) => {
    const at = { left: 10, top: 10 };
    const made = {
        title,
        textContent,
        ring,
        at,
        matches: () => made.ring,
        getBoundingClientRect: () => ({ ...at }),
    };
    return made;
};

/** The app, and what shows in it. */
function app() {
    const root = new EventTarget() as EventTarget & Record<string, unknown>;
    let shown = false;
    const tooltip = { textContent: "", setAttribute: () => {}, remove: () => (shown = false) };
    root.ownerDocument = { createElement: () => tooltip };
    root.append = () => (shown = true);
    const made = createFocusTooltip(root as unknown as HTMLElement, () => {});
    const send = (type: string, target?: object): void => {
        const event = new Event(type);
        if (target) Object.defineProperty(event, "target", { value: target });
        root.dispatchEvent(event);
    };
    return { send, text: () => (shown ? tooltip.textContent : null), destroy: made.destroy };
}

beforeEach(() => mock.timers.enable({ apis: ["setTimeout", "setInterval"] }));
afterEach(() => mock.timers.reset());

test("a button with only an icon shows its title once the focus has rested on it", () => {
    const { send, text } = app();
    send("focusin", button("Search (⌘F)"));
    assert.equal(text(), null);
    mock.timers.tick(LONG);
    assert.equal(text(), "Search (⌘F)");
});

test("one the focus only passes shows none", () => {
    const { send, text } = app();
    send("focusin", button("Undo"));
    send("focusout");
    send("focusin", button("Redo"));
    mock.timers.tick(LONG);
    assert.equal(text(), "Redo");
});

test("nor does one without the focus ring, or whose own words say it", () => {
    for (const none of [button("Undo", "", false), button("Reply", "Reply"), button("")]) {
        const { send, text } = app();
        send("focusin", none);
        mock.timers.tick(LONG);
        assert.equal(text(), null);
    }
    const { send, text } = app();
    send("focusin", button("Save Comment", "Save"));
    mock.timers.tick(LONG);
    assert.equal(text(), "Save Comment");
});

test("a key, a press or the focus leaving takes it away", () => {
    for (const type of ["keydown", "pointerdown", "focusout"]) {
        const { send, text } = app();
        send("focusin", button("Undo"));
        mock.timers.tick(LONG);
        send(type);
        assert.equal(text(), null, type);
        mock.timers.tick(LONG);
        assert.equal(text(), null, type);
    }
});

test("so does its button moving, or going with no word of it", () => {
    const moves = (undo: ReturnType<typeof button>) => (undo.at.top = 0);
    const goes = (undo: ReturnType<typeof button>) => (undo.ring = false);
    for (const change of [moves, goes]) {
        const { send, text } = app();
        const undo = button("Undo");
        send("focusin", undo);
        mock.timers.tick(LONG);
        assert.equal(text(), "Undo");
        change(undo);
        mock.timers.tick(LONG);
        assert.equal(text(), null);
    }
});

test("nothing shows any more once it is destroyed", () => {
    const { send, text, destroy } = app();
    send("focusin", button("Undo"));
    destroy();
    send("focusin", button("Undo"));
    mock.timers.tick(LONG);
    assert.equal(text(), null);
});
