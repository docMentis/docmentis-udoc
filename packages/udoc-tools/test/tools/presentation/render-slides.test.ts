/**
 * `render_slides`: each slide laid out, then rendered as a PNG 1024 pixels on
 * its long side; at most 10 a call, saying where to go on; and, live, the
 * demo's sample presentation's slides as pictures.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";

/** A stand-in presentation of `count` slides, 960 by 540 points, which logs what is done to it. */
function presentationOf(count: number): { session: WasmSession; log: unknown[] } {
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
        presentation: { model: { root: { slideIds: () => ids } }, layout },
        pageDisplaySize: () => ({ width: 960, height: 540 }),
        exportPageToBytes: (plane: number, page: number, format: { png: { scale: number } }) => {
            log.push(["rendered", plane, page, format.png.scale]);
            return new Uint8Array([page, 0xff]);
        },
    } as unknown as WasmSession;
    return { session, log };
}

test("each slide is laid out, then rendered 1024 pixels across, as a PNG in base64", async () => {
    const { session, log } = presentationOf(3);
    const output = await callTool(session, "render_slides", { from: 2, to: 3 });
    assert.deepEqual(output, {
        slides: [
            { n: 2, id: "slide2", image: { type: "image", mimeType: "image/png", data: btoa("\x01\xff") } },
            { n: 3, id: "slide3", image: { type: "image", mimeType: "image/png", data: btoa("\x02\xff") } },
        ],
    });
    const scale = 1024 / 960;
    assert.deepEqual(log, [
        ["laid out", 0, 1, 1],
        ["rendered", 0, 1, scale],
        ["laid out", 0, 2, 2],
        ["rendered", 0, 2, scale],
    ]);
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

test("live: the sample presentation's slides, as PNGs 1024 pixels across", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const { slides, next } = await callTool(session, "render_slides", { from: 1, to: 2 });
        assert.equal(next, undefined);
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
