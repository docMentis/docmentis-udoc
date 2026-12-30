import assert from "node:assert/strict";
import test from "node:test";
import { typedOption } from "../../src/app/typed-option.ts";

const labels = ["None", "Solid", "Gradient", "Pattern", "Picture", "Pink"];

test("a letter goes to the next option it starts", () => {
    assert.equal(typedOption(labels, "p", -1), 3);
    assert.equal(typedOption(labels, "p", 3), 4);
    assert.equal(typedOption(labels, "P", 5), 3);
});

test("a letter pressed again and again goes through those it starts", () => {
    assert.equal(typedOption(labels, "pp", 3), 4);
    assert.equal(typedOption(labels, "ppp", 4), 5);
});

test("a word being typed stays on the option it still starts", () => {
    assert.equal(typedOption(labels, "pi", 4), 4);
    assert.equal(typedOption(labels, "pin", 4), 5);
});

test("what starts none goes to none", () => {
    assert.equal(typedOption(labels, "x", 0), -1);
    assert.equal(typedOption([], "p", -1), -1);
});
