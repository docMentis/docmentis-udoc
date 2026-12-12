/**
 * A PDF's annotations, live on the demo's sample PDF: a highlight over text
 * find_text found, a note with a reply, a text box, an arrow and a rectangle
 * inserted, read back as read_pages reads them; the rectangle moved, resized,
 * restyled, locked against a move, sent to the back; the note's text set and
 * the note deleted with its reply; a standard font added once; and every edit
 * undone. On a page turned a quarter, a box inserted reads back where it was put.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";

/** Whether `a` and `b` are within a point of each other. */
function near(a: number, b: number): boolean {
    return Math.abs(a - b) <= 1;
}

test(
    "live: a PDF's annotations inserted, moved, resized, restyled, reordered, retexted and deleted, then undone",
    live,
    async () => {
        await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (session) => {
            const read = async () => {
                const { pages } = await callTool(session, "read_pages", { from: 1, to: 1 });
                return pages[0]!.annotations ?? [];
            };
            const was = await read();
            const { matches } = await callTool(session, "find_text", { query: "Mission Operations" });
            const [match] = matches;
            assert.ok(match && "boxes" in match && match.page === 1 && match.boxes.length > 0);

            const inserted = await callTool(session, "insert_annotations", {
                page: 1,
                annotations: [
                    { kind: "highlight", boxes: match.boxes, text: "The title." },
                    { kind: "note", at: { x: 500, y: 100 }, text: "Check this." },
                    { kind: "textBox", box: { x: 300, y: 300, width: 200, height: 40 }, text: "Typed here." },
                    { kind: "arrow", from: { x: 100, y: 500 }, to: { x: 200, y: 450 } },
                    { kind: "rectangle", box: { x: 50, y: 600, width: 100, height: 50 }, fill: "#00FF00" },
                ],
            });
            assert.equal(inserted.ids.length, 5);
            const [highlight, note, textBox, arrow, rectangle] = inserted.ids;
            const byId = (id: string) => inserted.annotations.find((one) => one.id === id)!;
            assert.equal(byId(highlight!).kind, "highlight");
            assert.equal(byId(highlight!).color, "#FFFF00");
            assert.equal(byId(highlight!).text, "The title.");
            const [line] = match.boxes;
            // Its box takes in the text's, and its rounded ends past it.
            const marked = byId(highlight!).box;
            assert.ok(marked.x <= line!.x && marked.y <= line!.y && marked.x + marked.width >= line!.x + line!.width);
            assert.equal(byId(note!).text, "Check this.");
            assert.equal(byId(textBox!).kind, "freeText");
            assert.equal(byId(textBox!).text, "Typed here.");
            assert.equal(byId(arrow!).kind, "line");
            assert.equal(byId(rectangle!).kind, "square");
            assert.equal(byId(rectangle!).fill, "#00FF00");
            assert.deepEqual(byId(rectangle!).box, { x: 50, y: 600, width: 100, height: 50 });

            const replied = await callTool(session, "insert_annotations", {
                page: 1,
                annotations: [{ kind: "reply", to: note!, text: "Checked." }],
            });
            assert.deepEqual(
                replied.annotations.find(({ id }) => id === note)?.replies?.map(({ text }) => text),
                ["Checked."],
            );

            const moved = await callTool(session, "translate_annotations", {
                page: 1,
                annotations: [rectangle!],
                dx: 10,
                dy: 20,
            });
            assert.deepEqual(moved.annotations.find(({ id }) => id === rectangle)!.box, {
                x: 60,
                y: 620,
                width: 100,
                height: 50,
            });

            const resized = await callTool(session, "resize_annotations", {
                page: 1,
                annotations: [rectangle!],
                sx: 2,
                sy: 1,
            });
            const wider = resized.annotations.find(({ id }) => id === rectangle)!.box;
            assert.ok(near(wider.x, 60) && near(wider.width, 200) && near(wider.height, 50), JSON.stringify(wider));

            const restyled = await callTool(session, "update_annotations", {
                page: 1,
                annotations: [{ id: rectangle!, color: "#0000FF", fill: null, lineWidth: 4, locked: true }],
            });
            const blue = restyled.annotations.find(({ id }) => id === rectangle)!;
            assert.equal(blue.color, "#0000FF");
            assert.equal(blue.fill, undefined);
            assert.equal(blue.lineWidth, 4);
            assert.equal(blue.locked, true);
            await assert.rejects(
                callTool(session, "translate_annotations", { page: 1, annotations: [rectangle!], dx: 1, dy: 1 }),
                (error: unknown) => error instanceof ToolError && error.code === "locked",
            );
            await assert.rejects(
                callTool(session, "update_annotations", { page: 1, annotations: [{ id: note!, fill: "#000000" }] }),
                (error: unknown) => error instanceof ToolError && error.code === "not_styled",
            );

            const back = await callTool(session, "reorder_annotations", {
                page: 1,
                annotations: [rectangle!],
                order: "back",
            });
            assert.equal(back.annotations[0]?.id, rectangle);

            const retexted = await callTool(session, "set_annotation_rich_contents", {
                page: 1,
                annotation: note!,
                text: "Checked twice.",
            });
            assert.equal(retexted.annotations.find(({ id }) => id === note)?.text, "Checked twice.");

            const deleted = await callTool(session, "delete_annotations", { page: 1, annotations: [note!] });
            assert.equal(
                deleted.annotations.find(({ id }) => id === note),
                undefined,
            );
            assert.equal(
                deleted.annotations.some(({ replies }) => replies?.some(({ text }) => text === "Checked.")),
                false,
            );
            await assert.rejects(
                callTool(session, "delete_annotations", { page: 1, annotations: [note!] }),
                (error: unknown) => error instanceof ToolError && error.code === "no_annotation",
            );

            const font = await callTool(session, "insert_standard_font", { font: "courier" });
            assert.equal(font.added, true);
            const again = await callTool(session, "insert_standard_font", { font: "courier" });
            assert.deepEqual([again.id, again.added], [font.id, false]);

            // Every edit undone: the two inserts, five edits, the delete and the font.
            for (let i = 0; i < 9; i++) await callTool(session, "undo", {});
            assert.deepEqual(await read(), was);
        });
    },
);

test("live: on a page turned a quarter, an annotation's box reads back where it was put", live, async () => {
    await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (session) => {
        await callTool(session, "rotate_pages", { pages: [1] });
        const box = { x: 100, y: 50, width: 120, height: 30 };
        const { ids, annotations } = await callTool(session, "insert_annotations", {
            page: 1,
            annotations: [{ kind: "rectangle", box }],
        });
        assert.deepEqual(annotations.find(({ id }) => id === ids[0])?.box, box);
        const moved = await callTool(session, "translate_annotations", {
            page: 1,
            annotations: ids,
            dx: 10,
            dy: 5,
        });
        assert.deepEqual(moved.annotations.find(({ id }) => id === ids[0])?.box, { ...box, x: 110, y: 55 });
        const resized = await callTool(session, "resize_annotations", {
            page: 1,
            annotations: ids,
            sx: 2,
            sy: 1,
            anchor: { x: 1, y: 1 },
        });
        const after = resized.annotations.find(({ id }) => id === ids[0])!.box;
        assert.ok(
            near(after.x, -10) && near(after.y, 55) && near(after.width, 240) && near(after.height, 30),
            JSON.stringify(after),
        );
    });
});
