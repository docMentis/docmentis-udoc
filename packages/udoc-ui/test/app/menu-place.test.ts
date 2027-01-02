import assert from "node:assert/strict";
import test from "node:test";
import { isSeen, menuPlace, tooltipPlace } from "../../src/app/components/placement.ts";

const app = { left: 8, top: 108, right: 1392, bottom: 852 };
const button = (left: number, top: number, width = 32) => ({ left, top, right: left + width, bottom: top + 28 });

test("a menu hangs under its button, their left edges in line", () => {
    assert.deepEqual(menuPlace(button(300, 200), { width: 200, height: 100 }, app), { left: 300, top: 232, room: 620 });
});

test("one that would run past the right has their right edges in line", () => {
    // An animation row's "…", at the panel's right edge.
    const { left, top } = menuPlace(button(1336, 217), { width: 258, height: 300 }, app);
    assert.equal(left + 258, 1368);
    assert.equal(top, 249);
});

test("one wider than there is on either side stays inside the app", () => {
    assert.equal(menuPlace(button(20, 200), { width: 1500, height: 100 }, app).left, 8);
    assert.equal(menuPlace(button(180, 200), { width: 300, height: 100 }, { ...app, right: 400 }).left, 8);
});

test("one that doesn't fit under its button hangs over it, where there is more room", () => {
    const { top } = menuPlace(button(300, 800), { width: 200, height: 300 }, app);
    assert.equal(top + 300, 796);
});

test("one too tall for either side takes the roomier, and never covers its button", () => {
    const under = menuPlace(button(300, 300), { width: 200, height: 2000 }, app);
    assert.equal(under.top, 332);
    assert.equal(under.top + under.room, app.bottom);
    const over = menuPlace(button(300, 600), { width: 200, height: 2000 }, app);
    assert.equal(over.top, app.top);
    assert.equal(over.top + over.room, 596);
});

test("a tooltip hangs as a menu does", () => {
    const at = button(1360, 800);
    const size = { width: 90, height: 24 };
    assert.deepEqual(tooltipPlace(at, size, app, false), menuPlace(at, size, app));
});

test("in a column it is beside the button, their middles in line", () => {
    assert.deepEqual(tooltipPlace(button(12, 200), { width: 90, height: 24 }, app, true), { left: 48, top: 202 });
    // On the right of the app, before it.
    assert.equal(tooltipPlace(button(1352, 200), { width: 90, height: 24 }, app, true).left + 90, 1348);
    // One taller than its button stays inside at the top and at the bottom.
    assert.equal(tooltipPlace(button(12, 108), { width: 90, height: 60 }, app, true).top, app.top);
    assert.equal(tooltipPlace(button(12, 824), { width: 90, height: 60 }, app, true).top + 60, app.bottom);
});

test("a button shows until all of it has scrolled past an edge", () => {
    assert.equal(isSeen(button(300, 200), app), true);
    assert.equal(isSeen(button(300, app.top - 27), app), true);
    assert.equal(isSeen(button(300, app.top - 28), app), false);
    assert.equal(isSeen(button(300, app.bottom), app), false);
});
