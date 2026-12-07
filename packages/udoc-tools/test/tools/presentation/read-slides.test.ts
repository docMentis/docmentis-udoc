/**
 * `read_slides` in a presentation: each slide's shapes back to front, by what
 * they are and what they say, a group's within it, and its speaker notes; the
 * slides of a range; stopping short at its size limit, saying where to go on;
 * and, live, the demo's sample presentation's.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShapeNode } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { group, shape, slidesSession, tableFrame } from "../../model.ts";

/** A picture, a video where `media` says so, with `alt` as its alternative text. */
function picture(id: string, name: string, alt: string | null, media = false): ShapeNode {
    return {
        picture: { id, nonVisual: { name, placeholder: null, description: alt, ...(media ? { media: {} } : {}) } },
    } as unknown as ShapeNode;
}

/** A graphic frame holding `graphic`, something other than a table. */
function frame(id: string, name: string, graphic: object): ShapeNode {
    return { graphicFrame: { id, nonVisual: { name, placeholder: null }, graphic } } as unknown as ShapeNode;
}

test("a slide's shapes are told back to front, by what they are and what they say, and its notes", async () => {
    const session = slidesSession([
        {
            id: "a",
            shapes: [
                shape("title", "Title 1", { placeholder: "title", text: ["Q3 Results"] }),
                shape("empty", "Text Placeholder 2", { placeholder: "body", text: [" "] }),
                shape("oval", "Oval 3"),
                shape("note", "TextBox 4", { text: ["Draft", "not final"], hidden: true }),
                picture("photo", "Picture 5", " A rocket on its pad "),
                picture("clip", "Video 6", null, true),
                tableFrame("table", "Table 7", [
                    ["Quarter", "Revenue"],
                    ["Q3", "12"],
                ]),
                frame("chart", "Chart 8", { chart: "0-1" }),
                frame("smart", "Diagram 9", { diagram: {} }),
                group("group", "Group 10", shape("label", "TextBox 11", { text: ["Up 4%"] })),
            ],
            notes: [
                shape("image", "Slide Image Placeholder 1", { placeholder: "slideImage" }),
                shape("body", "Notes Placeholder 2", { placeholder: "body", text: ["Speak slowly.", ""] }),
                shape("number", "Slide Number Placeholder 3", { placeholder: "slideNumber", text: ["1"] }),
            ],
        },
    ]);
    assert.deepEqual(await callTool(session, "read_slides", {}), {
        slides: [
            {
                n: 1,
                id: "a",
                layout: "Title and Content",
                shapes: [
                    { id: "title", name: "Title 1", kind: "shape", placeholder: "title", text: "Q3 Results" },
                    { id: "empty", name: "Text Placeholder 2", kind: "shape", placeholder: "body" },
                    { id: "oval", name: "Oval 3", kind: "shape" },
                    { id: "note", name: "TextBox 4", kind: "shape", hidden: true, text: "Draft\nnot final" },
                    { id: "photo", name: "Picture 5", kind: "picture", alt: "A rocket on its pad" },
                    { id: "clip", name: "Video 6", kind: "media" },
                    {
                        id: "table",
                        name: "Table 7",
                        kind: "table",
                        table: [
                            ["Quarter", "Revenue"],
                            ["Q3", "12"],
                        ],
                    },
                    { id: "chart", name: "Chart 8", kind: "chart" },
                    { id: "smart", name: "Diagram 9", kind: "diagram" },
                    {
                        id: "group",
                        name: "Group 10",
                        kind: "group",
                        shapes: [{ id: "label", name: "TextBox 11", kind: "shape", text: "Up 4%" }],
                    },
                ],
                notes: "Speak slowly.",
            },
        ],
    });
});

test("a range reads its slides alone, a hidden one and one on an unnamed layout told as such", async () => {
    const session = slidesSession([
        { id: "a" },
        { id: "b", hidden: true },
        { id: "c", layout: "unnamed" },
        { id: "d" },
    ]);
    const read = async (input: { from?: number; to?: number }) =>
        (await callTool(session, "read_slides", input)).slides.map(({ n, id, layout, hidden }) => ({
            n,
            id,
            ...(layout !== undefined ? { layout } : {}),
            ...(hidden ? { hidden } : {}),
        }));
    assert.deepEqual(await read({ from: 2, to: 3 }), [
        { n: 2, id: "b", layout: "Title and Content", hidden: true },
        { n: 3, id: "c" },
    ]);
    assert.deepEqual(
        (await read({ from: 4, to: 9 })).map(({ n }) => n),
        [4],
    );
    assert.deepEqual(await read({ from: 5 }), []);
});

test("reading stops short at its size limit, saying where to go on, but always gives a slide", async () => {
    const big = (id: string, characters: number) => ({
        id,
        shapes: [shape("box", "TextBox 1", { text: ["x".repeat(characters)] })],
    });
    const session = slidesSession([big("a", 25_000), big("b", 25_000), big("c", 25_000), big("d", 100_000)]);
    const first = await callTool(session, "read_slides", {});
    assert.deepEqual(
        first.slides.map(({ n }) => n),
        [1, 2],
    );
    assert.equal(first.next, 3);
    const rest = await callTool(session, "read_slides", { from: 4 });
    assert.deepEqual(
        rest.slides.map(({ n }) => n),
        [4],
    );
    assert.equal(rest.next, undefined);
});

test("live: the sample presentation read whole, and a slide of it alone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const whole = await callTool(session, "read_slides", {});
        assert.equal(whole.slides.length, 10);
        assert.equal(whole.next, undefined);
        const second = await callTool(session, "read_slides", { from: 2, to: 2 });
        assert.deepEqual(second.slides, [whole.slides[1]]);
        const texts = second.slides[0]!.shapes.flatMap(({ text }) => (text ? [text] : []));
        assert.ok(texts.includes("MISSION OVERVIEW"), JSON.stringify(texts));
    });
});
