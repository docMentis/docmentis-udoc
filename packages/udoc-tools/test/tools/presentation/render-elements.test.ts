/**
 * `render_shapes` and `render_text` on a slide: a shape cropped to what it
 * paints, lifted onto the slide however it's turned, with 12 points around it,
 * cut to the slide, 1024 pixels on its long side up to 8 to a point; one that
 * shows nowhere without a picture; more than 10 refused. A text cropped to the
 * lines of the paragraphs its range runs through, a cell's lifted from the
 * cell's corner; speaker notes, not laid out, refused. And, live, the demo's
 * sample presentation's shapes and texts.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Affine, Rect } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { type Rendered, VERSION, shape, slidesSession, tableFrame } from "../../model.ts";

/** The transform that moves a space `x` across and `y` down. */
const move = (x: number, y: number): Affine => ({
    scaleX: 1,
    skewY: 0,
    skewX: 0,
    scaleY: 1,
    translateX: x,
    translateY: y,
});

/** A rect from its corners. */
const rect = (x0: number, y0: number, x1: number, y1: number): Rect => ({ x0, y0, x1, y1 });

/** The stand-in's picture of slide 1. */
const IMAGE = { type: "image", mimeType: "image/png", data: btoa("\x00") } as const;

/**
 * A slide 960 by 540 points: a box with a shadow, one turned a quarter, a
 * hidden one, one off the slide and one past its corner; a text of two
 * paragraphs and a table, each with its frame inset; and speaker notes.
 */
function slide(rendered: Rendered[]) {
    return slidesSession(
        [
            {
                id: "s1",
                shapes: [
                    shape("box", "Box"),
                    shape("turned", "Turned"),
                    shape("hidden", "Hidden", { hidden: true }),
                    shape("off", "Off"),
                    shape("corner", "Corner"),
                    shape("text", "Text", { text: ["First paragraph", "Second"] }),
                    tableFrame("table", "Table", [
                        ["a", "b"],
                        ["c", "d"],
                    ]),
                ],
                notes: [shape("notes", "Notes", { placeholder: "body", text: ["Say this"] })],
                placements: {
                    box: [rect(0, 0, 200, 100), move(100, 50)],
                    // A quarter turn clockwise, its corner at (300, 100).
                    turned: [rect(0, 0, 40, 20), { ...move(300, 100), scaleX: 0, skewY: 1, skewX: -1, scaleY: 0 }],
                    off: [rect(0, 0, 10, 10), move(1000, 0)],
                    corner: [rect(0, 0, 100, 100), move(-50, -50)],
                    text: [rect(0, 0, 300, 100), move(100, 200)],
                    table: [rect(0, 0, 200, 60), move(50, 60)],
                },
                // The box's shadow paints past it, down and to the right.
                ink: {
                    box: rect(-5, -5, 210, 120),
                    turned: rect(0, 0, 40, 20),
                    off: rect(0, 0, 10, 10),
                    corner: rect(0, 0, 100, 100),
                },
                texts: {
                    text: {
                        height: 40,
                        room: 100,
                        frame: move(5, 5),
                        rects: { 0: [rect(10, 10, 110, 30)], 16: [rect(10, 30, 60, 50)] },
                    },
                },
                cells: { "r1/c1": { height: 12, room: null, frame: move(4, 4), rects: { 0: [rect(2, 3, 20, 15)] } } },
                cellRects: { "r1/c1": rect(100, 30, 200, 60) },
            },
        ],
        { rendered },
    );
}

test("each shape is cropped to what it paints, with 12 points around it, as it stands on its slide", async () => {
    const rendered: Rendered[] = [];
    const answer = await callTool(slide(rendered), "render_shapes", {
        at: [{ slide: "s1" }],
        shapes: ["box", "turned", "hidden", "off", "corner"],
    });
    assert.deepEqual(answer, {
        shapes: [
            // Its shadow's ink, (95, 45) to (310, 170), and 12 points around: 239 points across.
            { id: "box", slide: 1, rect: { x: 83, y: 33, width: 239, height: 149 }, scale: 4.285, image: IMAGE },
            // Turned, it stands 20 across and 40 down; small, it zooms in no further than 8 pixels to a point.
            { id: "turned", slide: 1, rect: { x: 268, y: 88, width: 44, height: 64 }, scale: 8, image: IMAGE },
            // Hidden, it has no place; off the slide, nothing of it shows.
            { id: "hidden" },
            { id: "off" },
            // Past the slide's corner, cut to the slide.
            { id: "corner", slide: 1, rect: { x: 0, y: 0, width: 62, height: 62 }, scale: 8, image: IMAGE },
        ],
        version: VERSION,
    });
    assert.deepEqual(rendered, [
        [0, 1024 / 239, rect(83, 33, 322, 182)],
        [0, 8, rect(268, 88, 312, 152)],
        [0, 8, rect(0, 0, 62, 62)],
    ]);
});

test("more than 10 shapes are refused, and shapes in speaker notes aren't laid out", async () => {
    const ids = Array.from({ length: 11 }, (_, n) => `box${n}`);
    const many = slidesSession([{ id: "s1", shapes: ids.map((id) => shape(id, id)) }]);
    await assert.rejects(callTool(many, "render_shapes", { at: [{ slide: "s1" }], shapes: ids }), {
        code: "too_many",
        message: "It renders up to 10 shapes a call, not 11: give them in calls of 10.",
    });
    await assert.rejects(callTool(slide([]), "render_shapes", { at: [{ notes: "s1" }], shapes: ["notes"] }), {
        code: "not_laid_out",
    });
});

test("a text is cropped to the lines of the paragraphs its range runs through, as they stand on the slide", async () => {
    const rendered: Rendered[] = [];
    const session = slide(rendered);
    const at: [{ slide: string }, { shape: string }] = [{ slide: "s1" }, { shape: "text" }];
    // Both paragraphs' lines, (10, 10) to (110, 50) in the frame, which stands 5 points in from the shape's corner.
    assert.deepEqual(await callTool(session, "render_text", { at }), {
        slides: [{ n: 1, rect: { x: 103, y: 203, width: 124, height: 64 }, scale: 8, image: IMAGE }],
        version: VERSION,
    });
    // A range in the second paragraph: its lines alone.
    assert.deepEqual(await callTool(session, "render_text", { at, start: { offset: 17 }, end: { offset: 18 } }), {
        slides: [{ n: 1, rect: { x: 103, y: 223, width: 74, height: 44 }, scale: 8, image: IMAGE }],
        version: VERSION,
    });
    // A cell's lines, its frame 4 points in from the cell's corner, the cell at (100, 30) in the table.
    assert.deepEqual(
        await callTool(session, "render_text", { at: [{ slide: "s1" }, { table: "table", row: 2, column: 2 }] }),
        {
            slides: [{ n: 1, rect: { x: 144, y: 85, width: 42, height: 36 }, scale: 8, image: IMAGE }],
            version: VERSION,
        },
    );
    assert.deepEqual(
        rendered.map(([, , bbox]) => bbox),
        [rect(103, 203, 227, 267), rect(103, 223, 177, 267), rect(144, 85, 186, 121)],
    );
    await assert.rejects(callTool(session, "render_text", { at: [{ notes: "s1" }, { shape: "notes" }] }), {
        code: "not_laid_out",
        message: /isn't laid out: speaker notes aren't laid out on their slide, and read_slides gives their text\.$/u,
    });
});

test("live: a slide's shapes and its title, each cropped to it on the slide", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const { slides } = await callTool(session, "read_slides", { from: 2, to: 2 });
        const [read] = slides;
        const titled = read!.shapes.find((one) => one.text)!;
        const answer = await callTool(session, "render_shapes", {
            at: [{ slide: read!.id }],
            shapes: [titled.id, read!.shapes[0]!.id],
        });
        assert.ok("shapes" in answer);
        for (const one of answer.shapes) {
            assert.ok("slide" in one);
            assert.equal(one.slide, 2);
            assert.ok(one.image && one.rect && one.rect.width <= 960 && one.rect.height <= 540);
        }
        // The title's text sits within its shape's picture.
        const text = await callTool(session, "render_text", { at: titled.text!.at });
        assert.ok("slides" in text);
        const [shown] = text.slides;
        const [box] = answer.shapes;
        assert.ok(shown!.rect.x >= box!.rect!.x && shown!.rect.y >= box!.rect!.y);
        assert.ok(shown!.rect.x + shown!.rect.width <= box!.rect!.x + box!.rect!.width);
    });
});
