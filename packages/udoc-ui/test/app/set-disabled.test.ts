/**
 * A button disabled while it has the focus. On stand-in elements, as this suite
 * has no DOM.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { setDisabled } from "../../src/app/a11y.ts";

/** A button with only what is used of one. */
class StandIn extends EventTarget {
    disabled = false;
    readonly attributes = new Map<string, string>();
    getAttribute(name: string): string | null {
        return this.attributes.get(name) ?? null;
    }
    setAttribute(name: string, value: string): void {
        this.attributes.set(name, value);
    }
    removeAttribute(name: string): void {
        this.attributes.delete(name);
    }
}

const page = { activeElement: null as StandIn | null };
(globalThis as { document?: unknown }).document = page;

/** A button, whether a press of it is heard, and its state. */
function made() {
    const button = new StandIn();
    return {
        button,
        disable: (disabled: boolean) => setDisabled(button as unknown as HTMLButtonElement, disabled),
        /** Heard after what is on the button: Node calls listeners in turn, a browser
         *  those that capture first. */
        heard: () => {
            let heard = false;
            button.addEventListener("click", () => (heard = true), { once: true });
            button.dispatchEvent(new Event("click", { cancelable: true }));
            return heard;
        },
        state: () => [button.disabled, button.getAttribute("aria-disabled")],
    };
}

test("one without the focus is disabled", () => {
    const { disable, state } = made();
    disable(true);
    assert.deepEqual(state(), [true, null]);
    disable(false);
    assert.deepEqual(state(), [false, null]);
});

test("one with the focus keeps it, and does nothing, until the focus leaves", () => {
    const { button, disable, heard, state } = made();
    page.activeElement = button;
    disable(true);
    disable(true);
    assert.deepEqual(state(), [false, "true"]);
    assert.equal(heard(), false);

    // The window left, which gives the focus back.
    button.dispatchEvent(new Event("focusout"));
    assert.deepEqual(state(), [false, "true"]);

    page.activeElement = null;
    button.dispatchEvent(new Event("focusout"));
    assert.deepEqual(state(), [true, null]);
});

test("one enabled again is pressed as before", () => {
    const { button, disable, heard, state } = made();
    page.activeElement = button;
    disable(true);
    disable(false);
    assert.deepEqual(state(), [false, null]);
    assert.equal(heard(), true);
    page.activeElement = null;
    button.dispatchEvent(new Event("focusout"));
    assert.deepEqual(state(), [false, null], "left, it stays enabled");
});
