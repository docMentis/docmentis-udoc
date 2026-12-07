/**
 * `get_structure` in a presentation, from its root alone: each slide by its
 * number and id; the sections and custom shows by slide number; whether the
 * presentation is a template; nothing of any slide read; and, live, the
 * structure of the demo's sample presentation.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { AutomationRole, SlideSection, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";

/**
 * A stand-in session on a presentation of the slides `ids`, in their order,
 * whose model has a root and an automation part and nothing else, so reading
 * a slide fails the call.
 */
function presentationOf(
    ids: string[],
    more: {
        sections?: Omit<SlideSection, "id">[];
        shows?: { name: string; slideIds: string[] }[];
        role?: AutomationRole;
        size?: { width: number; height: number };
    } = {},
): WasmSession {
    const model = {
        root: {
            slideIds: () => ids,
            slideSize: () => more.size,
            slideSectionList: () => ({
                sections: (more.sections ?? []).map((section, index) => ({ id: `section-${index}`, ...section })),
            }),
            customShows: () => (more.shows ?? []).map((show, index) => ({ id: index, ...show })),
        },
        automation: { dump: () => more.role && { id: "automation", role: more.role } },
    };
    return { docType: () => "presentation", presentation: { model } } as unknown as WasmSession;
}

test("each slide is told by its number and its id, and nothing of it is read", async () => {
    const { slides } = await callTool(presentationOf(["a", "b", "c"]), "get_structure", {});
    assert.deepEqual(slides, [
        { n: 1, id: "a" },
        { n: 2, id: "b" },
        { n: 3, id: "c" },
    ]);
});

test("sections run from their first slide to their last, and custom shows list theirs by number", async () => {
    const session = presentationOf(["a", "b", "c", "d"], {
        sections: [
            { name: "Intro", slideIds: ["a"] },
            { name: "Results", slideIds: ["b", "c", "d"] },
            { name: "Spare", slideIds: [] },
        ],
        // A slide deleted since stays named by the show until a save drops it.
        shows: [{ name: "Short", slideIds: ["d", "gone", "a"] }],
    });
    const { sections, customShows } = await callTool(session, "get_structure", {});
    assert.deepEqual(sections, [
        { name: "Intro", from: 1, to: 1 },
        { name: "Results", from: 2, to: 4 },
        { name: "Spare" },
    ]);
    assert.deepEqual(customShows, [{ name: "Short", slides: [4, 1] }]);
});

test("a template or an instance says so, and a plain presentation says nothing of either", async () => {
    const as = async (role?: AutomationRole) =>
        (await callTool(presentationOf([], role && { role }), "get_structure", {})).template;
    assert.equal(await as({ template: { id: "t" } }), "template");
    assert.equal(await as({ instance: { template: "t" } }), "instance");
    assert.equal(await as(), undefined);
});

test("a presentation with nothing but slides leaves out what it lacks", async () => {
    assert.deepEqual(await callTool(presentationOf(["a"]), "get_structure", {}), { slides: [{ n: 1, id: "a" }] });
    const sized = await callTool(presentationOf([], { size: { width: 960, height: 540 } }), "get_structure", {});
    assert.deepEqual(sized, { slideSize: { width: 960, height: 540 }, slides: [] });
});

test("live: the sample presentation's slides, by number and id", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const structure = await callTool(session, "get_structure", {});
        const ids = session.presentation.model.root.slideIds();
        assert.equal(ids.length, 10);
        assert.deepEqual(
            structure.slides,
            ids.map((id, index) => ({ n: index + 1, id })),
        );
        assert.ok(structure.slideSize !== undefined && structure.slideSize.width > structure.slideSize.height);
        assert.equal(structure.template, undefined);
    });
});
