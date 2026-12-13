/**
 * insert_field on a slide: the slide number, a field the slide works out,
 * written into a shape's text as PowerPoint's Slide Number does; the field a
 * presentation has none of refused.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import type { SlideTextPath } from "../../../src/tools/presentation/address.ts";
import { presentationText } from "../../../src/tools/presentation/text.ts";
import { live, withSample } from "../../live.ts";

const SAMPLE = "pptx/james-webb-space-telescope.pptx";

test("live: a slide number goes into a shape's text, the slide's own", live, async () => {
    await withSample(SAMPLE, async (session) => {
        const { slides } = (await callTool(session, "get_structure", {})) as { slides: { id: string }[] };
        const { slides: read } = (await callTool(session, "read_slides", { from: 2, to: 2 })) as {
            slides: { shapes: { id: string; text?: { blocks: { text: string }[] } }[] }[];
        };
        const shape = read[0]!.shapes.find(({ text }) => text?.blocks[0]?.text === "MISSION OVERVIEW")!;
        const at: SlideTextPath = [{ slide: slides[1]!.id }, { shape: shape.id }];
        const written = (await callTool(session, "insert_field", {
            at,
            start: { offset: 0 },
            end: { offset: 0 },
            field: "page",
        })) as { start: { offset: number }; end: { offset: number }; text: { blocks: { text: string }[] } };
        assert.deepEqual([written.start.offset, written.end.offset], [0, 1], "one unit, the field whole");
        assert.equal(written.text.blocks[0]!.text, "MISSION OVERVIEW", "a field reads as the value it holds: none");
        const story = presentationText.textAt(session, { at }).story as unknown as {
            blocks: { paragraph: { spans: Record<string, { kind?: string }>[] } }[];
        };
        const spans = story.blocks[0]!.paragraph.spans;
        assert.equal(spans[0]!["simpleField"]?.kind, "page");

        // A presentation counts no pages: there's only the slide's number.
        await assert.rejects(callTool(session, "insert_field", { at, field: "pages" }), /expected "page"/u);
    });
});
