/**
 * A PDF's objects and text, live on the demo's sample PDF: its objects listed
 * with their text; shapes and a text box inserted, moved, turned, resized,
 * flipped, aligned, spaced, reordered, grouped and taken apart, restyled and
 * deleted; a title retyped, a paragraph split, a text box rewrapped and moved;
 * pictures inserted, on a page turned too, and no SVG; what isn't there
 * refused; and every edit undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { objectsOf } from "../../../src/tools/portable/objects.ts";
import { live, withSample } from "../../live.ts";
import { READING } from "../../pictures.ts";

/** Whether `a` and `b` are within a point of each other. */
function near(a: number, b: number): boolean {
    return Math.abs(a - b) <= 1;
}

/** Whether calling `promise` is refused with `code`. */
async function refused(promise: Promise<unknown>, code: string): Promise<void> {
    await assert.rejects(promise, (error: unknown) => error instanceof ToolError && error.code === code);
}

test("live: a PDF's objects listed, inserted, arranged, restyled and deleted, then undone", live, async () => {
    await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (session) => {
        const was = await callTool(session, "list_objects", { page: 1 });
        assert.equal(was.more, false);
        const line = was.objects.find(({ text }) => text === "NASA’s Goddard Space Flight Center");
        assert.equal(line?.kind, "text");
        assert.ok(line.box && near(line.box.x, 36.8) && near(line.box.y, 120));

        const inserted = await callTool(session, "insert_objects", {
            page: 1,
            objects: [
                { kind: "rectangle", box: { x: 400, y: 700, width: 100, height: 50 } },
                { kind: "ellipse", box: { x: 100, y: 700, width: 40, height: 40 }, fill: "#FF0000" },
                { kind: "arrow", from: { x: 50, y: 760 }, to: { x: 200, y: 740 } },
                { kind: "textBox", box: { x: 250, y: 700, width: 140, height: 40 }, text: "Hello from the agent." },
            ],
        });
        const [rectangle, ellipse, arrow, textBox] = inserted.objects;
        assert.deepEqual(rectangle?.box, { x: 400, y: 700, width: 100, height: 50 });
        assert.equal(rectangle.kind, "path");
        assert.equal(arrow?.kind, "path");
        assert.equal(textBox?.kind, "text");
        assert.equal(textBox.text, "Hello from the agent.");
        assert.ok(textBox.box && near(textBox.box.x, 250) && textBox.box.width <= 140);
        const ids = [rectangle.id, ellipse!.id];

        const moved = await callTool(session, "translate_objects", {
            page: 1,
            objects: [rectangle.id],
            dx: 10,
            dy: -20,
        });
        assert.deepEqual(moved.objects[0]?.box, { x: 410, y: 680, width: 100, height: 50 });
        const turned = await callTool(session, "rotate_objects", { page: 1, objects: [rectangle.id], angle: 90 });
        assert.deepEqual(turned.objects[0]?.box, { x: 435, y: 655, width: 50, height: 100 });
        const scaled = await callTool(session, "scale_objects", {
            page: 1,
            objects: [ellipse!.id],
            sx: 2,
            sy: 1,
            anchor: { x: 0.5, y: 0.5 },
        });
        assert.deepEqual(scaled.objects[0]?.box, { x: 80, y: 700, width: 80, height: 40 });
        // Flipped across the page's middle: x goes to 612 - x.
        const flipped = await callTool(session, "transform_objects", {
            page: 1,
            objects: [ellipse!.id],
            matrix: { a: -1, b: 0, c: 0, d: 1, e: 612, f: 0 },
        });
        assert.deepEqual(flipped.objects[0]?.box, { x: 452, y: 700, width: 80, height: 40 });
        const aligned = await callTool(session, "align_objects", { page: 1, objects: ids, edge: "top" });
        assert.ok(aligned.objects.every(({ box }) => near(box!.y, 655)));
        const spaced = await callTool(session, "distribute_objects", {
            page: 1,
            objects: [...ids, arrow!.id],
            axis: "horizontal",
        });
        assert.equal(spaced.objects.length, 3);

        const front = await callTool(session, "reorder_objects", { page: 1, objects: [rectangle.id], order: "back" });
        assert.equal(front.objects[0]?.id, rectangle.id);
        assert.equal((await callTool(session, "list_objects", { page: 1 })).objects[0]?.id, rectangle.id);
        const grouped = await callTool(session, "group_objects", { page: 1, objects: ids });
        const [group] = grouped.objects;
        assert.equal(group?.kind, "group");
        assert.deepEqual(group.children?.map(({ id }) => id).sort(), [...ids].sort());
        await refused(callTool(session, "ungroup_objects", { page: 1, objects: [arrow!.id] }), "not_group");
        const freed = await callTool(session, "ungroup_objects", { page: 1, objects: [group.id] });
        assert.deepEqual(freed.objects.map(({ id }) => id).sort(), [...ids].sort());

        await callTool(session, "set_object_nonstroking_style", {
            page: 1,
            objects: [rectangle.id],
            color: "#00FF00",
            opacity: 0.5,
        });
        await callTool(session, "set_object_stroking_style", { page: 1, objects: [rectangle.id], color: null });
        const gone = await callTool(session, "delete_objects", { page: 1, objects: [arrow!.id] });
        assert.equal(gone.count, was.objects.length + 3);
        await refused(callTool(session, "delete_objects", { page: 1, objects: [arrow!.id] }), "no_object");
        await refused(callTool(session, "list_objects", { page: 99 }), "no_page");

        // Every edit undone: the insert, six arrangings, the reorder, the group and ungroup, two styles and the delete.
        for (let i = 0; i < 13; i++) await callTool(session, "undo", {});
        assert.deepEqual((await callTool(session, "list_objects", { page: 1 })).objects, was.objects);
    });
});

test("live: a PDF's text retyped, a paragraph split, a text box rewrapped and moved, then undone", live, async () => {
    await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (session) => {
        const text = () => session.portable.pageText(0) ?? "";
        const was = text();
        await refused(
            callTool(session, "replace_text", { page: 1, quote: "Mission Operations", text: "Ground Control" }),
            "ambiguous",
        );
        await refused(callTool(session, "replace_text", { page: 1, quote: "Not on the page", text: "" }), "no_match");
        const retyped = await callTool(session, "replace_text", {
            page: 1,
            quote: "Mission Operations",
            occurrence: 1,
            text: "Ground Control",
        });
        assert.equal(retyped.text, "Hubble Space Telescope – Ground Control");

        // Mid-line: the rest of the paragraph starts one of its own.
        const split = await callTool(session, "split_text_block", { page: 1, quote: "the operations team focuses" });
        assert.match(split.text, /Together, ?\nthe operations team focuses/u, JSON.stringify(split.text));

        const inserted = await callTool(session, "insert_objects", {
            page: 1,
            objects: [
                {
                    kind: "textBox",
                    box: { x: 250, y: 700, width: 300, height: 20 },
                    text: "A short note the agent wrote.",
                },
            ],
        });
        const one = inserted.objects[0]!.box!;
        const rewrapped = await callTool(session, "resize_text_box", {
            page: 1,
            quote: "A short note",
            box: { x: 250, y: 700, width: 60, height: 20 },
        });
        const narrow = rewrapped.objects[0]!.box!;
        assert.ok(narrow.width <= 60 && narrow.height > one.height, JSON.stringify([one, narrow]));
        // Rewrapped, the note's words are on lines of their own.
        const moved = await callTool(session, "transform_text_box", {
            page: 1,
            quote: "agent",
            dx: 0,
            dy: -100,
        });
        assert.ok(near(moved.objects[0]!.box!.y, narrow.y - 100));

        for (let i = 0; i < 5; i++) await callTool(session, "undo", {});
        assert.equal(text(), was);
    });
});

test("live: pictures on a PDF's page, reading upright on one turned, and no SVG, then undone", live, async () => {
    await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (session) => {
        const objects = async (page: number) => (await callTool(session, "list_objects", { page })).objects;
        const was = [await objects(1), await objects(2)];
        const picture = { path: "four.png" };

        const inserted = await callTool(
            session,
            "insert_objects",
            {
                page: 1,
                objects: [
                    { kind: "image", picture },
                    { kind: "image", picture, box: { x: 20, y: 30, width: 100, height: 100 } },
                ],
            },
            READING,
        );
        assert.deepEqual(
            inserted.objects.map(({ kind, box }) => [kind, box]),
            [
                ["image", { x: 270, y: 378, width: 72, height: 36 }],
                ["image", { x: 20, y: 55, width: 100, height: 50 }],
            ],
            "one at its own size, centred on the page, and one as big as fits its box, centred in it",
        );

        await callTool(session, "rotate_pages", { pages: [2] });
        const turned = await callTool(
            session,
            "insert_objects",
            { page: 2, objects: [{ kind: "image", picture, box: { x: 20, y: 30, width: 144, height: 72 } }] },
            READING,
        );
        assert.deepEqual(turned.objects[0]!.box, { x: 20, y: 30, width: 144, height: 72 });
        // Its width runs to the page's right as it shows, which is up the page as the model holds it, and its
        // height down the page as it shows, which is to the right.
        const { transform } = objectsOf(session, session.portable.model.root.pageIds()[1]!).at(-1)!;
        assert.deepEqual(
            [transform.scaleX, transform.skewY, transform.skewX, transform.scaleY].map((n) => Math.round(n) + 0),
            [0, -144, 72, 0],
        );

        await refused(
            callTool(
                session,
                "insert_objects",
                { page: 1, objects: [{ kind: "image", picture: { path: "logo.svg" } }] },
                READING,
            ),
            "bad_picture",
        );
        for (let i = 0; i < 3; i++) await callTool(session, "undo", {});
        assert.deepEqual([await objects(1), await objects(2)], was);
    });
});
