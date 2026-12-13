/**
 * The tools that arrange and tune shapes on a slide, each the engine's shape
 * command it's named for: shapes turned, flipped, moved, sized, ordered,
 * lined up and spaced, of shapes side by side; their outline's and their
 * text warp's adjust values set over their own, and their handles dragged;
 * a shape made a placeholder; shapes in two groups, too few, a group's shapes
 * lined up on the slide, a group to take apart that isn't one, an outline or
 * a warp there isn't, refused before anything is edited; and, live, shapes of
 * the demo's sample presentation arranged, grouped and taken apart, a shape
 * in a turned and sized group moved by slide points, then all undone.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { initSync } from "@docmentis/udoc-wasm";
import type { ShapeNode, UDocCommand } from "@docmentis/udoc-wasm";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { executing, group, shape, slidesSession, tableFrame } from "../../model.ts";

/** `answer`, a shape tool's on a slide: the shapes it answers with, not a Word document's drawings. */
function onSlide<Answer extends object>(answer: Answer): Extract<Answer, { shapes: unknown }> {
    assert.ok("shapes" in answer);
    return answer as Extract<Answer, { shapes: unknown }>;
}

// A preset's definition is the engine's, read with no session.
initSync({ module: readFileSync(new URL(bundledWasmUrl)) });

/** A rounded rectangle `r` of its own adjust value, 100 points square at (10, 20). */
const ROUNDED = {
    shape: {
        id: "r",
        nonVisual: { name: "Rounded 1", placeholder: null, hidden: false },
        textBody: null,
        properties: {
            transform: { offset: { x: 10, y: 20 }, extents: { width: 100, height: 100 }, rotation: 0 },
            geometry: { preset: { preset: "roundRect", adjustValues: [{ name: "adj", formula: "val 10000" }] } },
        },
    },
} as unknown as ShapeNode;

/** WordArt `w`, its text drawn through an arch of one adjust value of its own. */
const WARPED = {
    shape: {
        id: "w",
        nonVisual: { name: "WordArt 1", placeholder: null, hidden: false },
        textBody: {
            properties: { warp: { preset: "textArchUp", adjustValues: [{ name: "adj", formula: "val 10800000" }] } },
            content: { story: { id: "ws", blocks: [] } },
        },
        properties: { geometry: null },
    },
} as unknown as ShapeNode;

/** A stand-in 960 by 540 slide `s1` of a title, a rounded rectangle, WordArt, a group of two and a table. */
function slideOf() {
    const shapes = [
        shape("t", "Title 1", { text: ["Hello"] }),
        ROUNDED,
        WARPED,
        group("g", "Group 1", shape("a", "A"), shape("b", "B")),
        tableFrame("tb", "Table 1", [["x"]]),
    ];
    return executing(slidesSession([{ id: "s1", shapes }], { size: { width: 960, height: 540 } }));
}

/** The shape edits `commands` asked for. */
function edits(commands: UDocCommand[]): unknown[] {
    return commands.map(
        (command) => (command as { presentation: { editShape: { command: unknown } } }).presentation.editShape.command,
    );
}

/** `call`'s rejection, as a `ToolError` of `code` whose message matches `message`. */
async function refused(call: Promise<unknown>, code: string, message: RegExp): Promise<void> {
    await assert.rejects(call, (error: unknown) => {
        assert.ok(error instanceof ToolError, String(error));
        assert.equal(error.code, code);
        assert.match(error.message, message);
        return true;
    });
}

const at: [{ slide: string }] = [{ slide: "s1" }];

test("each asks for its one edit, each one step", async () => {
    const { session, commands, steps } = slideOf();
    await callTool(session, "rotate_shapes", { at, shapes: ["t", "r"], angle: 90 });
    await callTool(session, "flip_shapes", { at, shapes: ["r"], axis: "vertical" });
    await callTool(session, "translate_shapes", { at, shapes: ["t", "r"], dx: 10, dy: -5 });
    await callTool(session, "scale_shapes", { at, shapes: ["r"], sx: 2, sy: 0.5, anchor: "bottomRight" });
    await callTool(session, "scale_shapes", { at, shapes: ["r"], sx: 2, sy: 2 });
    await callTool(session, "reorder_shapes", { at, shapes: ["a", "b"], order: "front" });
    await callTool(session, "align_shapes", { at, shapes: ["t", "r"], edge: "centerY" });
    await callTool(session, "align_shapes", { at, shapes: ["r"], edge: "right", toSlide: true });
    await callTool(session, "distribute_shapes", { at, shapes: ["t", "r", "w"], axis: "horizontal" });
    await callTool(session, "group_shapes", { at, shapes: ["t", "r"] });
    await callTool(session, "ungroup_shapes", { at, shapes: ["g"] });
    assert.deepEqual(edits(commands), [
        { rotateShapes: { ids: ["t", "r"], angle: Math.PI / 2 } },
        { flipShapes: { ids: ["r"], axis: "vertical" } },
        { translateShapes: { ids: ["t", "r"], dx: 10, dy: -5 } },
        { scaleShapes: { ids: ["r"], sx: 2, sy: 0.5, anchorX: 1, anchorY: 1 } },
        { scaleShapes: { ids: ["r"], sx: 2, sy: 2, anchorX: 0, anchorY: 0 } },
        { reorderShapes: { ids: ["a", "b"], order: "front" } },
        { alignShapes: { ids: ["t", "r"], edge: "centerY" } },
        { alignShapes: { ids: ["r"], edge: "right", frame: { x0: 0, y0: 0, x1: 960, y1: 540 } } },
        { distributeShapes: { ids: ["t", "r", "w"], axis: "horizontal" } },
        { groupShapes: { ids: ["t", "r"] } },
        { ungroupShapes: { ids: ["g"] } },
    ]);
    assert.equal(steps.length, 11);
});

test("adjust values given go over a shape's own, by name, and a handle counts from 1", async () => {
    const { session, commands } = slideOf();
    await callTool(session, "set_shape_adjust_values", { at, shapes: ["r"], adjust: { adj: 25000 } });
    await callTool(session, "adjust_shape_handle", { at, shapes: ["r"], handle: 1, to: { x: 25, y: 0 } });
    await callTool(session, "set_text_warp_adjust_values", { at, shapes: ["w"], adjust: { adj: 5400000 } });
    await callTool(session, "adjust_text_warp_handle", { at, shapes: ["w"], handle: 1, to: { x: 0, y: 50 } });
    await callTool(session, "set_shape_placeholder", { at, shapes: ["t"], placeholder: "title" });
    await callTool(session, "set_shape_placeholder", {
        at,
        shapes: ["r"],
        placeholder: "body",
        index: 1,
        keepPlace: true,
    });
    const placeholder = (kind: string, index: number | null) => ({
        kind,
        index,
        size: "full",
        orientation: "horizontal",
        hasCustomPrompt: false,
    });
    assert.deepEqual(edits(commands), [
        { setShapeAdjustValues: { id: "r", values: [{ name: "adj", formula: "val 25000" }] } },
        { adjustShapeHandle: { id: "r", index: 0, to: { x: 25, y: 0 } } },
        { setTextWarpAdjustValues: { id: "w", values: [{ name: "adj", formula: "val 5400000" }] } },
        { adjustTextWarpHandle: { id: "w", index: 0, to: { x: 0, y: 50 } } },
        { setShapePlaceholder: { id: "t", placeholder: placeholder("title", null), transform: null } },
        {
            setShapePlaceholder: {
                id: "r",
                placeholder: placeholder("body", 1),
                transform: { offset: { x: 10, y: 20 }, extents: { width: 100, height: 100 }, rotation: 0 },
            },
        },
    ]);
});

test("shapes that can't be arranged or tuned so are refused, naming them, and nothing is edited", async () => {
    const { session, commands } = slideOf();
    await refused(
        callTool(session, "translate_shapes", { at, shapes: ["t", "a"], dx: 1, dy: 1 }),
        "not_siblings",
        /side by side in one group/u,
    );
    await refused(
        callTool(session, "distribute_shapes", { at, shapes: ["t", "r"], axis: "vertical" }),
        "few_shapes",
        /^Give at least 3 shapes to space evenly\.$/u,
    );
    await refused(callTool(session, "group_shapes", { at, shapes: ["t"] }), "few_shapes", /at least 2 shapes/u);
    await refused(
        callTool(session, "align_shapes", { at, shapes: ["t"], edge: "left" }),
        "few_shapes",
        /to line up with each other/u,
    );
    await refused(
        callTool(session, "align_shapes", { at, shapes: ["a", "b"], edge: "left", toSlide: true }),
        "not_on_slide",
        /line their group up instead/u,
    );
    await refused(
        callTool(session, "ungroup_shapes", { at, shapes: ["g", "t"] }),
        "not_group",
        /^Shape t isn't a group/u,
    );
    await refused(
        callTool(session, "set_shape_adjust_values", { at, shapes: ["tb"], adjust: { adj: 1 } }),
        "no_geometry",
        /^Shape tb has no outline's shape of its own/u,
    );
    await refused(
        callTool(session, "set_shape_adjust_values", { at, shapes: ["r"], adjust: { adj: 1, size: 2 } }),
        "no_adjust",
        /^Shape r's outline has no adjust value `size`: it has `adj`\.$/u,
    );
    await refused(
        callTool(session, "adjust_text_warp_handle", { at, shapes: ["r"], handle: 1, to: { x: 0, y: 0 } }),
        "no_warp",
        /^Shape r's text is drawn through no warp/u,
    );
    await refused(
        callTool(session, "set_shape_placeholder", { at, shapes: ["g"], placeholder: "body" }),
        "not_placeholder",
        /^Shape g is a group, which fills no placeholder\.$/u,
    );
    assert.deepEqual(commands, []);
});

test("live: shapes arranged, grouped, moved in a turned group and taken apart, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
        const at: [{ slide: string }] = [{ slide: slide.id }];
        const named = (name: string) => slide.shapes.find((one) => one.name === name)!.id;
        const [title, box, star] = [named("TextBox 12"), named("Rounded Rectangle 14"), named("Oval 1")];
        const tree = () => session.presentation.model.shapeTree({ slide: slide.id }).dump()!;
        const was = tree();
        const boxes = (answer: {
            shapes: {
                id: string;
                x?: number | undefined;
                y?: number | undefined;
                width?: number | undefined;
                height?: number | undefined;
            }[];
        }) => Object.fromEntries(answer.shapes.map(({ id, x, y, width, height }) => [id, [x, y, width, height]]));
        const ids = async () =>
            (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!.shapes.map(({ id }) => id);

        const first = boxes({ shapes: slide.shapes });
        const moved = boxes(
            onSlide(await callTool(session, "translate_shapes", { at, shapes: [title, box], dx: 10, dy: 20 })),
        );
        for (const id of [title, box]) {
            const [x, y, width, height] = first[id]!;
            assert.deepEqual(moved[id], [x! + 10, y! + 20, width, height], id);
        }
        const turned = await callTool(session, "rotate_shapes", { at, shapes: [star], angle: 30 });
        assert.ok("shapes" in turned);
        assert.equal(turned.shapes[0]!.rotation, 30);
        // Sized about its center, which stays where it is.
        const [x, y, width, height] = moved[box]! as [number, number, number, number];
        const scaled = boxes(
            onSlide(await callTool(session, "scale_shapes", { at, shapes: [box], sx: 2, sy: 0.5, anchor: "center" })),
        );
        assert.deepEqual(scaled[box], [x - width / 2, y + height / 4, width * 2, height / 2]);
        const left = onSlide(await callTool(session, "align_shapes", { at, shapes: [title, box], edge: "left" }));
        assert.equal(left.shapes[0]!.x, left.shapes[1]!.x);
        const right = onSlide(
            await callTool(session, "align_shapes", { at, shapes: [title], edge: "right", toSlide: true }),
        );
        assert.equal(right.shapes[0]!.x! + right.shapes[0]!.width!, 960);
        await callTool(session, "reorder_shapes", { at, shapes: [title], order: "back" });
        assert.equal((await ids())[0], title);

        const grouped = onSlide(await callTool(session, "group_shapes", { at, shapes: [title, box] }));
        const group = grouped.shapes[0]!;
        assert.equal(group.kind, "group");
        await callTool(session, "scale_shapes", { at, shapes: [group.id], sx: 2, sy: 0.5 });
        await callTool(session, "rotate_shapes", { at, shapes: [group.id], angle: 90 });
        // Moved by slide points, however the group it's in is turned and sized.
        const [before] = onSlide(
            await callTool(session, "translate_shapes", { at, shapes: [box], dx: 0, dy: 0 }),
        ).shapes;
        const [after] = onSlide(
            await callTool(session, "translate_shapes", { at, shapes: [box], dx: 10, dy: -4 }),
        ).shapes;
        assert.ok(Math.abs(after!.x! - before!.x! - 10) < 0.05 && Math.abs(after!.y! - before!.y! + 4) < 0.05);
        const freed = onSlide(await callTool(session, "ungroup_shapes", { at, shapes: [group.id] }));
        assert.deepEqual(freed.shapes.map(({ id }) => id).sort(), [box, title].sort());
        assert.ok(!(await ids()).includes(group.id));

        await callTool(session, "set_shape_geometry", { at, shapes: [star], geometry: "roundRect" });
        await callTool(session, "set_shape_adjust_values", { at, shapes: [star], adjust: { adj: 30000 } });
        const adjust = async () => {
            const answer = await callTool(session, "read_shape_properties", { at, shapes: [star] });
            assert.ok("shapes" in answer);
            return answer.shapes[0]!.adjust;
        };
        assert.deepEqual(await adjust(), { adj: 30000 });
        await callTool(session, "adjust_shape_handle", { at, shapes: [star], handle: 1, to: { x: 0, y: 0 } });
        assert.deepEqual(await adjust(), { adj: 0 });
        const placed = await callTool(session, "set_shape_placeholder", {
            at,
            shapes: [box],
            placeholder: "body",
            keepPlace: true,
        });
        assert.equal(placed.shapes[0]!.placeholder, "body");

        for (let i = 0; i < 17; i++) await callTool(session, "undo", {});
        assert.deepEqual(tree(), was);
    });
});
