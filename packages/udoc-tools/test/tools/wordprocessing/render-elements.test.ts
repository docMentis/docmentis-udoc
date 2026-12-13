/**
 * `render_text` and `render_shapes` in a Word document: the body's
 * paragraphs a page at a time, each cropped to their lines as they stand on
 * the page, 10 pages a call, saying where to go on. A drawing cropped to what
 * it paints where it stands on its page; one the layout places nowhere without
 * a picture, and its text, not laid out, refused. And, live, the demo's
 * sample document's heading, table, cell and pictures.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Affine, Rect, TextBlock, TextSpan } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import type { SectionTextPath } from "../../../src/tools/wordprocessing/address.ts";
import { live, withSample } from "../../live.ts";
import { type Rendered, VERSION, documentSession, firstSection, paragraph, shape } from "../../model.ts";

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

/** The stand-in's picture of page `n`. */
const image = (n: number) =>
    ({ type: "image", mimeType: "image/png", data: btoa(String.fromCharCode(n - 1)) }) as const;

const at = [{ section: "section0" }] as SectionTextPath;

test("the body renders a page at a time, cropped to its paragraphs' lines, 10 pages a call, then where to go on", async () => {
    const rendered: Rendered[] = [];
    // Twelve pages of a paragraph each, `ab` and its end: page k holds offsets 3k to 3k + 3, at the margin's corner.
    const session = documentSession([Array.from({ length: 12 }, () => paragraph("ab"))], [], [], {
        pages: Array.from({ length: 12 }, (_, k) => [
            { section: "section0", start: 3 * k, end: 3 * k + 3, transform: move(72, 72) },
        ]),
        rendered,
    });
    // Each page's one line, a point square at (72, 72), and 12 points around it.
    const page = (n: number) => ({ n, rect: { x: 60, y: 60, width: 25, height: 25 }, scale: 8, image: image(n) });
    const first = await callTool(session, "render_text", { at });
    assert.deepEqual(first, {
        pages: Array.from({ length: 10 }, (_, k) => page(k + 1)),
        next: { offset: 30 },
        version: VERSION,
    });
    assert.deepEqual(rendered[0], [0, 8, rect(60, 60, 85, 85)]);
    assert.deepEqual(await callTool(session, "render_text", { at, start: { offset: 30 } }), {
        pages: [page(11), page(12)],
        version: VERSION,
    });
});

/** A drawing `id` in the text, its tree's root `node`. */
function drawing(id: string, node: unknown): TextSpan {
    return { drawing: { id, extents: { width: 1, height: 1 }, tree: { root: node } } } as unknown as TextSpan;
}

test("a drawing is cropped to what it paints where it stands on its page; one placed nowhere has no picture", async () => {
    const rendered: Rendered[] = [];
    const picture = { picture: { id: "p", nonVisual: { name: "Picture 2" }, properties: { line: null } } };
    const drawn = {
        paragraph: {
            properties: { props: [] },
            spans: [drawing("box", shape("t", "Text Box 1", { text: ["Box text"] })), drawing("pic", picture)],
        },
    } as unknown as TextBlock;
    const session = documentSession([[drawn]], [], [], {
        pages: [
            [
                {
                    section: "section0",
                    start: 0,
                    end: 10,
                    transform: move(72, 72),
                    // The text box at slot 0, 100 points across and down the frame; its line paints past its box.
                    drawings: {
                        0: {
                            transform: move(100, 100),
                            placements: { t: [rect(0, 0, 50, 20), move(0, 0)] },
                            ink: { t: rect(-2, -2, 52, 22) },
                        },
                    },
                },
            ],
        ],
        rendered,
    });
    assert.deepEqual(await callTool(session, "render_shapes", { at, shapes: ["box", "pic"] }), {
        shapes: [
            // Its ink at (170, 170) on the page, and 12 points around it.
            { id: "box", page: 1, rect: { x: 158, y: 158, width: 78, height: 48 }, scale: 8, image: image(1) },
            { id: "pic" },
        ],
        version: VERSION,
    });
    assert.deepEqual(rendered, [[0, 8, rect(158, 158, 236, 206)]]);
    // The picture holds no text; the text box's text, in a drawing the layout places nowhere, has no lines to show.
    const unplaced = documentSession([[drawn]], [], [], { pages: [[{ section: "section0", start: 0, end: 10 }]] });
    await assert.rejects(callTool(unplaced, "render_text", { at: [...at, { drawing: "box", shape: "t" }] }), {
        code: "not_laid_out",
        message: /^Shape t's text isn't laid out: the tools find the body's text laid out/u,
    });
});

test("live: a heading, a table, a cell and the pictures, each as it shows on its page", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { section, blocks } = await firstSection(session);
        const sectionAt = [{ section }] as SectionTextPath;
        const table = blocks.find((block) => block.kind === "table")!;
        const heading = blocks.find((block) => block.kind === "paragraph" && block.text)!;
        for (const block of [heading, table]) {
            const answer = await callTool(session, "render_text", {
                at: sectionAt,
                start: block.start,
                end: block.end,
            });
            assert.ok("pages" in answer);
            assert.deepEqual(
                answer.pages.map(({ n }) => n),
                [block.page],
            );
            const [shown] = answer.pages;
            assert.ok(shown!.rect.width <= 612 && shown!.rect.height <= 792 && shown!.image.data.length > 0);
        }
        // A cell's text stands within its table's picture.
        const tableShown = await callTool(session, "render_text", {
            at: sectionAt,
            start: table.start,
            end: table.end,
        });
        const cell = await callTool(session, "render_text", { at: table.cells![2]![2]!.at as SectionTextPath });
        assert.ok("pages" in tableShown && "pages" in cell);
        const [whole, part] = [tableShown.pages[0]!.rect, cell.pages[0]!.rect];
        assert.ok(part.x >= whole.x && part.y >= whole.y && part.x + part.width <= whole.x + whole.width);
        // The whole body, ten pages a call, then where to go on.
        const all = await callTool(session, "render_text", { at: sectionAt });
        assert.ok("pages" in all);
        assert.deepEqual(
            all.pages.map(({ n }) => n),
            [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        );
        assert.ok(all.next);
        const drawings = blocks.flatMap((block) => block.drawings ?? []);
        const answer = await callTool(session, "render_shapes", {
            at: sectionAt,
            shapes: drawings.map(({ id }) => id),
        });
        assert.ok("shapes" in answer);
        assert.deepEqual(
            answer.shapes.map((one) => ({ id: one.id, page: "page" in one ? one.page : undefined })),
            drawings.map(({ id, page }) => ({ id, page })),
        );
    });
});
