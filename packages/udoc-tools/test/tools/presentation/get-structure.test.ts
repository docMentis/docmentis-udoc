/**
 * `get_structure` in a presentation, from its root and its automation part:
 * each slide by its number and id; the sections and custom shows by slide
 * number; the slide size; whether the presentation is a template; nothing
 * else read; and, live, the structure of the demo's sample presentation, and
 * of it made a template.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { AutomationRole, SlideSection, WasmSession } from "@docmentis/udoc-wasm";

import type * as z from "zod";

import { callTool } from "../../../src/call.ts";
import type { presentationGetStructure } from "../../../src/tools/presentation/get-structure.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/**
 * A stand-in session on a presentation of the slides `ids`, in their order,
 * whose model has a root and an automation part and nothing else, so reading
 * a slide, or any other part, fails the call.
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
    return {
        docType: () => "presentation",
        frontier: () => VERSION,
        presentation: { model },
    } as unknown as WasmSession;
}

type Structure = z.output<typeof presentationGetStructure.output>;

/** The structure of the presentation `session` is on. */
async function structureOf(session: WasmSession): Promise<Structure> {
    return (await callTool(session, "get_structure", {})) as Structure;
}

test("each slide is told by its number and its id, and nothing of it is read", async () => {
    const { slides } = await structureOf(presentationOf(["a", "b", "c"]));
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
    const { sections, customShows } = await structureOf(session);
    assert.deepEqual(sections, [
        { name: "Intro", from: 1, to: 1 },
        { name: "Results", from: 2, to: 4 },
        { name: "Spare" },
    ]);
    assert.deepEqual(customShows, [{ name: "Short", slides: [4, 1] }]);
});

test("a template or an instance says so, with the template's id and whether it holds data", async () => {
    const as = async (role?: AutomationRole) => (await structureOf(presentationOf([], role && { role }))).automation;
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

test("a presentation with nothing but slides leaves out what it lacks", async () => {
    assert.deepEqual(await callTool(presentationOf(["a"]), "get_structure", {}), {
        slides: [{ n: 1, id: "a" }],
        version: VERSION,
    });
    const sized = await callTool(presentationOf([], { size: { width: 960, height: 540 } }), "get_structure", {});
    assert.deepEqual(sized, { slideSize: { width: 960, height: 540 }, slides: [], version: VERSION });
});

test("live: the sample presentation's slides, by number and id, and it made a template", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const structure = await structureOf(session);
        const ids = session.presentation.model.root.slideIds();
        assert.equal(ids.length, 10);
        assert.deepEqual(
            structure.slides,
            ids.map((id, index) => ({ n: index + 1, id })),
        );
        assert.ok(structure.slideSize !== undefined && structure.slideSize.width > structure.slideSize.height);
        assert.equal(structure.automation, undefined);
        session.execute({ presentation: { automation: { command: "makeTemplate" } } });
        const made = await structureOf(session);
        assert.equal(made.automation?.role, "template");
        assert.ok(made.automation.template !== "");
    });
});
