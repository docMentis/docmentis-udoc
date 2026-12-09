/**
 * `list_slides` in a presentation: each slide by its number, id, title, slide
 * layout and whether it's hidden, saying only what it has; and, live, the
 * demo's sample presentation's.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, group, shape, slidesSession } from "../../model.ts";

test("each slide is told by its title on one line, its layout and whether it's hidden, saying only what it has", async () => {
    const session = slidesSession([
        {
            id: "a",
            shapes: [
                shape("subtitle", "Subtitle 2", { placeholder: "subTitle", text: ["Not the title"] }),
                shape("empty", "Title 1", { placeholder: "title", text: [" "] }),
                group("group", "Group 3", shape("title", "Title 4", { placeholder: "title", text: ["Q3", "Results"] })),
            ],
        },
        {
            id: "b",
            hidden: true,
            shapes: [shape("title", "Title 1", { placeholder: "centeredTitle", text: ["Annual Review"] })],
        },
        { id: "c", layout: "unnamed", shapes: [shape("box", "TextBox 1", { text: ["A text box isn't a title"] })] },
    ]);
    assert.deepEqual(await callTool(session, "list_slides", {}), {
        slides: [
            { n: 1, id: "a", title: "Q3 Results", layout: "Title and Content" },
            { n: 2, id: "b", title: "Annual Review", layout: "Title and Content", hidden: true },
            { n: 3, id: "c" },
        ],
        version: VERSION,
    });
});

test(
    "live: the sample presentation's slides, every one on its Blank layout and titled by no placeholder",
    live,
    async () => {
        await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
            const { slides } = await callTool(session, "list_slides", {});
            const ids = session.presentation.model.root.slideIds();
            assert.deepEqual(
                slides,
                ids.map((id, index) => ({ n: index + 1, id, layout: "Blank" })),
            );
        });
    },
);
