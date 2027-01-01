/** What a live region holds as messages come. On stand-in elements, as this suite has no DOM. */

import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

import { createLiveRegion } from "../../src/app/a11y.ts";

/** An element with only what is used of one. */
class StandIn {
    className = "";
    textContent = "";
    children: StandIn[] = [];
    parent: StandIn | null = null;
    setAttribute(): void {}
    append(child: StandIn): void {
        child.parent = this;
        this.children.push(child);
    }
    remove(): void {
        this.parent!.children = this.parent!.children.filter((child) => child !== this);
    }
}

(globalThis as { document?: unknown }).document = { createElement: () => new StandIn() };

/** A region, and the messages it holds. */
function made() {
    const { el, announce } = createLiveRegion();
    return { announce, held: () => (el as unknown as StandIn).children.map((line) => line.textContent) };
}

/** Let `ms` go by in short steps, as a timer set in one counts from its end. */
const wait = (ms: number): void => {
    for (let at = 0; at < ms; at += 10) mock.timers.tick(10);
};

beforeEach(() => {
    mock.timers.reset();
    mock.timers.enable({ apis: ["setTimeout"] });
});

test("the same message again is added again, and each goes in its time", () => {
    const { announce, held } = made();
    announce("Undone");
    assert.deepEqual(held(), []);
    wait(1000);
    announce("Undone");
    wait(1000);
    assert.deepEqual(held(), ["Undone", "Undone"]);
    wait(5500);
    assert.deepEqual(held(), ["Undone"]);
    wait(1000);
    assert.deepEqual(held(), []);
});

test("two at once are both added, in turn", () => {
    const { announce, held } = made();
    announce("Page 5 of 12");
    announce("Zoom 125%");
    wait(1000);
    assert.deepEqual(held(), ["Page 5 of 12", "Zoom 125%"]);
});

test("of many in a row the first and the last are added", () => {
    const { announce, held } = made();
    for (let result = 2; result <= 20; result++) {
        announce(`Result ${result} of 26`);
        wait(50);
    }
    assert.deepEqual(held(), ["Result 2 of 26"]);
    wait(1000);
    assert.deepEqual(held(), ["Result 2 of 26", "Result 20 of 26"]);
    announce("Result 21 of 26");
    wait(1000);
    assert.equal(held().at(-1), "Result 21 of 26");
});
