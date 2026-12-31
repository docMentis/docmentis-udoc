/**
 * What Escape does to a menu a number is being typed in. On stand-in elements,
 * as this suite has no DOM.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { createMenuController } from "../../src/framework/menu.ts";

/** An element with only what the controller uses of one, holding `inside`. */
class StandIn extends EventTarget {
    readonly style: { display?: string } = {};
    readonly inside: readonly EventTarget[];
    constructor(...inside: EventTarget[]) {
        super();
        this.inside = inside;
    }
    contains(target: EventTarget): boolean {
        return target === this || this.inside.includes(target);
    }
    /** No menu by its role, so its keys but Escape are its own. */
    getAttribute(): null {
        return null;
    }
}

/** Escape, or another key, pressed on `target`. */
const press = (page: EventTarget, target: EventTarget, key = "Escape") => {
    const event = Object.assign(new Event("keydown"), { key });
    Object.defineProperty(event, "target", { value: target });
    page.dispatchEvent(event);
};

test("Escape has the field typed in let go before its menu closes over it", () => {
    const page = new EventTarget();
    (globalThis as { document?: unknown }).document = page;
    const [field, elsewhere] = [new EventTarget(), new EventTarget()];
    const panel = new StandIn(field);
    const menu = createMenuController(null, panel as unknown as HTMLElement);
    const told: string[] = [];
    field.addEventListener("cancel", () => told.push(`field, menu ${menu.isOpen ? "open" : "closed"}`));
    elsewhere.addEventListener("cancel", () => told.push("elsewhere"));

    press(page, field);
    assert.deepEqual(told, [], "a closed menu has no say");
    menu.open();
    press(page, field, "1");
    assert.deepEqual([told, menu.isOpen], [[], true]);
    press(page, field);
    assert.deepEqual([told, menu.isOpen], [["field, menu open"], false]);
    menu.open();
    press(page, elsewhere);
    assert.deepEqual([told.length, menu.isOpen], [1, false], "nor over a field that isn't in it");
});
