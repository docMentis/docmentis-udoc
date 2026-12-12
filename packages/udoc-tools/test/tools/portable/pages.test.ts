/**
 * A PDF's pages, live on the demo's sample PDF: a blank page made, pages
 * copied, moved, turned, resized and deleted, each answering with the pages
 * as get_structure gives them, what isn't there refused; then each undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";

test("live: a PDF's pages made, copied, moved, turned, resized and deleted, then undone", live, async () => {
    await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (session) => {
        const was = await callTool(session, "get_structure", {});
        assert.ok("pageSizes" in was);
        // A page's lines, which a copy holds in an order of its own.
        const text = (n: number) => (session.portable.pageText(n - 1) ?? "").split("\n").sort().join("\n");
        const first = text(1);
        const count = was.pages;

        const made = await callTool(session, "create_page", { at: 1 });
        assert.equal(made.pages, count + 1);
        assert.equal(text(1).trim(), "");
        assert.equal(text(2), first);

        const copied = await callTool(session, "duplicate_pages", { pages: [2] });
        assert.equal(copied.pages, count + 2);
        assert.equal(text(3), first);

        await callTool(session, "reorder_pages", { pages: [1], to: count + 2 });
        assert.equal(text(1), first);
        assert.equal(text(count + 2).trim(), "");

        const turned = await callTool(session, "rotate_pages", { pages: [1] });
        assert.ok("pageSizes" in turned);
        const { width, height } = was.pageSizes[0]!;
        assert.ok(
            turned.pageSizes.some(
                (size) => size.pages.startsWith("1") && size.width === height && size.height === width,
            ),
        );

        const resized = await callTool(session, "resize_page", { page: count + 2, width: 300, height: 400 });
        assert.ok("pageSizes" in resized);
        assert.ok(resized.pageSizes.some((size) => size.width === 300 && size.height === 400));

        await assert.rejects(
            callTool(session, "delete_pages", { pages: [count + 9] }),
            (error: unknown) => error instanceof ToolError && error.code === "no_page",
        );
        const all = Array.from({ length: count + 2 }, (_, i) => i + 1);
        await assert.rejects(
            callTool(session, "delete_pages", { pages: all }),
            (error: unknown) => error instanceof ToolError && error.code === "every_page",
        );
        const deleted = await callTool(session, "delete_pages", { pages: [2, count + 2] });
        assert.equal(deleted.pages, count);

        for (let i = 0; i < 6; i++) await callTool(session, "undo", {});
        const { version: _now, ...after } = await callTool(session, "get_structure", {});
        const { version: _then, ...before } = was;
        assert.deepEqual(after, before);
        assert.equal(text(1), first);
    });
});
