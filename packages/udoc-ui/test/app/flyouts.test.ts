/**
 * What opens and closes a menu row's fly-out: a mouse by hovering, a finger or
 * a key by pressing the row, one open at a time. On stand-in elements, as this
 * suite has no DOM: where a fly-out is placed isn't covered.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { createFlyouts } from "../../src/app/components/flyouts.ts";

/** An element with only what the fly-outs use of one. */
class StandIn extends EventTarget {
    className = "";
    disabled = false;
    onscroll: (() => void) | null = null;
    readonly attributes = new Map<string, string>();
    readonly classes = new Set<string>();
    readonly classList = {
        add: (...names: string[]) => names.forEach((name) => this.classes.add(name)),
        remove: (...names: string[]) => names.forEach((name) => this.classes.delete(name)),
    };
    readonly style = { removeProperty: () => "" };
    append(): void {}
    /** The focus is in none. */
    contains(): boolean {
        return false;
    }
    /** Outside the app, so nothing is placed. */
    closest(): null {
        return null;
    }
    setAttribute(name: string, value: string): void {
        this.attributes.set(name, value);
    }
}

(globalThis as { document?: unknown }).document = { createElement: () => new StandIn() };

const as = <T>(element: StandIn): T => element as unknown as T;

/** A panel with a fly-out row for each of `names`, driven as a browser would. */
function panelOf(...names: string[]) {
    const panel = new StandIn();
    const flyouts = createFlyouts(as<HTMLElement>(panel));
    const filled: string[] = [];
    const rows = new Map(
        names.map((name) => {
            const row = new StandIn();
            const sub = new StandIn();
            const wrap = flyouts.add(as<HTMLButtonElement>(row), as<HTMLElement>(sub), {
                fill: () => filled.push(name),
                stays: name === "Color",
            });
            return [name, { row, sub, wrap }];
        }),
    );
    const point = (name: string, type: string, pointerType: string) =>
        rows.get(name)!.wrap.dispatchEvent(Object.assign(new Event(type), { pointerType }));
    return {
        panel,
        filled,
        rows,
        enter: (name: string, by = "mouse") => point(name, "pointerenter", by),
        leave: (name: string, by = "mouse") => point(name, "pointerleave", by),
        press: (name: string) => rows.get(name)!.row.dispatchEvent(new Event("click")),
        /** A finger comes and goes around the click it makes. */
        tap(name: string) {
            this.enter(name, "touch");
            this.leave(name, "touch");
            this.press(name);
        },
        open: () => [...rows].filter(([, { sub }]) => sub.classes.has("udoc-submenu--open")).map(([name]) => name),
    };
}

test("one tap opens a fly-out, and another closes it", () => {
    const menu = panelOf("Weight", "Dashes");
    menu.tap("Weight");
    assert.deepEqual(menu.open(), ["Weight"]);
    assert.equal(menu.rows.get("Weight")!.row.attributes.get("aria-expanded"), "true");
    menu.tap("Weight");
    assert.deepEqual(menu.open(), []);
    assert.equal(menu.rows.get("Weight")!.row.attributes.get("aria-expanded"), "false");
});

test("one is open at a time, by tap or by key", () => {
    const menu = panelOf("Weight", "Dashes");
    menu.tap("Weight");
    menu.tap("Dashes");
    assert.deepEqual(menu.open(), ["Dashes"]);
    menu.press("Weight");
    assert.deepEqual(menu.open(), ["Weight"]);
});

test("a mouse opens it by hovering, and closes it by leaving", () => {
    const menu = panelOf("Weight", "Dashes");
    menu.enter("Weight");
    assert.deepEqual(menu.open(), ["Weight"]);
    menu.leave("Weight");
    assert.deepEqual(menu.open(), []);
});

test("one that stays closes when another row is pointed at, not before", () => {
    const menu = panelOf("Color", "Repeat");
    menu.enter("Color");
    menu.leave("Color");
    menu.enter("Color");
    assert.deepEqual(menu.open(), ["Color"]);
    assert.deepEqual(menu.filled, ["Color"], "come back to, it is as it was left");
    // A browser enters the next row before it leaves this one's.
    menu.enter("Repeat");
    menu.leave("Color");
    assert.deepEqual(menu.open(), ["Repeat"]);
});

test("a disabled row opens none, and scrolling the panel closes the one open", () => {
    const menu = panelOf("Weight", "Dashes");
    menu.rows.get("Dashes")!.row.disabled = true;
    menu.enter("Dashes");
    menu.press("Dashes");
    assert.deepEqual(menu.open(), []);
    menu.press("Weight");
    menu.panel.onscroll?.();
    assert.deepEqual(menu.open(), []);
});
