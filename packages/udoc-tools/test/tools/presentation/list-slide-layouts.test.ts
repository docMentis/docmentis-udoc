/**
 * `list_slide_layouts` in a presentation: its slide layouts by name, slide
 * master by slide master, each with the placeholders a slide built on it
 * gets, leaving out one without a name; and, live, the demo's sample
 * presentation's, each with the placeholders insert_slide gives a slide on it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, group, presentationStructure, shape, shapeTree, slidesSession } from "../../model.ts";

test("each slide master's layouts by name, in its order, one without a name left out", async () => {
    const session = slidesSession([{ id: "s1" }]);
    assert.deepEqual(await callTool(session, "list_slide_layouts", {}), {
        slideMasters: [{ n: 1, slideLayouts: [{ name: "Title and Content", placeholders: ["title", "body"] }] }],
        version: VERSION,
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
        slideLayout: () => ({ shapeTree: { dump: () => shapeTree() } }),
    });
    assert.deepEqual(await callTool(session, "list_slide_layouts", {}), {
        slideMasters: [
            {
                n: 1,
                slideLayouts: [
                    { name: "Title Slide", placeholders: [] },
                    { name: "Title and Content", placeholders: [] },
                ],
            },
            { n: 2, slideLayouts: [{ name: "Title and Content", placeholders: [] }] },
        ],
        version: VERSION,
    });
});

test("a layout's placeholders are those at its top, back to front, but a footer, a date and a slide number", async () => {
    const session = slidesSession([{ id: "s1" }]);
    Object.assign(session.presentation.model, {
        slideLayout: () => ({
            shapeTree: {
                dump: () =>
                    shapeTree(
                        shape("t", "Title 1", { placeholder: "title" }),
                        shape("n", "Slide Number Placeholder 2", { placeholder: "slideNumber" }),
                        shape("l", "Content Placeholder 3", { placeholder: "object" }),
                        shape("logo", "Logo"),
                        group("g", "Group 4", shape("p", "Picture Placeholder 5", { placeholder: "picture" })),
                        shape("r", "Content Placeholder 6", { placeholder: "object" }),
                        shape("h", "Header Placeholder 7", { placeholder: "header" }),
                    ),
            },
        }),
    });
    const { slideMasters } = await callTool(session, "list_slide_layouts", {});
    assert.deepEqual(slideMasters[0]!.slideLayouts[0]!.placeholders, ["title", "object", "object"]);
});

test("live: the sample presentation's layouts, each with the placeholders a slide added on it gets", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const { slideMasters } = await callTool(session, "list_slide_layouts", {});
        const layouts = slideMasters.flatMap(({ slideLayouts }) => slideLayouts);
        assert.deepEqual(
            layouts.find(({ name }) => name === "Title and Content"),
            { name: "Title and Content", placeholders: ["title", "object"] },
        );
        for (const { name, placeholders } of layouts) {
            const added = await callTool(session, "insert_slide", { layout: name });
            assert.deepEqual(
                added.shapes.map(({ placeholder }) => placeholder),
                placeholders,
                name,
            );
            await callTool(session, "undo", {});
        }
        const names = new Set(layouts.map(({ name }) => name));
        const { slides } = await presentationStructure(session);
        for (const { layout } of slides) assert.ok(layout !== undefined && names.has(layout), layout);
    });
});
