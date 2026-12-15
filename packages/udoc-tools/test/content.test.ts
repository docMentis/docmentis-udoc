/**
 * A tool's output as content for a model: its JSON as text, each picture in it
 * given after as a picture of its own, and each text of the document with its
 * source given after as a source, each named in the text where it was.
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

test("each text with a source is cut out, named in the text, and given after the pictures in order", () => {
    const output = {
        blocks: [
            { kind: "paragraph", text: "Q3 Results", source: "udoc:text?story=s&start=0&end=10" },
            { kind: "picture", image: { type: "image", mimeType: "image/png", data: "AAA" } },
            { kind: "paragraph", text: "Up 4%\nOn plan", source: "udoc:text?story=t&slide=2" },
        ],
    };
    assert.deepEqual(toolContent(output), [
        {
            type: "text",
            text:
                '{"blocks":[{"kind":"paragraph","text":"[source 1]"},{"kind":"picture","image":"[image 1]"},' +
                '{"kind":"paragraph","text":"[source 2]"}]}',
        },
        { type: "image", mimeType: "image/png", data: "AAA" },
        { type: "source", source: "udoc:text?story=s&start=0&end=10", title: "Text", text: "Q3 Results" },
        { type: "source", source: "udoc:text?story=t&slide=2", title: "Slide 2", text: "Up 4%\nOn plan" },
    ]);
});

test("an empty text stays in the text, its source dropped", () => {
    const output = { text: " ", source: "udoc:text?page=3" };
    assert.deepEqual(toolContent(output), [{ type: "text", text: '{"text":" "}' }]);
});

test("a source that isn't a document's stays text", () => {
    const output = { text: "Hubble", source: "https://example.com" };
    assert.deepEqual(toolContent(output), [{ type: "text", text: JSON.stringify(output) }]);
});

test("sources are numbered on from the first given", () => {
    const output = [
        { text: "Q3 Results", source: "udoc:text?page=1" },
        { text: "Up 4%", source: "udoc:text?page=2" },
    ];
    assert.deepEqual(toolContent(output, { firstSource: 4 }), [
        { type: "text", text: '[{"text":"[source 4]"},{"text":"[source 5]"}]' },
        { type: "source", source: "udoc:text?page=1", title: "Page 1", text: "Q3 Results" },
        { type: "source", source: "udoc:text?page=2", title: "Page 2", text: "Up 4%" },
    ]);
});

test("a host whose model can't cite a source keeps each text in the JSON, its source dropped", () => {
    const output = {
        blocks: [
            { kind: "paragraph", text: "Q3 Results", source: "udoc:text?page=1" },
            { kind: "picture", image: { type: "image", mimeType: "image/png", data: "AAA" } },
        ],
    };
    assert.deepEqual(toolContent(output, { sources: false }), [
        {
            type: "text",
            text: '{"blocks":[{"kind":"paragraph","text":"Q3 Results"},{"kind":"picture","image":"[image 1]"}]}',
        },
        { type: "image", mimeType: "image/png", data: "AAA" },
    ]);
});
