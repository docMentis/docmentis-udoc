/**
 * `render_slides`: the slides laid out and settled, then each rendered as a
 * PNG 1024 pixels on its long side, or 512 as a thumbnail; at most 10 a call,
 * saying where to go on; the fonts that stood in for others said; no picture
 * drawn in a stand-in for a font on its way. `render_rect` on a slide: a
 * slide there isn't refused. And, live, the demo's sample presentation's
 * slides, and a part of one, as pictures.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { FontStandIn, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/** The planes of a presentation's views, by what each shows. */
const PLANES = { slides: 0, notesPages: 1, slideMasters: 3 };

/**
 * A stand-in presentation of `count` slides, 960 by 540 points, which logs
 * what is done to it, `standIns` the fonts its layout set in others, and
 * `shown` what the view it's in shows.
 */
function presentationOf(
    count: number,
    standIns: FontStandIn[] = [],
    shown: keyof typeof PLANES = "slides",
): { session: WasmSession; log: unknown[] } {
    const log: unknown[] = [];
    const ids = Array.from({ length: count }, (_, index) => `slide${index + 1}`);
    const layout = {
        plane: (plane: number) => ({
            update: ({ pages }: { pages: { start: number; limit: number } }) =>
                log.push(["laid out", plane, pages.start, pages.limit]),
        }),
    };
    const session = {
        docType: () => "presentation",
        frontier: () => VERSION,
        currentPlane: () => PLANES[shown],
        planeKind: () => shown,
        presentation: { model: { root: { slideIds: () => ids } }, layout },
        pageDisplaySize: () => ({ width: 960, height: 540 }),
        fontStandIns: () => standIns,
        exportPageToBytes: (plane: number, page: number, format: { png: { scale: number } }) => {
            log.push(["rendered", plane, page, format.png.scale]);
            return new Uint8Array([page, 0xff]);
        },
    } as unknown as WasmSession;
    return { session, log };
}

test("a slide is its notes page in Notes Page view, and the slide itself in the others", async () => {
    for (const [shown, plane] of [
        ["notesPages", 1],
        ["slideMasters", 0],
    ] as const) {
        const { session, log } = presentationOf(3, [], shown);
        await callTool(session, "render_slides", { from: 2, to: 2 });
        assert.deepEqual(log, [
            ["laid out", plane, 1, 1],
            ["rendered", plane, 1, 1024 / 960],
        ]);
    }
});

test("the slides are laid out, then each rendered 1024 pixels across, as a PNG in base64", async () => {
    const { session, log } = presentationOf(3);
    const output = await callTool(session, "render_slides", { from: 2, to: 3 });
    assert.deepEqual(output, {
        slides: [
            { n: 2, id: "slide2", image: { type: "image", mimeType: "image/png", data: btoa("\x01\xff") } },
            { n: 3, id: "slide3", image: { type: "image", mimeType: "image/png", data: btoa("\x02\xff") } },
        ],
        version: VERSION,
    });
    const scale = 1024 / 960;
    assert.deepEqual(log, [
        ["laid out", 0, 1, 1],
        ["laid out", 0, 2, 2],
        ["rendered", 0, 1, scale],
        ["rendered", 0, 2, scale],
    ]);
});

test("they're drawn once what they ask for has arrived, laid out again against it", async () => {
    const { session, log } = presentationOf(1);
    // The fonts the first layout ordered arrive; the second orders none.
    const arrivals = [true, false];
    const settle = async () => {
        log.push("settled");
        return arrivals.shift()!;
    };
    await callTool(session, "render_slides", {}, { settle });
    assert.deepEqual(log, [
        ["laid out", 0, 0, 0],
        "settled",
        ["laid out", 0, 0, 0],
        "settled",
        ["rendered", 0, 0, 1024 / 960],
    ]);
});

test("the fonts the document names that aren't here are said, with what stood in for each", async () => {
    const { session } = presentationOf(1, [
        { family: "Brand Sans", with: "Liberation Sans", sameMetrics: false },
        { family: "Calibri", with: "Carlito", sameMetrics: true },
        { family: "Aptos", with: null, sameMetrics: false },
    ]);
    const { substitutions } = await callTool(session, "render_slides", {});
    assert.deepEqual(substitutions, [
        { font: "Brand Sans", with: "Liberation Sans", sameMetrics: false },
        { font: "Calibri", with: "Carlito", sameMetrics: true },
        { font: "Aptos" },
    ]);
});

test("fonts still on their way past the time limit fail the call, drawing nothing", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { session, log } = presentationOf(1);
    const settle = (signal: AbortSignal) =>
        new Promise<boolean>((resolve) => signal.addEventListener("abort", () => resolve(false)));
    const call = callTool(session, "render_slides", {}, { settle });
    await Promise.resolve();
    t.mock.timers.tick(30_000);
    await assert.rejects(call, { code: "layout_not_ready", message: /still waiting, after 30 seconds/ });
    assert.deepEqual(log, [["laid out", 0, 0, 0]]);
});

test("a call renders at most 10, saying where to go on", async () => {
    const { session } = presentationOf(12);
    const first = await callTool(session, "render_slides", {});
    assert.deepEqual(
        first.slides.map(({ n }) => n),
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    assert.equal(first.next, 11);
    const rest = await callTool(session, "render_slides", { from: first.next });
    assert.deepEqual(
        rest.slides.map(({ n }) => n),
        [11, 12],
    );
    assert.equal(rest.next, undefined);
});

test("a thumbnail is 512 pixels across", async () => {
    const { session, log } = presentationOf(1);
    await callTool(session, "render_slides", { size: "thumbnail" });
    assert.deepEqual(log, [
        ["laid out", 0, 0, 0],
        ["rendered", 0, 0, 512 / 960],
    ]);
});

test("a rect of a slide there isn't is refused, saying how many there are", async () => {
    const { session } = presentationOf(3);
    await assert.rejects(callTool(session, "render_rect", { slide: 4, rect: { x: 0, y: 0, width: 10, height: 10 } }), {
        code: "no_slide",
        message: "The document has 3 slides, not 4.",
    });
});

test("live: the sample presentation's slides, as PNGs 1024 pixels across", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const { slides, next, substitutions } = await callTool(session, "render_slides", { from: 1, to: 2 });
        assert.equal(next, undefined);
        // Calibri isn't here, but a font made to its measure is.
        assert.ok(
            substitutions?.some(
                ({ font, with: standIn, sameMetrics }) => font === "Calibri" && standIn === "Carlito" && sameMetrics,
            ),
            JSON.stringify(substitutions),
        );
        assert.deepEqual(
            slides.map(({ n }) => n),
            [1, 2],
        );
        for (const { image } of slides) {
            const bytes = Uint8Array.from(atob(image.data), (character) => character.charCodeAt(0));
            const view = new DataView(bytes.buffer);
            // The PNG signature, then its header's width and height.
            assert.deepEqual([...bytes.subarray(1, 4)], [0x50, 0x4e, 0x47]);
            assert.equal(view.getUint32(16), 1024);
            assert.equal(view.getUint32(20), 576);
        }
    });
});

test("live: a part of a slide, as a PNG 1024 pixels on its long side", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const output = await callTool(session, "render_rect", {
            slide: 2,
            rect: { x: 0, y: 0, width: 400, height: 120 },
        });
        assert.ok("slide" in output);
        assert.deepEqual(
            { slide: output.slide, rect: output.rect, scale: output.scale },
            { slide: 2, rect: { x: 0, y: 0, width: 400, height: 120 }, scale: 2.56 },
        );
        const view = new DataView(Uint8Array.from(atob(output.image.data), (c) => c.charCodeAt(0)).buffer);
        assert.deepEqual([view.getUint32(16), view.getUint32(20)], [1024, 307]);
    });
});
