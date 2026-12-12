/**
 * A Word document's content controls, live on the demo's sample document:
 * text wrapped in one within a paragraph and paragraphs wrapped whole, each
 * listed where it is with its text; one's title, tag and lock set and taken
 * away; one tracked; and each taken away, keeping its text, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { firstSection } from "../../model.ts";

test("live: content controls wrapped, listed, set, tracked and unwrapped, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { section, blocks } = await firstSection(session);
        const at: [{ section: string }] = [{ section }];
        const was = session.wordprocessing.model.root.section(section).story();
        const paragraph = blocks.find(({ text }) => text?.startsWith("The Artemis program represents"))!;
        assert.deepEqual((await callTool(session, "list_content_controls", {})).controls, []);

        const spans = await callTool(session, "wrap_spans", {
            at,
            start: paragraph.start,
            end: paragraph.end,
            quote: "The Artemis program",
            control: { kind: "plainText", title: "Program", tag: "program" },
        });
        const span = spans.control;
        assert.deepEqual(
            [span.kind, span.title, span.tag, span.level, span.quote],
            ["plainText", "Program", "program", "span", "The Artemis program"],
        );

        const next = blocks[blocks.indexOf(paragraph) + 1]!;
        const wrapped = await callTool(session, "wrap_blocks", { at, start: paragraph.start, end: next.end });
        const block = wrapped.control;
        assert.deepEqual([block.kind, block.level], ["richText", "block"]);
        assert.ok(block.quote.startsWith("The Artemis program represents"), block.quote);
        assert.ok(block.quote.includes(next.text!.slice(0, 20)), block.quote);

        const listed = (await callTool(session, "list_content_controls", {})).controls;
        assert.deepEqual(
            listed.map(({ id }) => id),
            [block.id, span.id],
        );

        const set = await callTool(session, "set_markup", { control: span.id, title: null, lock: "contentLocked" });
        assert.deepEqual(
            [set.control.title, set.control.tag, set.control.lock],
            [undefined, "program", "contentLocked"],
        );
        await assert.rejects(
            callTool(session, "set_markup", { control: "nowhere", tag: "x" }),
            (error: unknown) => error instanceof ToolError && error.code === "no_control",
        );

        const tracked = await callTool(session, "unwrap_markup", { control: block.id, track: true });
        assert.equal(tracked.tracked, true);
        await callTool(session, "undo", {});
        assert.deepEqual(await callTool(session, "unwrap_markup", { control: block.id }), {
            version: session.frontier(),
        });
        await callTool(session, "unwrap_markup", { control: span.id });
        assert.deepEqual((await callTool(session, "list_content_controls", {})).controls, []);
        const text = (await firstSection(session)).blocks.find(({ start }) => start.offset === paragraph.start.offset);
        assert.equal(text?.text, paragraph.text);

        for (let i = 0; i < 5; i++) await callTool(session, "undo", {});
        assert.deepEqual(session.wordprocessing.model.root.section(section).story(), was);
    });
});
