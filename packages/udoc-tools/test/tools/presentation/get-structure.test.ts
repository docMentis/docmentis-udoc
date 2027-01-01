/**
 * `get_structure` in a presentation: each slide by its number, id, title,
 * slide layout and whether it's hidden, saying only what it has; its slide
 * master's theme, its fonts and colors; the sections and custom shows by slide
 * number; the slide size; whether its slide show loops, and whether it's a
 * template; and, live,
 * the structure of the demo's sample presentation, and of it made a template.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { AutomationRole, SlideShowProperties } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, group, presentationStructure as structureOf, shape, slidesSession } from "../../model.ts";

/** The stand-in's theme, as get_structure tells it. */
const OFFICE = {
    n: 1,
    name: "Office Theme",
    fonts: { headings: { latin: "Calibri Light" }, body: { latin: "Calibri" } },
    colors: {
        text1: "#000000",
        background1: "#FFFFFF",
        text2: "#44546A",
        background2: "#E7E6E6",
        accent1: "#4472C4",
        accent2: "#ED7D31",
        accent3: "#A5A5A5",
        accent4: "#FFC000",
        accent5: "#5B9BD5",
        accent6: "#70AD47",
        hyperlink: "#0563C1",
        followedHyperlink: "#954F72",
    },
};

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
    const { slides } = await structureOf(session);
    assert.deepEqual(slides, [
        { n: 1, id: "a", title: "Q3 Results", layout: "Title and Content" },
        { n: 2, id: "b", title: "Annual Review", layout: "Title and Content", hidden: true },
        { n: 3, id: "c" },
    ]);
});

test("the theme gives its fonts for headings and body, and its colors as the pickers offer them", async () => {
    const { themes, slides } = await structureOf(slidesSession([{ id: "a" }]));
    assert.deepEqual(themes, [OFFICE]);
    assert.equal(slides[0]!.theme, undefined, "with one theme, a slide doesn't say which it takes");
    // No slide takes it, so no color picker offers its colors.
    const { colors: _colors, ...untaken } = OFFICE;
    assert.deepEqual((await structureOf(slidesSession([]))).themes, [untaken]);
});

test("sections run from their first slide to their last, and custom shows list theirs by number", async () => {
    const session = slidesSession([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], {
        sections: [
            { name: "Intro", slideIds: ["a"] },
            { name: "Results", slideIds: ["b", "c", "d"] },
            { name: "Spare", slideIds: [] },
        ],
        // A slide deleted since stays named by the show until a save drops it.
        shows: [{ name: "Short", slideIds: ["d", "gone", "a"] }],
    });
    const { sections, customShows } = await structureOf(session);
    assert.deepEqual(sections, [
        { id: "section-0", name: "Intro", from: 1, to: 1 },
        { id: "section-1", name: "Results", from: 2, to: 4 },
        { id: "section-2", name: "Spare" },
    ]);
    assert.deepEqual(customShows, [{ name: "Short", slides: [4, 1] }]);
});

test("a template or an instance says so, with the template's id and whether it holds data", async () => {
    const as = async (role?: AutomationRole) => (await structureOf(slidesSession([], role ? { role } : {}))).automation;
    assert.deepEqual(await as({ template: { id: "t" } }), { role: "template", template: "t" });
    assert.deepEqual(await as({ template: { id: "t", sampleData: { client: "Acme" } } }), {
        role: "template",
        template: "t",
        data: true,
    });
    assert.deepEqual(await as({ instance: { template: "t", data: { client: "Acme" } } }), {
        role: "instance",
        template: "t",
        data: true,
    });
    assert.equal(await as(), undefined);
});

test("a slide show that loops says so, as one at a kiosk always does", async () => {
    const loops = async (show: SlideShowProperties) => (await structureOf(slidesSession([], { show }))).loops;
    assert.equal(await loops({ loop: true }), true);
    assert.equal(await loops({ showType: { kiosk: { restart: 9000 } } }), true);
    assert.equal(await loops({ loop: false, showType: "present" }), undefined);
});

test("a presentation with nothing but slides leaves out what it lacks", async () => {
    assert.deepEqual(await callTool(slidesSession([{ id: "a" }]), "get_structure", {}), {
        themes: [OFFICE],
        slides: [{ n: 1, id: "a", layout: "Title and Content" }],
        version: VERSION,
    });
    const sized = await structureOf(slidesSession([], { size: { width: 960, height: 540 } }));
    assert.deepEqual(sized.slideSize, { width: 960, height: 540 });
});

test("a presentation that doesn't number its slides from 1 says from what, its slides counted from 1", async () => {
    for (const firstSlideNumber of [0, 5]) {
        const structure = await structureOf(slidesSession([{ id: "a" }, { id: "b" }], { firstSlideNumber }));
        assert.equal(structure.firstSlideNumber, firstSlideNumber);
        assert.deepEqual(
            structure.slides.map(({ n }) => n),
            [1, 2],
        );
    }
});

test("live: the sample presentation's slides, its theme, and it made a template", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const structure = await structureOf(session);
        const ids = session.presentation.model.root.slideIds();
        assert.equal(ids.length, 10);
        // Every slide is on its Blank layout, titled by a text box, not a placeholder.
        assert.deepEqual(
            structure.slides,
            ids.map((id, index) => ({ n: index + 1, id, layout: "Blank" })),
        );
        assert.equal(structure.themes.length, 1);
        const [theme] = structure.themes;
        assert.ok(theme!.fonts.headings.latin !== "" && theme!.fonts.body.latin !== "");
        assert.ok(theme!.colors);
        for (const swatch of Object.values(theme!.colors)) assert.match(swatch, /^#[0-9A-F]{6}$/i);
        assert.ok(structure.slideSize !== undefined && structure.slideSize.width > structure.slideSize.height);
        assert.equal(structure.automation, undefined);
        session.execute({ presentation: { editAutomation: { command: "makeTemplate" } } });
        const made = await structureOf(session);
        assert.equal(made.automation?.role, "template");
        assert.ok(made.automation.template !== "");
    });
});
