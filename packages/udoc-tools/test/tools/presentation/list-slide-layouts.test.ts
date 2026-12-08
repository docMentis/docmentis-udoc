/**
 * `list_slide_layouts` in a presentation: its slide layouts by name, slide
 * master by slide master, leaving out one without a name; and, live, the demo's
 * sample presentation's, among them every layout its slides are on.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { slidesSession } from "../../model.ts";

test("each slide master's layouts by name, in its order, one without a name left out", async () => {
    const session = slidesSession([{ id: "s1" }]);
    assert.deepEqual(await callTool(session, "list_slide_layouts", {}), {
        slideMasters: [{ n: 1, slideLayouts: [{ name: "Title and Content" }] }],
    });

    Object.assign(session.presentation.model, {
        slideMasters: {
            summary: () => [
                {
                    id: "m1",
                    slideLayouts: [
                        { id: "title", name: "Title Slide" },
                        { id: "content", name: "Title and Content" },
                    ],
                },
                {
                    id: "m2",
                    slideLayouts: [
                        { id: "content2", name: "Title and Content" },
                        { id: "unnamed", name: null },
                    ],
                },
            ],
        },
    });
    assert.deepEqual(await callTool(session, "list_slide_layouts", {}), {
        slideMasters: [
            { n: 1, slideLayouts: [{ name: "Title Slide" }, { name: "Title and Content" }] },
            { n: 2, slideLayouts: [{ name: "Title and Content" }] },
        ],
    });
});

test("live: the sample presentation's layouts, among them each its slides are on", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const { slideMasters } = await callTool(session, "list_slide_layouts", {});
        const names = new Set(slideMasters.flatMap(({ slideLayouts }) => slideLayouts.map(({ name }) => name)));
        assert.ok(names.has("Title and Content"));
        const { slides } = await callTool(session, "list_slides", {});
        for (const { layout } of slides) assert.ok(layout !== undefined && names.has(layout), layout);
    });
});
