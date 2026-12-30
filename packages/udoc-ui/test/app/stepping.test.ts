import assert from "node:assert/strict";
import test from "node:test";
import { stepped } from "../../src/app/stepping.ts";

test("a step goes to the next whole step", () => {
    assert.equal(stepped(1, 1, { step: 0.25 }), 1.25);
    assert.equal(stepped(1.2, 1, { step: 0.25 }), 1.25);
    assert.equal(stepped(1.2, -1, { step: 0.25 }), 1);
    assert.equal(stepped(-0.1, 1, { step: 1 }), 0);
});

test("a number stepped again and again picks up nothing of a float's", () => {
    let value = 0;
    for (let i = 0; i < 10; i++) value = stepped(value, 1, { step: 0.1 });
    assert.equal(value, 1);
    for (let i = 0; i < 7; i++) value = stepped(value, -1, { step: 0.1 });
    assert.equal(value, 0.3);
});

test("a step stays in its range", () => {
    assert.equal(stepped(59, 1, { step: 0.25, max: 59 }), 59);
    assert.equal(stepped(0.1, -1, { step: 0.25, min: 0.01 }), 0.01);
    assert.equal(stepped(0, -1, { step: 1, min: 0 }), 0);
});
