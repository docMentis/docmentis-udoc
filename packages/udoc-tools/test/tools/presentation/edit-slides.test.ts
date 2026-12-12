/**
 * `delete_slides`, `reorder_slides`, `duplicate_slides` and `set_slide_hidden`:
 * each the one slide edit it asks for, by the slides' ids, each once; an id no
 * slide has refused before anything is edited; and, live, the demo's sample
 * presentation reordered, copied, hidden from and cut, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, executing, presentationStructure, slidesSession, type StandInSlide } from "../../model.ts";

/** A stand-in presentation of slides `s1` to `s4` that copies a slide as `c1`, `c2`… where it's asked to. */
function presentationOf() {
    const slides: StandInSlide[] = [{ id: "s1" }, { id: "s2" }, { id: "s3" }, { id: "s4" }];
    return executing(slidesSession(slides), (command: UDocCommand) => {
        const edit = (command as { presentation: { editSlide: { command: Record<string, unknown> } } }).presentation
            .editSlide.command;
        if (!("duplicateSlides" in edit)) return undefined;
        const { ids, to } = edit["duplicateSlides"] as { ids: string[]; to: number };
        const copies = ids.map((_, index) => `c${index + 1}`);
        slides.splice(to, 0, ...copies.map((id) => ({ id })));
        return { presentation: { slideEdited: { outcome: { slidesInserted: { ids: copies } } } } };
    });
}

/** The slide edits `commands` asked for. */
function edits(commands: UDocCommand[]): unknown[] {
    return commands.map(
        (command) => (command as { presentation: { editSlide: { command: unknown } } }).presentation.editSlide.command,
    );
}

test("each tool asks for its one edit, of each slide once", async () => {
    const { session, commands } = presentationOf();
    assert.deepEqual(await callTool(session, "delete_slides", { slides: ["s2", "s4", "s2"] }), {
        deleted: 2,
        version: VERSION,
    });
    assert.deepEqual(await callTool(session, "reorder_slides", { slides: ["s3", "s1"], to: 1 }), {
        slides: [
            { n: 3, id: "s3" },
            { n: 1, id: "s1" },
        ],
        version: VERSION,
    });
    assert.deepEqual(await callTool(session, "set_slide_hidden", { slides: ["s1"], hidden: true }), {
        version: VERSION,
    });
    await callTool(session, "set_slide_hidden", { slides: ["s1"], hidden: false });
    assert.deepEqual(edits(commands), [
        { deleteSlides: { ids: ["s2", "s4"] } },
        { reorderSlides: { ids: ["s3", "s1"], to: 0 } },
        { setSlideHidden: { ids: ["s1"], hidden: true } },
        { setSlideHidden: { ids: ["s1"], hidden: false } },
    ]);
});

test("copies go right after the last of the slides copied, or where they're asked to", async () => {
    const { session, commands } = presentationOf();
    assert.deepEqual(await callTool(session, "duplicate_slides", { slides: ["s3", "s1"] }), {
        slides: [
            { n: 4, id: "c1" },
            { n: 5, id: "c2" },
        ],
        version: VERSION,
    });
    await callTool(session, "duplicate_slides", { slides: ["s2"], to: 1 });
    assert.deepEqual(edits(commands), [
        { duplicateSlides: { ids: ["s3", "s1"], to: 3 } },
        { duplicateSlides: { ids: ["s2"], to: 0 } },
    ]);
});

test("an id no slide has is refused, naming it, and nothing is edited", async () => {
    const { session, commands } = presentationOf();
    const calls = [
        callTool(session, "delete_slides", { slides: ["s1", "gone"] }),
        callTool(session, "reorder_slides", { slides: ["gone"], to: 1 }),
        callTool(session, "duplicate_slides", { slides: ["gone", "s1"] }),
        callTool(session, "set_slide_hidden", { slides: ["gone"], hidden: true }),
    ];
    for (const call of calls) {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError);
            assert.equal(error.code, "no_slide");
            assert.match(error.message, /`gone`/u);
            return true;
        });
    }
    assert.deepEqual(commands, []);
});

test("live: slides moved, copied, hidden and deleted, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const list = async () =>
            (await presentationStructure(session)).slides.map(({ id, hidden }) => (hidden ? `(${id})` : id));
        const before = await list();
        const [a, b, c] = before;

        const moved = await callTool(session, "reorder_slides", { slides: [c!, a!], to: 1 });
        assert.deepEqual(moved.slides, [
            { n: 1, id: c },
            { n: 2, id: a },
        ]);
        assert.deepEqual((await list()).slice(0, 3), [c, a, b]);

        const { slides: copies } = await callTool(session, "duplicate_slides", { slides: [b!] });
        assert.deepEqual(
            copies.map(({ n }) => n),
            [4],
        );
        assert.equal((await list()).length, before.length + 1);

        await callTool(session, "set_slide_hidden", { slides: [a!], hidden: true });
        assert.equal((await list())[1], `(${a})`);

        assert.deepEqual(await callTool(session, "delete_slides", { slides: [copies[0]!.id, b!] }), {
            deleted: 2,
            version: session.frontier(),
        });
        assert.deepEqual((await list()).slice(0, 3), [c, `(${a})`, before[3]]);

        for (let i = 0; i < 4; i++) await callTool(session, "undo", {});
        assert.deepEqual(await list(), before);
    });
});
