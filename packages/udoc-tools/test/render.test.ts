/**
 * The render tools' pages and parts: a Word document's pages, counted only
 * once laid out to the last, laid out through the page after the last a call
 * renders to say whether there's more, at most 10 a call, 1024 or 512 pixels
 * on their long side; a PDF's, counted from the open, laid out no further than
 * those it renders; an image's never more pixels than it has. A rect of a page
 * cut to it and rendered 1024 pixels on its long side, up to 8 to a point, or
 * to an image's pixel, given back with its scale; one off the page, or on a
 * page there isn't, refused. And, live, the demo's Word document and image,
 * and a turned page of a PDF in the corpus, whole and in part.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Rect, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../src/call.ts";
import { live, withSample } from "./live.ts";
import { VERSION } from "./model.ts";

/** What a stand-in session's pages are asked: laid out, and rendered, whole or a part. */
type Logged = ["laid out", number, number] | ["rendered", number, number, Rect?];

/** The parts of a stand-in session every doc type has, its pages `width` by `height` points. */
function pagesOf(docType: string, width: number, height: number, log: Logged[]) {
    return {
        docType: () => docType,
        frontier: () => VERSION,
        currentPlane: () => 0,
        pageDisplaySize: () => ({ width, height }),
        fontStandIns: () => [],
        exportPageToBytes: (_plane: number, page: number, format: { png: { scale: number } }) => {
            log.push(["rendered", page, format.png.scale]);
            return new Uint8Array([page]);
        },
        exportPageRectToBytes: (_plane: number, page: number, format: { png: { scale: number } }, bbox: Rect) => {
            log.push(["rendered", page, format.png.scale, bbox]);
            return new Uint8Array([page]);
        },
    };
}

/**
 * A stand-in Word document of `count` Letter pages, which counts them only
 * once laid out to the last, as the engine does.
 */
function wordOf(count: number): { session: WasmSession; log: Logged[] } {
    const log: Logged[] = [];
    let limit = -1;
    const plane = {
        update: ({ pages }: { pages: { start: number; limit: number } }) => {
            log.push(["laid out", pages.start, pages.limit]);
            limit = pages.limit;
        },
        pageCount: () => (limit >= count - 1 ? count : null),
    };
    const session = {
        ...pagesOf("wordprocessing", 612, 792, log),
        wordprocessing: { layout: { plane: () => plane } },
    } as unknown as WasmSession;
    return { session, log };
}

/** A stand-in PDF of `count` Letter pages, all of them known from the open. */
function pdfOf(count: number): { session: WasmSession; log: Logged[] } {
    const log: Logged[] = [];
    const session = {
        ...pagesOf("portable", 612, 792, log),
        portable: { model: { root: { pageIds: () => Array.from({ length: count }, (_, index) => `p${index}`) } } },
        updateLayout: (_viewer: number, { pages }: { pages: { start: number; limit: number } }) =>
            log.push(["laid out", pages.start, pages.limit]),
    } as unknown as WasmSession;
    return { session, log };
}

/** A stand-in image, 200 by 100 pixels at 36 to the inch, so 400 by 200 points. */
function imageOf(): { session: WasmSession; log: Logged[] } {
    const log: Logged[] = [];
    const session = {
        ...pagesOf("image", 400, 200, log),
        image: {
            model: {
                root: { pageInfoByIndex: (index: number) => (index === 0 ? { width: 200, height: 100 } : undefined) },
            },
        },
        updateLayout: (_viewer: number, { pages }: { pages: { start: number; limit: number } }) =>
            log.push(["laid out", pages.start, pages.limit]),
    } as unknown as WasmSession;
    return { session, log };
}

const LETTER = 1024 / 792;

/** A PNG's width and height, from its header. */
function sizeOf({ data }: { data: string }): [number, number] {
    const view = new DataView(Uint8Array.from(atob(data), (character) => character.charCodeAt(0)).buffer);
    return [view.getUint32(16), view.getUint32(20)];
}

test("a Word document's pages are laid out from the first through the last, then rendered", async () => {
    const { session, log } = wordOf(3);
    const output = await callTool(session, "render_pages", {});
    assert.deepEqual(output, {
        pages: [0, 1, 2].map((page) => ({
            n: page + 1,
            image: { type: "image", mimeType: "image/png", data: btoa(String.fromCharCode(page)) },
        })),
        version: VERSION,
    });
    assert.deepEqual(log, [
        ["laid out", 0, 9],
        ["rendered", 0, LETTER],
        ["rendered", 1, LETTER],
        ["rendered", 2, LETTER],
    ]);
});

test("a call renders at most 10, laying out the page after to say there's more, where to go on", async () => {
    const { session, log } = wordOf(25);
    const first = await callTool(session, "render_pages", {});
    assert.deepEqual(
        first.pages.map(({ n }) => n),
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    assert.equal(first.next, 11);
    assert.deepEqual(log.slice(0, 2), [
        ["laid out", 0, 9],
        ["laid out", 0, 10],
    ]);
    const second = await callTool(session, "render_pages", { from: first.next });
    assert.equal(second.next, 21);
    const last = await callTool(session, "render_pages", { from: second.next });
    assert.deepEqual(
        last.pages.map(({ n }) => n),
        [21, 22, 23, 24, 25],
    );
    assert.equal(last.next, undefined);
});

test("ten pages that are all there are say there's no more", async () => {
    const { session, log } = wordOf(10);
    const { pages, next } = await callTool(session, "render_pages", {});
    assert.equal(pages.length, 10);
    assert.equal(next, undefined);
    assert.deepEqual(log[0], ["laid out", 0, 9]);
    assert.equal(log[1]![0], "rendered");
});

test("pages up to `to` lay out no further, nor say there's more", async () => {
    const { session, log } = wordOf(25);
    const { pages, next } = await callTool(session, "render_pages", { from: 2, to: 3 });
    assert.deepEqual(
        pages.map(({ n }) => n),
        [2, 3],
    );
    assert.equal(next, undefined);
    assert.deepEqual(log, [
        ["laid out", 1, 2],
        ["rendered", 1, LETTER],
        ["rendered", 2, LETTER],
    ]);
});

test("a thumbnail is 512 pixels on its long side", async () => {
    const { session, log } = wordOf(1);
    await callTool(session, "render_pages", { size: "thumbnail" });
    assert.deepEqual(log[1], ["rendered", 0, 512 / 792]);
});

test("a PDF's pages, counted from the open, are laid out no further than those rendered", async () => {
    const { session, log } = pdfOf(12);
    const { pages, next } = await callTool(session, "render_pages", { from: 3 });
    assert.equal(pages.length, 10);
    assert.equal(next, undefined);
    assert.deepEqual(log[0], ["laid out", 2, 11]);
    assert.equal(log.filter(([what]) => what === "laid out").length, 1);
});

test("an image renders with never more pixels than it has", async () => {
    const { session, log } = imageOf();
    const { pages } = await callTool(session, "render_image", {});
    assert.equal(pages.length, 1);
    assert.deepEqual(log, [
        ["laid out", 0, 0],
        ["rendered", 0, 200 / 400],
    ]);
});

test("a rect is cut to the page, rendered 1024 pixels on its long side, and given back with its scale", async () => {
    const { session, log } = pdfOf(2);
    const output = await callTool(session, "render_rect", {
        page: 2,
        rect: { x: 400, y: -100, width: 300, height: 400 },
    });
    assert.deepEqual(output, {
        page: 2,
        rect: { x: 400, y: 0, width: 212, height: 300 },
        scale: 3.413,
        image: { type: "image", mimeType: "image/png", data: btoa("\x01") },
        version: VERSION,
    });
    assert.deepEqual(log, [
        ["laid out", 1, 1],
        ["rendered", 1, 1024 / 300, { x0: 400, y0: 0, x1: 612, y1: 300 }],
    ]);
});

test("a small rect zooms in no further than 8 pixels to a point", async () => {
    const { session, log } = pdfOf(1);
    const { scale } = await callTool(session, "render_rect", {
        page: 1,
        rect: { x: 10, y: 10, width: 40, height: 20 },
    });
    assert.equal(scale, 8);
    assert.deepEqual(log[1], ["rendered", 0, 8, { x0: 10, y0: 10, x1: 50, y1: 30 }]);
});

test("an image's rect is in its pixels, zooming in up to 8 to one of them", async () => {
    const { session, log } = imageOf();
    const output = await callTool(session, "render_rect", { rect: { x: 50, y: 25, width: 100, height: 50 } });
    assert.ok("page" in output);
    assert.deepEqual(
        { page: output.page, rect: output.rect, scale: output.scale },
        { page: 1, rect: { x: 50, y: 25, width: 100, height: 50 }, scale: 8 },
    );
    // Two points to the image's pixel: 4 pixels to a point is 8 to the image's.
    assert.deepEqual(log[1], ["rendered", 0, 4, { x0: 100, y0: 50, x1: 300, y1: 150 }]);
});

test("a rect off the page is refused, saying how large the page is", async () => {
    const { session, log } = pdfOf(1);
    await assert.rejects(callTool(session, "render_rect", { page: 1, rect: { x: 700, y: 0, width: 10, height: 10 } }), {
        code: "bad_rect",
        message: /isn't on the page, which is 612 by 792/,
    });
    assert.equal(log.filter(([what]) => what === "rendered").length, 0);
    const image = imageOf();
    await assert.rejects(callTool(image.session, "render_rect", { rect: { x: 0, y: 100, width: 10, height: 10 } }), {
        code: "bad_rect",
        message: /isn't on the image, which is 200 by 100/,
    });
});

test("a rect on a page there isn't is refused, saying how many there are", async () => {
    await assert.rejects(
        callTool(wordOf(11).session, "render_rect", { page: 40, rect: { x: 0, y: 0, width: 10, height: 10 } }),
        { code: "no_page", message: "The document has 11 pages, not 40." },
    );
    await assert.rejects(
        callTool(pdfOf(3).session, "render_rect", { page: 4, rect: { x: 0, y: 0, width: 10, height: 10 } }),
        { code: "no_page", message: "The document has 3 pages, not 4." },
    );
    await assert.rejects(
        callTool(pdfOf(1).session, "render_rect", { page: 2, rect: { x: 0, y: 0, width: 10, height: 10 } }),
        { code: "no_page", message: "The document has 1 page, not 2." },
    );
    await assert.rejects(
        callTool(imageOf().session, "render_rect", { page: 2, rect: { x: 0, y: 0, width: 10, height: 10 } }),
        { code: "no_page", message: "The image has 1 page, not 2." },
    );
});

test("live: a Word document's pages, ten a call, and a part of one", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const first = await callTool(session, "render_pages", {});
        assert.equal(first.pages.length, 10);
        assert.equal(first.next, 11);
        for (const { image } of first.pages) assert.deepEqual(sizeOf(image), [791, 1024]);
        const rest = await callTool(session, "render_pages", { from: first.next, size: "thumbnail" });
        assert.deepEqual(
            rest.pages.map(({ n }) => n),
            [11],
        );
        assert.equal(rest.next, undefined);
        assert.deepEqual(sizeOf(rest.pages[0]!.image), [396, 512]);
        const part = await callTool(session, "render_rect", {
            page: 1,
            rect: { x: 0, y: 300, width: 612, height: 300 },
        });
        assert.deepEqual(part.rect, { x: 0, y: 300, width: 612, height: 300 });
        assert.equal(part.scale, 1.673);
        assert.deepEqual(sizeOf(part.image), [1024, 502]);
    });
});

test("live: a PDF's page turned a quarter, as it shows, and a part of it as it shows", live, async () => {
    // Page 173 is 370.56 by 540 points, turned to show 540 across.
    const file = "../../../../docmentis-udoc-test-cases/cases/pdf/fire_protection_code_gb50016/document.pdf";
    await withSample(file, async (session) => {
        const { pages } = await callTool(session, "render_pages", { from: 173, to: 173 });
        assert.deepEqual(sizeOf(pages[0]!.image), [1024, 703]);
        const part = await callTool(session, "render_rect", {
            page: 173,
            rect: { x: 380, y: 0, width: 160, height: 200 },
        });
        assert.deepEqual(part.rect, { x: 380, y: 0, width: 160, height: 200 });
        assert.equal(part.scale, 5.12);
        assert.deepEqual(sizeOf(part.image), [819, 1024]);
    });
});

test("live: an image whole, and a part of it in its own pixels, zoomed in up to 8 to one", live, async () => {
    // 1155 by 2000 pixels.
    await withSample("image/pillars-of-creation.png", async (session) => {
        const { pages, next } = await callTool(session, "render_image", {});
        assert.equal(next, undefined);
        assert.deepEqual(sizeOf(pages[0]!.image), [591, 1024]);
        const part = await callTool(session, "render_rect", { rect: { x: 400, y: 300, width: 300, height: 200 } });
        assert.deepEqual(part.rect, { x: 400, y: 300, width: 300, height: 200 });
        assert.equal(part.scale, 3.413);
        assert.deepEqual(sizeOf(part.image), [1024, 683]);
        const small = await callTool(session, "render_rect", { rect: { x: 400, y: 300, width: 30, height: 20 } });
        assert.equal(small.scale, 8);
        assert.deepEqual(sizeOf(small.image), [240, 160]);
    });
});
