/**
 * A tool's output as content for a model: its JSON as text, each picture in it
 * given after as a picture of its own, named in the text where it was.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { toolContent } from "../src/content.ts";

test("an output without pictures is its JSON", () => {
    assert.deepEqual(toolContent({ matches: [], more: false }), [
        { type: "text", text: '{"matches":[],"more":false}' },
    ]);
});

test("each picture is cut out, named in the text, and given after it in order", () => {
    const image = (data: string) => ({ type: "image", mimeType: "image/png", data });
    const output = {
        slides: [
            { n: 1, image: image("AAA") },
            { n: 2, image: image("BBB") },
        ],
        next: 3,
    };
    assert.deepEqual(toolContent(output), [
        {
            type: "text",
            text: '{"slides":[{"n":1,"image":"[image 1]"},{"n":2,"image":"[image 2]"}],"next":3}',
        },
        { type: "image", mimeType: "image/png", data: "AAA" },
        { type: "image", mimeType: "image/png", data: "BBB" },
    ]);
});

test("an object that only looks like a picture in part stays text", () => {
    const output = { type: "image", mimeType: "image/png" };
    assert.deepEqual(toolContent(output), [{ type: "text", text: JSON.stringify(output) }]);
});
