/**
 * `insert_picture` on a slide: the image staged and shown by a picture on top
 * of the slide's shapes, as one step, at its own size, scaled down to fit and
 * centred, or where and as big as it's told; nothing staged for a slide there
 * isn't; a background from a file's path too; and, live, pictures inserted in
 * the demo's sample deck, read back, a background among them, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShapeNode } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import type { ToolInput } from "../../../src/catalog.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { executing, shape, slidesSession } from "../../model.ts";
import { READING } from "../../pictures.ts";

/** Stand-in slide `s1`, 960 × 540, holding a text box, whose images are `size` big: what's staged, and the edits. */
function insertingOn(size: { width: number; height: number }) {
    const shapes = [shape("box", "TextBox 1", { text: ["Hi"] })];
    const made: { parent: string | null; index: number; nodes: ShapeNode[] }[] = [];
    const { session, steps } = executing(slidesSession([{ id: "s1", shapes }]), (command) => {
        const { insertShapes } = (
            command as unknown as { presentation: { editShape: { command: { insertShapes: (typeof made)[number] } } } }
        ).presentation.editShape.command;
        made.push(insertShapes);
        shapes.push(...insertShapes.nodes);
        return undefined;
    });
    const stagings: { length: number; type: string }[] = [];
    Object.assign(session, {
        stageImage: (bytes: Uint8Array, type: string) => {
            stagings.push({ length: bytes.length, type });
            return { id: "image1", size };
        },
    });
    return { session, made, steps, stagings };
}

test("a picture goes on top at its own size, scaled down to fit the slide, centred", async () => {
    const { session, made, steps, stagings } = insertingOn({ width: 1920, height: 540 });
    const at = [{ slide: "s1" }] as [{ slide: string }];
    await callTool(session, "insert_picture", { at, picture: { path: "four.png" }, alt: "Four colors" }, READING);
    assert.equal(steps.length, 1);
    assert.deepEqual(stagings, [{ length: 179, type: "" }], "its type is told from its bytes");
    const [{ parent, index, nodes }] = made as [(typeof made)[number]];
    assert.deepEqual([parent, index, nodes.length], [null, 1, 1]);
    const [node] = nodes;
    assert.ok(node && "picture" in node);
    assert.deepEqual(node.picture.blipFill.blip.source, { embed: "image1" });
    assert.deepEqual(node.picture.nonVisual, {
        name: "Picture",
        description: "Four colors",
        title: null,
        hidden: false,
        placeholder: null,
    });
    assert.deepEqual(node.picture.properties.transform, {
        offset: { x: 0, y: 135 },
        extents: { width: 960, height: 270 },
        rotation: 0,
        flipH: false,
        flipV: false,
    });
});

test("a picture goes where it's told, the side not told in its proportions", async () => {
    const { session, made } = insertingOn({ width: 200, height: 100 });
    const at = [{ slide: "s1" }] as [{ slide: string }];
    await callTool(session, "insert_picture", { at, picture: { data: "UE5H" }, x: 10, width: 100 });
    const [node] = made[0]!.nodes;
    assert.ok(node && "picture" in node);
    assert.deepEqual(node.picture.properties.transform?.offset, { x: 10, y: 245 });
    assert.deepEqual(node.picture.properties.transform?.extents, { width: 100, height: 50 });
    assert.equal(node.picture.nonVisual.description, null);
});

test("nothing is staged for a slide there isn't", async () => {
    const { session, steps, stagings } = insertingOn({ width: 200, height: 100 });
    await assert.rejects(
        callTool(session, "insert_picture", { at: [{ slide: "s9" }], picture: { data: "UE5H" } }),
        (error: unknown) => error instanceof ToolError && error.code === "no_slide",
    );
    assert.deepEqual([steps.length, stagings.length], [0, 0]);
});

test("live: pictures on a slide, read back, and a background, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = session.presentation.model.root.slideIds()[1]!;
        const at = [{ slide }] as [{ slide: string }];
        const read = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
        const was = await read();
        const inserted = async (input: object) => {
            const given = { at, ...input } as ToolInput<"insert_picture">;
            const answer = await callTool(session, "insert_picture", given, READING);
            assert.ok("shape" in answer);
            return answer.shape;
        };

        const four = await inserted({ picture: { path: "four.png" }, alt: "Four colors" });
        assert.deepEqual(
            [four.kind, four.alt, four.x, four.y, four.width, four.height],
            ["picture", "Four colors", 444, 252, 72, 36],
        );
        const logo = await inserted({ picture: { path: "logo.svg" }, x: 10, y: 20, height: 90 });
        assert.deepEqual([logo.x, logo.y, logo.width, logo.height], [10, 20, 180, 90]);
        assert.deepEqual(
            (await read()).shapes.slice(-2).map(({ id }) => id),
            [four.id, logo.id],
        );
        await assert.rejects(
            callTool(session, "insert_picture", { at, picture: { path: "notes.txt" } }, READING),
            (error: unknown) => error instanceof ToolError && error.code === "bad_picture",
        );
        await callTool(
            session,
            "set_slide_background",
            { slides: [slide], background: { picture: { path: "four.png" } } },
            READING,
        );
        assert.equal((await read()).background, "picture");

        for (let i = 0; i < 3; i++) await callTool(session, "undo", {});
        assert.deepEqual(await read(), was);
    });
});
