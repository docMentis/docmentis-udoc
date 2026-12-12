/**
 * An image's pages, live on the demo's sample image: turned, flipped,
 * cropped, uncropped and resized, each answering with its pages as
 * get_structure gives them, as they show; a copy and a delete of a one-page
 * image's page refused; then each undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";

test("live: an image's page turned, flipped, cropped and resized, then undone", live, async () => {
    await withSample("image/pillars-of-creation.png", async (session) => {
        const { version: _was, ...was } = await callTool(session, "get_structure", {});
        assert.ok("pages" in was && Array.isArray(was.pages));
        const { width, height } = was.pages[0]!;

        const turned = await callTool(session, "rotate_pages", { pages: [1] });
        assert.ok("pages" in turned && Array.isArray(turned.pages));
        assert.deepEqual([turned.pages[0]!.width, turned.pages[0]!.height], [height, width]);
        const flipped = await callTool(session, "flip_pages", { pages: [1], axis: "horizontal" });
        assert.ok(Array.isArray(flipped.pages));
        assert.deepEqual([flipped.pages[0]!.width, flipped.pages[0]!.height], [height, width]);

        const cropped = await callTool(session, "crop_page", {
            page: 1,
            box: { x: 10, y: 20, width: 100, height: 50 },
        });
        assert.ok(Array.isArray(cropped.pages));
        assert.deepEqual([cropped.pages[0]!.width, cropped.pages[0]!.height], [100, 50]);
        const whole = await callTool(session, "crop_page", { page: 1 });
        assert.ok(Array.isArray(whole.pages));
        assert.deepEqual([whole.pages[0]!.width, whole.pages[0]!.height], [height, width]);

        const resized = await callTool(session, "resize_page", { page: 1, width: 200, height: 100 });
        assert.ok(Array.isArray(resized.pages));
        assert.deepEqual([resized.pages[0]!.width, resized.pages[0]!.height], [200, 100]);

        await assert.rejects(
            callTool(session, "duplicate_pages", { pages: [1] }),
            (error: unknown) => error instanceof ToolError && error.code === "one_page",
        );
        await assert.rejects(
            callTool(session, "delete_pages", { pages: [1] }),
            (error: unknown) => error instanceof ToolError && error.code === "every_page",
        );

        for (let i = 0; i < 5; i++) await callTool(session, "undo", {});
        const { version: _now, ...now } = await callTool(session, "get_structure", {});
        assert.deepEqual(now, was);
    });
});
