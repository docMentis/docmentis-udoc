/**
 * `render_range` in a workbook: a range of a sheet's cells, its used range by
 * default, measured on its sheet whichever one is shown, and rendered as one
 * picture in Normal view, 1024 or 512 pixels on its long side and up to 8 to a
 * point; in Page Layout view a picture for each printed page it reaches, at
 * one scale, at most 10; whole columns or rows as far as the used range
 * reaches; a chartsheet whole. A range that isn't one, a sheet there isn't and
 * a chartsheet's range are refused. And, live, the demo's sample workbook,
 * a sheet that isn't shown and chartsheets in the corpus.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Rect, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/** What a stand-in workbook is asked: a range measured, and a page rendered, whole or a part. */
type Logged = ["measured", string] | ["rendered", number, number, number, Rect?];

/** Where a stand-in workbook's range stands: the range grown over merges, and its rects. */
type Measure = (range: string) => { range: string; rects: { page: number; rect: Rect }[] };

/**
 * A stand-in workbook of a worksheet, `Sales`, used from A1 to `used`, and a
 * chartsheet, `Chart`, a page 720 by 540 points. `measure` says where a range
 * of `Sales` stands, on its grid or, `paged`, on its paper, plane 2.
 */
function workbook(
    measure: Measure,
    { used = "A1:D5", paged = false }: { used?: string | null; paged?: boolean } = {},
): { session: WasmSession; log: Logged[] } {
    const log: Logged[] = [];
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        fontStandIns: () => [],
        pageDisplaySize: (plane: number) => {
            assert.equal(plane, 1, "only the chartsheet renders whole");
            return { width: 720, height: 540 };
        },
        exportPageToBytes: (plane: number, page: number, format: { png: { scale: number } }) => {
            log.push(["rendered", plane, page, format.png.scale]);
            return new Uint8Array([page]);
        },
        exportPageRectToBytes: (plane: number, page: number, format: { png: { scale: number } }, bbox: Rect) => {
            log.push(["rendered", plane, page, format.png.scale, bbox]);
            return new Uint8Array([page]);
        },
        spreadsheet: {
            model: {
                root: {
                    sheetList: () => ({
                        sheets: [
                            { id: "s1", name: "Sales" },
                            { id: "c1", name: "Chart" },
                        ],
                    }),
                },
                sheet: (id: string) => ({
                    cellRef: () => (id === "s1" ? { row: "1", column: "A" } : undefined),
                    usedRange: () => used ?? undefined,
                }),
            },
            sheetPlane: (_viewer: number, sheet: number) => (paged ? 2 + sheet : sheet),
            cellRects: (_viewer: number, range: string) => {
                log.push(["measured", range]);
                return measure(range);
            },
        },
    } as unknown as WasmSession;
    return { session, log };
}

/** A range measured as it was asked, standing in `rect` on the grid's page. */
const at =
    (rect: Rect): Measure =>
    (range) => ({ range, rects: [{ page: 0, rect }] });

/** A picture of page `page`, as the stand-in renders it. */
const picture = (page: number) => ({ type: "image", mimeType: "image/png", data: btoa(String.fromCharCode(page)) });

test("the used range renders as one picture, 1024 pixels on its long side, or a thumbnail's 512", async () => {
    const rect = { x0: 0, y0: 0, x1: 256, y1: 100 };
    const { session, log } = workbook(() => ({ range: "Sales!A1:E5", rects: [{ page: 0, rect }] }));
    assert.deepEqual(await callTool(session, "render_range", { sheet: "Sales" }), {
        sheet: "Sales",
        range: "A1:E5",
        pictures: [{ image: picture(0) }],
        version: VERSION,
    });
    await callTool(session, "render_range", { sheet: "Sales", size: "thumbnail" });
    assert.deepEqual(log, [
        ["measured", "'Sales'!A1:D5"],
        ["rendered", 0, 0, 4, rect],
        ["measured", "'Sales'!A1:D5"],
        ["rendered", 0, 0, 2, rect],
    ]);
});

test("a small range renders at most 8 pixels to a point", async () => {
    const { session, log } = workbook(at({ x0: 64, y0: 20, x1: 128, y1: 40 }));
    await callTool(session, "render_range", { sheet: "Sales", range: "B2" });
    assert.deepEqual(log.at(-1), ["rendered", 0, 0, 8, { x0: 64, y0: 20, x1: 128, y1: 40 }]);
});

test("whole columns or rows render as far as the used range reaches, a block as it is", async () => {
    const { session, log } = workbook(at({ x0: 0, y0: 0, x1: 100, y1: 100 }), { used: "B2:D5" });
    for (const range of ["A:C", "3:4", "F1:G9", "$b$3"]) {
        await callTool(session, "render_range", { sheet: "Sales", range });
    }
    assert.deepEqual(
        log.filter(([what]) => what === "measured").map(([, range]) => range),
        ["'Sales'!A2:C5", "'Sales'!B3:D4", "'Sales'!F1:G9", "'Sales'!B3"],
    );
    const { session: empty, log: none } = workbook(at({ x0: 0, y0: 0, x1: 256, y1: 100 }), { used: null });
    assert.deepEqual(await callTool(empty, "render_range", { sheet: "Sales", range: "A:C" }), {
        sheet: "Sales",
        pictures: [],
        version: VERSION,
    });
    await callTool(empty, "render_range", { sheet: "Sales", range: "B2:C3" });
    assert.deepEqual(none, [
        ["measured", "'Sales'!B2:C3"],
        ["rendered", 0, 0, 4, { x0: 0, y0: 0, x1: 256, y1: 100 }],
    ]);
});

test("in Page Layout view, a picture for each printed page the range reaches, at one scale, at most 10", async () => {
    // A rect on each of 12 pages, the first the largest; one of hidden rows alone draws nothing.
    const rects = Array.from({ length: 12 }, (_, page) => ({
        page,
        rect: { x0: 50, y0: 50, x1: page === 0 ? 562 : 300, y1: 400 },
    }));
    rects.splice(1, 0, { page: 1, rect: { x0: 50, y0: 50, x1: 300, y1: 50 } });
    const { session, log } = workbook((range) => ({ range, rects }), { paged: true });
    const output = await callTool(session, "render_range", { sheet: "Sales", range: "A1:Z500" });
    assert.deepEqual(output, {
        sheet: "Sales",
        range: "A1:Z500",
        pictures: Array.from({ length: 10 }, (_, page) => ({ page: page + 1, image: picture(page) })),
        more: 2,
        version: VERSION,
    });
    assert.deepEqual(
        log.filter(([what]) => what === "rendered").map(([, plane, page, scale]) => [plane, page, scale]),
        Array.from({ length: 10 }, (_, page) => [2, page, 2]),
    );
});

test("a chartsheet renders whole, and a range of one is refused", async () => {
    const { session, log } = workbook(at({ x0: 0, y0: 0, x1: 100, y1: 100 }));
    assert.deepEqual(await callTool(session, "render_range", { sheet: "Chart", size: "thumbnail" }), {
        sheet: "Chart",
        pictures: [{ image: picture(0) }],
        version: VERSION,
    });
    assert.deepEqual(log, [["rendered", 1, 0, 512 / 720]]);
    await assert.rejects(callTool(session, "render_range", { sheet: "Chart", range: "A1" }), {
        code: "no_cells",
        message: /`Chart` is a chartsheet.*Render it without a range/u,
    });
});

test("a range that isn't one and a sheet there isn't are refused", async () => {
    const { session, log } = workbook(at({ x0: 0, y0: 0, x1: 100, y1: 100 }));
    for (const range of ["B3:", "Sales!A1", "A0", "XFE1"]) {
        await assert.rejects(
            callTool(session, "render_range", { sheet: "Sales", range }),
            { code: "bad_range" },
            range,
        );
    }
    await assert.rejects(callTool(session, "render_range", { sheet: "Nope" }), {
        code: "no_sheet",
        message: "The workbook has no sheet named `Nope`: get_structure names them.",
    });
    assert.deepEqual(log, []);
});

/** A PNG's width and height, from its header. */
function sizeOf({ data }: { data: string }): [number, number] {
    const view = new DataView(Uint8Array.from(atob(data), (character) => character.charCodeAt(0)).buffer);
    return [view.getUint32(16), view.getUint32(20)];
}

/** A workbook in the sibling corpus, as `withSample` opens it. */
const corpus = (name: string) => `../../../../docmentis-udoc-test-cases/cases/xlsx/${name}/document.xlsx`;

test("live: the sample workbook's used range, a part grown over its merges, and a thumbnail", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const sheet = "6-Month Schedule";
        const used = await callTool(session, "render_range", { sheet });
        assert.equal(used.pictures.length, 1);
        assert.equal(Math.max(...sizeOf(used.pictures[0]!.image)), 1024);
        const part = await callTool(session, "render_range", { sheet, range: "A1:F12" });
        assert.equal(part.range, "A1:Z12", "the title's merge reaches Z");
        const [width, height] = sizeOf(part.pictures[0]!.image);
        assert.ok(width === 1024 && height < width / 2, `${width} by ${height}`);
        const thumbnail = await callTool(session, "render_range", { sheet, size: "thumbnail" });
        assert.equal(Math.max(...sizeOf(thumbnail.pictures[0]!.image)), 512);
    });
});

test("live: a sheet that isn't shown renders, in Normal and in Page Layout view, the view kept", live, async () => {
    await withSample(corpus("border_corners"), async (session) => {
        const normal = await callTool(session, "render_range", { sheet: "dashes" });
        assert.equal(normal.range, "B2:T20");
        assert.equal(normal.pictures.length, 1);
        assert.equal(normal.pictures[0]!.page, undefined);
        // Its paper, then the first sheet again.
        session.goToPlane(0, session.printPlane(3));
        session.goToPlane(0, 0);
        const paged = await callTool(session, "render_range", { sheet: "dashes" });
        assert.deepEqual(
            paged.pictures.map(({ page }) => page),
            [1, 2],
        );
        const [first, second] = paged.pictures.map(({ image }) => sizeOf(image));
        assert.ok(first![0] === 1024 && second![0] < 1024 && first![1] === second![1], `${first} and ${second}`);
        assert.equal(session.currentPlane(0), 0, "the first sheet is still shown");
    });
});

test("live: chartsheets render whole, as they're turned, and the worksheet beside them", live, async () => {
    await withSample(corpus("chartsheet"), async (session) => {
        const [wide, tall] = await Promise.all(
            ["Landscape", "Portrait"].map(async (sheet) => {
                const { pictures, range } = await callTool(session, "render_range", { sheet });
                assert.equal(range, undefined);
                return sizeOf(pictures[0]!.image);
            }),
        );
        assert.ok(wide![0] === 1024 && wide![1] < 1024, `landscape ${wide}`);
        assert.ok(tall![1] === 1024 && tall![0] < 1024, `portrait ${tall}`);
        const data = await callTool(session, "render_range", { sheet: "Data" });
        assert.equal(data.range, "A1:D6");
        await assert.rejects(callTool(session, "render_range", { sheet: "Landscape", range: "A1" }), {
            code: "no_cells",
        });
    });
});
