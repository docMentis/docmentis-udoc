/**
 * When the document shows that it has the focus. On stand-in elements and a stand-in window,
 * as this suite has no DOM.
 */

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { createDocumentFocusRing } from "../../src/app/document-focus-ring.ts";
import type { DocumentFocusRing } from "../../src/app/document-focus-ring.ts";

const page = { activeElement: null as unknown };
const view = new EventTarget();
Object.assign(globalThis, { document: page, window: view });

let ring: DocumentFocusRing | undefined;
afterEach(() => ring?.destroy());

const send = (type: string, fields: Record<string, unknown> = {}): void => {
    const event = new Event(type);
    for (const [name, value] of Object.entries(fields)) Object.defineProperty(event, name, { value });
    view.dispatchEvent(event);
};

/** A canvas's host with its hidden field, something outside the document, and what a user does
 *  to them. */
function made() {
    const classes = new Set<string>();
    const host = {
        classList: { toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)) },
    };
    const [field, button] = [{}, {}];
    page.activeElement = null;
    const made_ = createDocumentFocusRing(host as unknown as HTMLElement, field as unknown as HTMLElement);
    ring = made_;
    return {
        host,
        field,
        button,
        ring: made_,
        key: () => send("keydown"),
        press: () => send("pointerdown"),
        /** Move the focus to `to`, or to nothing. */
        focus: (to: object | null) => {
            const from = page.activeElement;
            page.activeElement = null;
            if (from) send("focusout", { target: from, relatedTarget: to });
            page.activeElement = to;
            if (to) send("focusin", { target: to, relatedTarget: from });
        },
        leaveWindow: () => {
            send("focusout", { target: page.activeElement, relatedTarget: null });
            send("blur");
        },
        returnToWindow: () => send("focusin", { target: page.activeElement, relatedTarget: null }),
        ringed: () => classes.size > 0,
    };
}

test("a key that brings the focus to the document rings it, until the focus goes", () => {
    for (const to of ["host", "field"] as const) {
        for (const then of ["button", null] as const) {
            const user = made();
            user.key();
            user.focus(user[to]);
            assert.equal(user.ringed(), true, to);
            user.focus(then && user[then]);
            assert.equal(user.ringed(), false, `${to}, then ${then}`);
            user.ring.destroy();
        }
    }
});

test("the focus coming after a press, or after nothing, doesn't ring it", () => {
    const { field, key, press, focus, ringed } = made();
    focus(field);
    assert.equal(ringed(), false, "after nothing");
    focus(null);
    key();
    press();
    focus(field);
    assert.equal(ringed(), false, "after a press");
});

test("the focus going from the host to the field, or back, changes nothing", () => {
    const { host, field, key, press, focus, ringed } = made();
    key();
    focus(host);
    focus(field);
    assert.equal(ringed(), true, "ringed");
    press();
    key();
    focus(host);
    assert.equal(ringed(), false, "not ringed, with a key used since");
});

test("a press takes it away", () => {
    const { field, key, press, focus, ringed } = made();
    key();
    focus(field);
    press();
    assert.equal(ringed(), false);
});

test("the caret shows the focus in its place, until it is gone or the focus comes again", () => {
    const { field, button, ring, key, press, focus, ringed } = made();
    key();
    focus(field);
    ring.setCaretShowsFocus(true);
    assert.equal(ringed(), false, "typed");
    ring.setCaretShowsFocus(false);
    assert.equal(ringed(), true, "the caret gone");
    ring.setCaretShowsFocus(true);
    focus(button);
    focus(field);
    assert.equal(ringed(), true, "the focus back");
    press();
    ring.setCaretShowsFocus(false);
    assert.equal(ringed(), false, "pressed since");
});

/** Tab let go, with nothing else held down or what `held` says. */
const tabUp = (held = {}) => send("keyup", { key: "Tab", ctrlKey: false, altKey: false, metaKey: false, ...held });

test("a Tab that comes from outside the window is only seen let go", () => {
    const { field, focus, ringed } = made();
    focus(field);
    tabUp({ ctrlKey: true });
    assert.equal(ringed(), false, "a browser's tabs switched");
    tabUp();
    assert.equal(ringed(), true);
});

test("a Tab the document takes itself doesn't ring it", () => {
    const { field, key, focus, ringed } = made();
    focus(field);
    key();
    tabUp();
    assert.equal(ringed(), false);
});

test("a Tab that only switched windows doesn't ring a document that was pressed", () => {
    const { field, press, focus, leaveWindow, returnToWindow, ringed } = made();
    press();
    focus(field);
    leaveWindow();
    returnToWindow();
    tabUp();
    assert.equal(ringed(), false);
});

test("the focus given to a control while the window is away takes the ring", () => {
    const { field, button, key, focus, leaveWindow, returnToWindow, ringed } = made();
    key();
    focus(field);
    leaveWindow();
    page.activeElement = button;
    returnToWindow();
    assert.equal(ringed(), false, "on the control");
    key();
    focus(field);
    assert.equal(ringed(), true, "back by a key");
});

test("a window that comes back shows what it showed", () => {
    const { field, key, press, focus, leaveWindow, returnToWindow, ringed } = made();
    key();
    focus(field);
    leaveWindow();
    returnToWindow();
    assert.equal(ringed(), true, "ringed");
    press();
    key();
    leaveWindow();
    returnToWindow();
    assert.equal(ringed(), false, "not ringed, with a key used since");
});
