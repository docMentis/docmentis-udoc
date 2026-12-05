/**
 * Checking a call's input against its tool's schema: what passes, and the
 * words a model is told when something doesn't.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { problemWith } from "../src/schema.ts";
import type { ObjectSchema } from "../src/schema.ts";

const schema: ObjectSchema = {
    type: "object",
    properties: {
        shape_id: { type: "string" },
        count: { type: "integer" },
        scale: { type: "number" },
        bold: { type: "boolean" },
        align: { type: "string", enum: ["left", "center", "right"] },
        points: {
            type: "array",
            items: {
                type: "object",
                properties: { x: { type: "number" }, y: { type: "number" } },
                required: ["x", "y"],
            },
        },
        note: { type: "null" },
    },
    required: ["shape_id"],
    additionalProperties: false,
};

test("input that matches its schema passes", () => {
    assert.equal(problemWith(schema, { shape_id: "s1" }), undefined);
    assert.equal(
        problemWith(schema, {
            shape_id: "s1",
            count: 3,
            scale: 1.5,
            bold: false,
            align: "center",
            points: [{ x: 0, y: 1 }],
            note: null,
        }),
        undefined,
    );
});

test("input that isn't an object is refused", () => {
    for (const input of [undefined, null, "s1", 1, ["s1"]]) {
        assert.equal(problemWith(schema, input), "The input must be an object");
    }
});

test("a missing property is named", () => {
    assert.equal(problemWith(schema, {}), "`shape_id` is required");
    assert.equal(problemWith(schema, { shape_id: "s1", points: [{ x: 0 }] }), "`points[0].y` is required");
});

test("a property of the wrong type is named, with the type it takes", () => {
    assert.equal(problemWith(schema, { shape_id: 1 }), "`shape_id` must be a string");
    assert.equal(problemWith(schema, { shape_id: "s1", count: 1.5 }), "`count` must be an integer");
    assert.equal(problemWith(schema, { shape_id: "s1", scale: "2" }), "`scale` must be a number");
    assert.equal(problemWith(schema, { shape_id: "s1", scale: Number.NaN }), "`scale` must be a number");
    assert.equal(problemWith(schema, { shape_id: "s1", bold: "yes" }), "`bold` must be true or false");
    assert.equal(problemWith(schema, { shape_id: "s1", points: {} }), "`points` must be an array");
    assert.equal(problemWith(schema, { shape_id: "s1", points: [{ x: 0, y: "1" }] }), "`points[0].y` must be a number");
    assert.equal(problemWith(schema, { shape_id: "s1", note: 0 }), "`note` must be null");
});

test("a value outside an enum is told the values it takes", () => {
    assert.equal(
        problemWith(schema, { shape_id: "s1", align: "justify" }),
        '`align` must be one of "left", "center", "right"',
    );
});

test("a property the schema doesn't name is refused only where it says so", () => {
    assert.equal(problemWith(schema, { shape_id: "s1", colour: "red" }), "The input has no property `colour`");
    assert.equal(problemWith(schema, { shape_id: "s1", points: [{ x: 0, y: 1, z: 2 }] }), undefined);
});

test("a property inherited, rather than given, doesn't count as given", () => {
    assert.equal(problemWith(schema, Object.create({ shape_id: "s1" })), "`shape_id` is required");
});
