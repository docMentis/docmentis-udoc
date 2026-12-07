/**
 * `delete_shapes` and `set_shapes_hidden`: each the one shape edit it asks
 * for, of each shape once, a group's shapes found too; a shape the slide
 * hasn't refused before anything is edited; and, live, shapes of the demo's
 * sample presentation hidden, shown and deleted, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { executing, group, shape, slidesSession } from "../../model.ts";

/** A stand-in slide `s1` of a title and a group of two, which executes nothing. */
function slideOf() {
    const shapes = [shape("t", "Title 1"), group("g", "Group 1", shape("a", "A"), shape("b", "B"))];
    return executing(slidesSession([{ id: "s1", shapes }]));
}

/** The shape edits `commands` asked for, on the slide each names. */
function edits(commands: UDocCommand[]): unknown[] {
    return commands.map((command) => {
        const { container, command: edit } = (
            command as { presentation: { editShape: { container: unknown; command: unknown } } }
        ).presentation.editShape;
        return [container, edit];
    });
}

test("each asks for its one edit, of each shape once, a group's shapes too", async () => {
    const { session, commands } = slideOf();
    assert.deepEqual(await callTool(session, "delete_shapes", { slide: "s1", shapes: ["a", "t", "a"] }), {
        deleted: 2,
    });
    assert.deepEqual(await callTool(session, "set_shapes_hidden", { slide: "s1", shapes: ["g"], hidden: true }), {});
    await callTool(session, "set_shapes_hidden", { slide: "s1", shapes: ["b"], hidden: false });
    assert.deepEqual(edits(commands), [
        [{ slide: "s1" }, { deleteShapes: { ids: ["a", "t"] } }],
        [{ slide: "s1" }, { setShapeHidden: { ids: ["g"], hidden: true } }],
        [{ slide: "s1" }, { setShapeHidden: { ids: ["b"], hidden: false } }],
    ]);
});

test("a shape or a slide there isn't is refused, naming it, and nothing is edited", async () => {
    const { session, commands } = slideOf();
    const refused = async (call: Promise<unknown>, code: string, message: RegExp) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError);
            assert.equal(error.code, code);
            assert.match(error.message, message);
            return true;
        });
    };
    await refused(
        callTool(session, "delete_shapes", { slide: "s1", shapes: ["t", "x", "y"] }),
        "no_shape",
        /id x, y\.$/u,
    );
    await refused(
        callTool(session, "set_shapes_hidden", { slide: "s1", shapes: ["x"], hidden: true }),
        "no_shape",
        /x/u,
    );
    await refused(callTool(session, "delete_shapes", { slide: "s9", shapes: ["t"] }), "no_slide", /`s9`/u);
    assert.deepEqual(commands, []);
});

test("live: shapes hidden, shown and deleted, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const shapes = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
        const slide = await shapes();
        const named = (name: string) => slide.shapes.find((one) => one.name === name)!.id;
        const [title, star] = [named("TextBox 12"), named("Oval 1")];
        const hidden = async (id: string) => (await shapes()).shapes.find((one) => one.id === id)?.hidden;

        await callTool(session, "set_shapes_hidden", { slide: slide.id, shapes: [title], hidden: true });
        assert.equal(await hidden(title), true);
        await callTool(session, "set_shapes_hidden", { slide: slide.id, shapes: [title], hidden: false });
        assert.equal(await hidden(title), undefined);

        await callTool(session, "delete_shapes", { slide: slide.id, shapes: [title, star] });
        const after = (await shapes()).shapes.map(({ id }) => id);
        assert.equal(after.length, slide.shapes.length - 2);
        assert.ok(!after.includes(title) && !after.includes(star));

        for (let i = 0; i < 3; i++) await callTool(session, "undo", {});
        assert.deepEqual(
            (await shapes()).shapes.map(({ id }) => id),
            slide.shapes.map(({ id }) => id),
        );
    });
});
