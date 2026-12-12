/**
 * The section tools of a presentation, each the engine's section command it's
 * named for: a section started at a slide, renamed, moved and deleted, each
 * section by its id; a section or a slide there isn't, and the first section
 * deleted while another stays, refused before anything is edited; and, live,
 * sections made in the demo's sample presentation, renamed, moved and
 * deleted, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { executing, slidesSession } from "../../model.ts";

/** A stand-in presentation of slides `a`, `b` and `c`, in sections `Intro` of `a` and `Body` of `b` and `c`. */
function deckOf() {
    return executing(
        slidesSession([{ id: "a" }, { id: "b" }, { id: "c" }], {
            sections: [
                { name: "Intro", slideIds: ["a"] },
                { name: "Body", slideIds: ["b", "c"] },
            ],
        }),
    );
}

/** The section edits `commands` asked for. */
function sectionEdits(commands: UDocCommand[]): unknown[] {
    return commands.map(
        (command) =>
            (command as { presentation: { editSlideSection: { command: unknown } } }).presentation.editSlideSection
                .command,
    );
}

test("each asks for its one edit, a section by its id, and answers with the sections", async () => {
    const { session, commands } = deckOf();
    assert.deepEqual((await callTool(session, "create_slide_section", { at: "c", name: "End" })).sections, [
        { id: "section-0", name: "Intro", from: 1, to: 1 },
        { id: "section-1", name: "Body", from: 2, to: 3 },
    ]);
    await callTool(session, "rename_slide_section", { section: "section-1", name: "Main" });
    await callTool(session, "reorder_slide_sections", { sections: ["section-1", "section-1"], to: 1 });
    await callTool(session, "delete_slide_sections", { sections: ["section-1"] });
    await callTool(session, "delete_slide_sections", { sections: ["section-0"], withSlides: true });
    await callTool(session, "delete_slide_sections", { sections: ["section-0", "section-1"] });
    assert.deepEqual(sectionEdits(commands), [
        { createSlideSection: { at: "c", name: "End" } },
        { renameSlideSection: { id: "section-1", name: "Main" } },
        { reorderSlideSections: { ids: ["section-1"], to: 0 } },
        { deleteSlideSections: { ids: ["section-1"], withSlides: false } },
        { deleteSlideSections: { ids: ["section-0"], withSlides: true } },
        { deleteSlideSections: { ids: ["section-0", "section-1"], withSlides: false } },
    ]);
});

test("a section or a slide there isn't, or the first section while another stays, is refused", async () => {
    const { session, commands } = deckOf();
    const refused = async (call: Promise<unknown>, code: string, message: RegExp) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError, String(error));
            assert.equal(error.code, code);
            assert.match(error.message, message);
            return true;
        });
    };
    await refused(
        callTool(session, "rename_slide_section", { section: "x", name: "X" }),
        "no_section",
        /^The presentation has no section with the id x: get_structure lists its sections\.$/u,
    );
    await refused(callTool(session, "create_slide_section", { at: "z", name: "X" }), "no_slide", /z/u);
    await refused(
        callTool(session, "delete_slide_sections", { sections: ["section-0"] }),
        "first_section",
        /^The first section stays while another does/u,
    );
    assert.deepEqual(commands, []);
});

test("live: sections started, renamed, moved and deleted, each one step, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const structure = async () => {
            const answer = await callTool(session, "get_structure", {});
            assert.ok("slides" in answer);
            return answer;
        };
        const was = await structure();
        assert.equal(was.sections, undefined);
        const ids = was.slides.map(({ id }) => id);
        const made = await callTool(session, "create_slide_section", { at: ids[2]!, name: "Science" });
        // A deck without sections gets a Default Section of the slides before.
        assert.deepEqual(
            made.sections.map(({ name, from, to }) => [name, from, to]),
            [
                ["Default Section", 1, 2],
                ["Science", 3, ids.length],
            ],
        );
        const science = made.sections[1]!.id;
        await callTool(session, "rename_slide_section", { section: science, name: "Webb's science" });
        const moved = await callTool(session, "reorder_slide_sections", { sections: [science], to: 1 });
        assert.deepEqual(
            moved.sections.map(({ name, from, to }) => [name, from, to]),
            [
                ["Webb's science", 1, ids.length - 2],
                ["Default Section", ids.length - 1, ids.length],
            ],
        );
        const order = (await structure()).slides.map(({ id }) => id);
        assert.deepEqual(order, [...ids.slice(2), ...ids.slice(0, 2)]);
        const left = await callTool(session, "delete_slide_sections", { sections: [moved.sections[1]!.id] });
        assert.deepEqual(
            left.sections.map(({ name, from, to }) => [name, from, to]),
            [["Webb's science", 1, ids.length]],
        );
        for (let i = 0; i < 4; i++) await callTool(session, "undo", {});
        assert.deepEqual(await structure(), { ...was, version: session.frontier() });
    });
});
