/**
 * `set_slides_layout`: slides put on the slide layout named, giving back each
 * one's placeholders after; a layout or a slide there isn't refused; and,
 * live, a slide of the demo's sample presentation put on another layout, its
 * new placeholders filled, and undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, executing, said, shape, slidesSession } from "../../model.ts";

test("slides put on the layout named, each with its placeholders after", async () => {
    const shapes = [
        shape("t", "Title 1", { placeholder: "title", text: ["Q3"] }),
        shape("b", "Content 2", { placeholder: "body" }),
        shape("x", "TextBox 3", { text: ["note"] }),
    ];
    const { session, commands } = executing(slidesSession([{ id: "s1", shapes }, { id: "s2" }]));
    assert.deepEqual(
        await callTool(session, "set_slides_layout", { slides: ["s2", "s1"], layout: "title and content" }),
        {
            slides: [
                { n: 2, id: "s2", placeholders: [] },
                {
                    n: 1,
                    id: "s1",
                    placeholders: [
                        { id: "t", name: "Title 1", placeholder: "title", text: "Q3" },
                        { id: "b", name: "Content 2", placeholder: "body" },
                    ],
                },
            ],
            version: VERSION,
        },
    );
    assert.deepEqual(commands, [
        { presentation: { editSlide: { command: { setSlidesLayout: { ids: ["s2", "s1"], layout: "content" } } } } },
    ]);

    const refusals: [{ slides: string[]; layout: string }, string][] = [
        [{ slides: ["s1"], layout: "Nope" }, "no_layout"],
        [{ slides: ["s9"], layout: "Title and Content" }, "no_slide"],
    ];
    for (const [input, code] of refusals) {
        await assert.rejects(callTool(session, "set_slides_layout", input), (error: unknown) => {
            assert.ok(error instanceof ToolError);
            assert.equal(error.code, code);
            return true;
        });
    }
    assert.equal(commands.length, 1);
});

test("live: a slide put on another layout, its new placeholders filled, and undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const read = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
        const before = await read();
        assert.equal(before.layout, "Blank");

        const { slides } = await callTool(session, "set_slides_layout", { slides: [before.id], layout: "Title Only" });
        const [{ placeholders }] = slides as [(typeof slides)[number]];
        assert.deepEqual(
            placeholders.map(({ placeholder, text }) => [placeholder, text]),
            [["title", undefined]],
        );
        await callTool(session, "replace_text", {
            at: [{ slide: before.id }, { shape: placeholders[0]!.id }],
            paragraphs: [{ text: "Overview" }],
        });
        const after = await read();
        assert.equal(after.layout, "Title Only");
        assert.equal(after.shapes.length, before.shapes.length + 1);
        assert.ok(
            after.shapes.some(({ placeholder, text }) => placeholder === "title" && text && said(text) === "Overview"),
        );

        await callTool(session, "undo", {});
        await callTool(session, "undo", {});
        const undone = await read();
        assert.equal(undone.layout, "Blank");
        assert.equal(undone.shapes.length, before.shapes.length);
    });
});
