/**
 * `set_shape_transform`: a box as read_slides gives one taken back into the
 * `a:xfrm` the engine places it by, through the group the shape is in, which
 * turns it, and that group's child space, which scales it; the shape's own
 * flips kept, and what isn't given kept as it stands; and, live, shapes of
 * the demo's sample presentation moved, sized and turned, a mirrored one and
 * one in a turned and stretched group among them, each read back as asked.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Affine, Rect, ShapeNode, ShapeTransform } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, executing, slidesSession } from "../../model.ts";

const IDENTITY: Affine = { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 0, translateY: 0 };

/** A shape `id` transformed by `transform`. */
function shapeNode(id: string, transform: Partial<ShapeTransform> = {}): ShapeNode {
    const full = { offset: null, extents: null, rotation: 0, flipH: false, flipV: false, ...transform };
    return {
        shape: { id, nonVisual: { name: id, placeholder: null }, properties: { transform: full }, textBody: null },
    } as unknown as ShapeNode;
}

/** A group `id` whose box is `extents` large, its children laid out from `childOffset` across `childExtents`. */
function groupNode(
    id: string,
    extents: { width: number; height: number },
    childOffset: { x: number; y: number },
    childExtents: { width: number; height: number },
    ...children: ShapeNode[]
): ShapeNode {
    const transform = { offset: { x: 0, y: 0 }, extents, rotation: 0, flipH: false, flipV: false };
    return {
        group: {
            id,
            nonVisual: { name: id, placeholder: null },
            properties: { transform, childOffset, childExtents },
            children,
        },
    } as unknown as ShapeNode;
}

/** A stand-in slide `s1` of `shapes`, each placed as `placements` say, which executes nothing. */
function slideOf(shapes: ShapeNode[], placements: Record<string, [Rect, Affine]>) {
    return executing(
        slidesSession([{ id: "s1", shapes, placements: { root: [box(0, 0, 960, 540), IDENTITY], ...placements } }]),
    );
}

function box(x0: number, y0: number, x1: number, y1: number): Rect {
    return { x0, y0, x1, y1 };
}

/** The transform `commands`' one `setShapeTransform` sets. */
function transformSet(commands: unknown[]): unknown {
    assert.equal(commands.length, 1);
    const command = commands[0] as {
        presentation: { editShape: { command: { setShapeTransform: { transform: unknown } } } };
    };
    return command.presentation.editShape.command.setShapeTransform.transform;
}

test("on the slide itself, the box is the transform, what isn't given kept", async () => {
    const here: Affine = { ...IDENTITY, translateX: 100, translateY: 50 };
    const { session, commands } = slideOf(
        [shapeNode("a", { offset: { x: 100, y: 50 }, extents: { width: 200, height: 80 } })],
        {
            a: [box(0, 0, 200, 80), here],
        },
    );
    // The shape as read_slides reads it, where the slide's layout stands it.
    const answer = await callTool(session, "set_shape_transform", {
        at: [{ slide: "s1" }],
        shape: "a",
        x: 10,
        rotation: 30,
    });
    assert.ok("shapes" in answer);
    const { shapes, version } = answer;
    assert.deepEqual(shapes, [{ id: "a", name: "a", kind: "shape", x: 100, y: 50, width: 200, height: 80 }]);
    assert.equal(version, VERSION);
    const set = transformSet(commands) as ShapeTransform;
    assert.equal(set.rotation, 30);
    assert.deepEqual(set.extents, { width: 200, height: 80 });
    assert.ok(Math.abs(set.offset!.x - 10) < 1e-9 && Math.abs(set.offset!.y - 50) < 1e-9);
});

test("a mirrored shape keeps its flips, its turn read as it shows", async () => {
    // Flipped top to bottom, it reads as turned half round.
    const { session, commands } = slideOf([shapeNode("a", { flipV: true })], {
        a: [box(0, 0, 100, 40), { ...IDENTITY, scaleY: -1, translateY: 40 }],
    });
    await callTool(session, "set_shape_transform", {
        at: [{ slide: "s1" }],
        shape: "a",
        x: 0,
        y: 0,
        width: 100,
        height: 40,
        rotation: 180,
    });
    assert.deepEqual(transformSet(commands), {
        offset: { x: 0, y: 0 },
        extents: { width: 100, height: 40 },
        rotation: 0,
        flipH: false,
        flipV: true,
    });
});

test("in a group, the box is taken back through the group's turn and its child space's scale", async () => {
    // The group's box turned a quarter clockwise, its upper left at (300, 100);
    // its child space twice as wide as its box and half as tall, from (10, 20).
    const turned: Affine = { scaleX: 0, skewY: 1, skewX: -1, scaleY: 0, translateX: 300, translateY: 100 };
    const { session, commands } = slideOf(
        [groupNode("g", { width: 200, height: 100 }, { x: 10, y: 20 }, { width: 100, height: 200 }, shapeNode("a"))],
        { g: [box(0, 0, 200, 100), turned], a: [box(0, 0, 10, 10), turned] },
    );
    // Centered at (260, 160) on the slide, (60, 40) in the group's box; turned
    // with the group, so not in it.
    await callTool(session, "set_shape_transform", {
        at: [{ slide: "s1" }],
        shape: "a",
        x: 245,
        y: 155,
        width: 30,
        height: 10,
        rotation: 90,
    });
    assert.deepEqual(transformSet(commands), {
        offset: { x: 32.5, y: 90 },
        extents: { width: 15, height: 20 },
        rotation: 0,
        flipH: false,
        flipV: false,
    });
});

test("a shape with nowhere it stands, and one the slide hasn't, are refused", async () => {
    const { session, commands } = slideOf([shapeNode("hidden")], {});
    const refused = async (shape: string, code: string) => {
        await assert.rejects(
            callTool(session, "set_shape_transform", { at: [{ slide: "s1" }], shape, x: 1 }),
            (error: unknown) => {
                assert.ok(error instanceof ToolError);
                assert.equal(error.code, code);
                return true;
            },
        );
    };
    await refused("hidden", "no_place");
    await refused("nothing", "no_shape");
    assert.deepEqual(commands, []);
});

test(
    "live: shapes moved, sized and turned, mirrored and in a turned, stretched group, each as asked",
    live,
    async () => {
        await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
            const read = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
            const slide = await read();
            const id = (name: string) => slide.shapes.find((shape) => shape.name === name)!.id;
            const standing = async (shape: string) => {
                const found = (await read()).shapes
                    .flatMap((one) => [one, ...(one.shapes ?? [])])
                    .find((one) => one.id === shape)!;
                const { x, y, width, height, rotation } = found;
                return { x, y, width, height, ...(rotation !== undefined ? { rotation } : {}) };
            };
            const set = async (
                shape: string,
                box: { x?: number; y?: number; width?: number; height?: number; rotation?: number },
            ) => {
                const answer = await callTool(session, "set_shape_transform", {
                    at: [{ slide: slide.id }],
                    shape,
                    ...box,
                });
                assert.ok("shapes" in answer);
                assert.equal(answer.version, session.frontier(), "it says the version it reflects");
                const { x, y, width, height, rotation } = answer.shapes[0]!;
                const output = { x, y, width, height, ...(rotation !== undefined ? { rotation } : {}) };
                assert.deepEqual(await standing(shape), output, "it says where it now stands");
                return output;
            };
            const execute = (command: object) =>
                session.execute({ presentation: { editShape: { container: { slide: slide.id }, command } } } as never);

            const title = id("TextBox 12");
            const before = await standing(title);
            assert.deepEqual(await set(title, { x: 100 }), { ...before, x: 100 });
            assert.deepEqual(await set(title, { x: 120, y: 200, width: 300, height: 80, rotation: 30 }), {
                x: 120,
                y: 200,
                width: 300,
                height: 80,
                rotation: 30,
            });

            const body = id("TextBox 18");
            execute({ flipShapes: { ids: [body], axis: "vertical" } });
            assert.equal((await standing(body)).rotation, 180, "mirrored top to bottom, it reads as turned half round");
            assert.deepEqual(await set(body, { y: 420 }), { ...(await standing(body)), y: 420 });

            const outcome = execute({ groupShapes: { ids: [id("Rounded Rectangle 19"), id("TextBox 22")] } }) as {
                presentation: { shapeEdited: { outcome: { shapesInserted: { ids: string[] } } } };
            };
            const [group] = outcome.presentation.shapeEdited.outcome.shapesInserted.ids;
            execute({ rotateShapes: { ids: [group], angle: Math.PI / 9 } });
            execute({ scaleShapes: { ids: [group], sx: 1.6, sy: 0.7, anchorX: 0, anchorY: 0 } });
            const inside = id("TextBox 22");
            assert.equal((await standing(inside)).rotation, 20, "turned with its group");
            for (const box of [
                { x: 300, y: 300, width: 150, height: 40, rotation: 10 },
                { x: 300, y: 300, width: 120, height: 30, rotation: 90 },
            ]) {
                assert.deepEqual(await set(inside, box), box);
            }
            assert.deepEqual(await set(group!, { x: 50, y: 50, rotation: 0 }), {
                x: 50,
                y: 50,
                width: 316.8,
                height: 151.2,
            });
            assert.equal((await standing(inside)).rotation, 70, "its shape turned back with it");

            for (let i = 0; i < 10; i++) await callTool(session, "undo", {});
            assert.deepEqual(await standing(title), before);
        });
    },
);
