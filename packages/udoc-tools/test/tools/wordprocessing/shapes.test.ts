/**
 * The shape tools in a Word document, run on drawings in a section's text,
 * each its own shape tree: hidden, filled, outlined, reshaped and their text
 * set in them, each drawing's tree its own command, all one step; deleted
 * with the text each is in, the last first; a section or a drawing there
 * isn't refused, naming it, before anything is edited; and, live, the demo's
 * sample document's pictures outlined, cropped to an ellipse, hidden and
 * deleted, then undone.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { initSync } from "@docmentis/udoc-wasm";
import type { TextBlock, TextDrawingPlacement, TextSpan, UDocCommand } from "@docmentis/udoc-wasm";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

import { callTool } from "../../../src/call.ts";
import { blocksOf, drawingsOf } from "../../../src/text.ts";
import { ToolError } from "../../../src/error.ts";
import type { BodyTextPath } from "../../../src/tools/wordprocessing/address.ts";
import { live, liveCase, withCase, withSample } from "../../live.ts";
import { VERSION, documentSession, executing, bodyRead, group, paragraph, shape } from "../../model.ts";

// A preset's definition is the engine's, read with no session.
initSync({ module: readFileSync(new URL(bundledWasmUrl)) });

/** A drawing `id` of `node`, in the text, standing as `placement` says: in its line by default. */
function drawing(id: string, node: unknown, placement?: TextDrawingPlacement): TextSpan {
    return {
        drawing: { id, extents: { width: 1, height: 1 }, tree: { root: node }, placement },
    } as unknown as TextSpan;
}

/**
 * A stand-in Word document, which executes nothing, its section `section0`
 * holding a paragraph of text box `box`, whose shape is `t`, at 0, and
 * picture `pic`, whose node is `p`, at 1; then `After`.
 */
function document() {
    const picture = { picture: { id: "p", nonVisual: { name: "Picture 2" }, properties: { line: null } } };
    const drawn = {
        paragraph: {
            properties: { props: [] },
            spans: [
                drawing("box", shape("t", "Text Box 1", { text: ["Box text"], line: null })),
                drawing("pic", picture),
            ],
        },
    } as unknown as TextBlock;
    return executing(documentSession([drawn, paragraph("After")]));
}

/** The text commands each of `commands` runs on the body's text. */
function edits(commands: UDocCommand[]): unknown[] {
    return commands.map((command) => {
        const { command: edit } = (command as { wordprocessing: { editBodyText: { command: unknown } } }).wordprocessing
            .editBodyText;
        return edit;
    });
}

/** `command`, run on the tree of the drawing at `offset`. */
function onDrawing(offset: number, command: unknown): unknown {
    return { editDrawing: { offset, command: { editShape: { command } } } };
}

const at = { at: [{ body: true }] as BodyTextPath };

test("each drawing's tree takes its own command, all one step", async () => {
    const { session, commands, steps } = document();
    await callTool(session, "set_shape_hidden", { ...at, shapes: ["pic"], hidden: true });
    await callTool(session, "set_shape_fill", { ...at, shapes: ["box", "pic", "box"], fill: "background1" });
    await callTool(session, "set_shape_line", { ...at, shapes: ["pic"], color: "text1", width: 1 });
    await callTool(session, "patch_shape_text_body_properties", { ...at, shapes: ["box"], insetLeft: 0 });
    await callTool(session, "set_shape_geometry", { ...at, shapes: ["pic"], geometry: "ellipse" });
    const fill = { solid: { base: { scheme: "background1" }, transforms: [] } };
    assert.deepEqual(edits(commands), [
        onDrawing(1, { setShapeHidden: { ids: ["p"], hidden: true } }),
        onDrawing(0, { setShapeFill: { ids: ["t"], fill } }),
        onDrawing(1, { setShapeFill: { ids: ["p"], fill } }),
        onDrawing(1, {
            setShapeLine: {
                ids: ["p"],
                line: {
                    width: 1,
                    cap: null,
                    compound: null,
                    align: null,
                    fill: { solid: { base: { scheme: "text1" }, transforms: [] } },
                    dash: null,
                    join: null,
                    headEnd: null,
                    tailEnd: null,
                },
            },
        }),
        onDrawing(0, { patchShapeTextBodyProperties: { ids: ["t"], properties: { insetLeft: 0 } } }),
        onDrawing(1, {
            setShapeGeometry: { ids: ["p"], geometry: { preset: { preset: "ellipse", adjustValues: [] } } },
        }),
    ]);
    assert.equal(steps.length, 5);
});

test("drawings are turned and flipped, each drawing's tree its own command, all one step", async () => {
    const { session, commands, steps } = document();
    await callTool(session, "rotate_shapes", { ...at, shapes: ["box", "pic"], angle: -90 });
    await callTool(session, "flip_shapes", { ...at, shapes: ["pic"], axis: "horizontal" });
    assert.deepEqual(edits(commands), [
        onDrawing(0, { rotateShapes: { ids: ["t"], angle: -Math.PI / 2 } }),
        onDrawing(1, { rotateShapes: { ids: ["p"], angle: -Math.PI / 2 } }),
        onDrawing(1, { flipShapes: { ids: ["p"], axis: "horizontal" } }),
    ]);
    assert.equal(steps.length, 2);
});

test("a drawing made to float may overlap others unless told not to, and one that floats stays as it was", async () => {
    const floating = (placement: object) => ({ floating: { wrap: "topAndBottom", ...placement } }) as const;
    const drawn = {
        paragraph: {
            properties: { props: [] },
            spans: [
                drawing("inline", shape("a", "Shape 1")),
                drawing("apart", shape("b", "Shape 2"), floating({})),
                drawing("over", shape("c", "Shape 3"), floating({ allowOverlap: true })),
            ],
        },
    } as unknown as TextBlock;
    const placed = async (drawing: string, placement: object) => {
        const { session, commands } = executing(documentSession([drawn]));
        await callTool(session, "set_drawing_placement", { ...at, drawings: [drawing], placement });
        const [edit] = edits(commands) as [
            { editDrawing: { command: { setDrawingPlacement: { placement: TextDrawingPlacement } } } },
        ];
        const now = edit.editDrawing.command.setDrawingPlacement.placement;
        assert.ok(typeof now === "object" && "floating" in now);
        return now.floating.allowOverlap ?? false;
    };
    const corner = { horizontal: { from: "page", offset: 0 }, vertical: { from: "page", offset: 0 } };
    assert.equal(await placed("inline", corner), true);
    assert.equal(await placed("inline", { wrap: "square" }), true);
    assert.equal(await placed("inline", { ...corner, allowOverlap: false }), false);
    assert.equal(await placed("apart", corner), false);
    assert.equal(await placed("apart", { allowOverlap: true }), true);
    assert.equal(await placed("over", { wrap: "square" }), true);
    assert.equal(await placed("over", { allowOverlap: false }), false);
});

test("drawings are deleted with the text each is in, the last first, as one step", async () => {
    const { session, commands, steps } = document();
    assert.deepEqual(await callTool(session, "delete_shapes", { ...at, shapes: ["box", "pic", "box"] }), {
        deleted: 2,
        version: VERSION,
    });
    const deleted = (offset: number) => ({
        replaceText: { range: { start: { offset }, end: { offset: offset + 1 } }, fragment: { blocks: [] } },
    });
    assert.deepEqual(edits(commands), [deleted(1), deleted(0)]);
    assert.equal(steps.length, 1);
});

test("a drawing there isn't, or a picture's text, is refused, naming it, and nothing is edited", async () => {
    const { session, commands } = document();
    const refused = async (call: Promise<unknown>, code: string, message: RegExp) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError, String(error));
            assert.equal(error.code, code);
            assert.match(error.message, message);
            return true;
        });
    };
    await refused(
        callTool(session, "delete_shapes", { ...at, shapes: ["box", "x", "y"] }),
        "no_shape",
        /^The body's text has no drawing or shape with the id x, y\.$/u,
    );
    await refused(
        callTool(session, "patch_shape_text_body_properties", { ...at, shapes: ["box", "pic"], wrap: true }),
        "no_text",
        /^Drawing pic is a picture, which has no text\.$/u,
    );
    assert.deepEqual(commands, []);
});

test("shapes in a drawing's group take their drawing's command, by their own ids, and the drawing whole isn't arranged", async () => {
    const grouped = {
        paragraph: {
            properties: { props: [] },
            spans: [
                drawing(
                    "grp",
                    group("g", "Group 1", shape("a", "Box A", { line: null }), shape("b", "Box B", { line: null })),
                ),
            ],
        },
    } as unknown as TextBlock;
    const { session, commands, steps } = executing(documentSession([grouped]));
    await callTool(session, "rotate_shapes", { ...at, shapes: ["a", "b"], angle: 90 });
    await callTool(session, "reorder_shapes", { ...at, shapes: ["a"], order: "front" });
    await callTool(session, "set_shape_fill", { ...at, shapes: ["b"], fill: "accent1" });
    await callTool(session, "delete_shapes", { ...at, shapes: ["a"] });
    const [turned, reordered, filled, deleted] = edits(commands);
    assert.deepEqual(turned, onDrawing(0, { rotateShapes: { ids: ["a", "b"], angle: Math.PI / 2 } }));
    assert.deepEqual(Object.keys(reordered as object), ["editDrawing"]);
    assert.deepEqual(Object.keys(filled as object), ["editDrawing"]);
    assert.deepEqual(deleted, onDrawing(0, { deleteShapes: { ids: ["a"] } }));
    assert.equal(steps.length, 4);
    await assert.rejects(
        callTool(session, "translate_shapes", { ...at, shapes: ["grp", "b"], dx: 1, dy: 1 }),
        (error: unknown) => error instanceof ToolError && error.code === "whole_drawing",
    );
    assert.equal(commands.length, 4);
});

test("live: a picture outlined, cropped to an ellipse and hidden, another deleted, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const read = async () => await bodyRead(session);
        const was = await read();
        const drawings = () =>
            session.wordprocessing.model.root
                .body()
                .blocks.flatMap((block) => ("paragraph" in block ? block.paragraph.spans : []))
                .flatMap((span) => ("drawing" in span ? [span.drawing] : []));
        const tree = (id: string) => {
            const { root } = drawings().find((one) => one.id === id)!.tree;
            assert.ok("picture" in root);
            return root.picture;
        };
        const [first, second] = drawings().map(({ id }) => id) as [string, string];

        await callTool(session, "set_shape_line", {
            at: [{ body: true }],
            shapes: [first],
            color: "#1F4E79",
            width: 2,
        });
        await callTool(session, "set_shape_geometry", { at: [{ body: true }], shapes: [first], geometry: "ellipse" });
        const properties = await callTool(session, "read_shape_properties", { at: [{ body: true }], shapes: [first] });
        assert.ok("shapes" in properties);
        assert.equal(properties.shapes[0]!.geometry, "ellipse");
        await callTool(session, "set_shape_hidden", { at: [{ body: true }], shapes: [first], hidden: true });
        assert.deepEqual(
            [tree(first).properties.line?.width, tree(first).properties.line?.fill, tree(first).nonVisual.hidden],
            [2, { solid: { base: { sRgb: { r: 0x1f, g: 0x4e, b: 0x79 } }, transforms: [] } }, true],
        );
        assert.deepEqual(tree(first).properties.geometry, { preset: { preset: "ellipse", adjustValues: [] } });
        assert.deepEqual(await callTool(session, "delete_shapes", { at: [{ body: true }], shapes: [second] }), {
            deleted: 1,
            version: session.frontier(),
        });
        assert.equal(drawings().length, 2);
        assert.ok(!drawings().some(({ id }) => id === second));

        for (let i = 0; i < 4; i++) await callTool(session, "undo", {});
        assert.deepEqual(await read(), was);
        assert.equal(tree(first).properties.line, null);
    });
});

test("live: a picture turned, flipped and its outline tuned, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const story = () => session.wordprocessing.model.root.body();
        const [first] = story()
            .blocks.flatMap((block) => ("paragraph" in block ? block.paragraph.spans : []))
            .flatMap((span) => ("drawing" in span ? [span.drawing.id] : []));
        const was = story();
        const on = { at: [{ body: true }] as BodyTextPath, shapes: [first!] };
        const turned = await callTool(session, "rotate_shapes", { ...on, angle: 15 });
        assert.ok("drawings" in turned);
        assert.equal(turned.drawings[0]!.rotation, 15);
        await callTool(session, "flip_shapes", { ...on, axis: "horizontal" });
        await callTool(session, "set_shape_geometry", { ...on, geometry: "roundRect" });
        const adjust = async () => {
            const answer = await callTool(session, "read_shape_properties", on);
            assert.ok("shapes" in answer);
            return answer.shapes[0]!.adjust;
        };
        // A picture's outline is its crop's, and takes adjust values as a shape's does.
        await callTool(session, "set_shape_adjust_values", { ...on, adjust: { adj: 40000 } });
        assert.deepEqual(await adjust(), { adj: 40000 });
        await callTool(session, "adjust_shape_handle", { ...on, handle: 1, to: { x: 0, y: 0 } });
        assert.deepEqual(await adjust(), { adj: 0 });
        for (let i = 0; i < 5; i++) await callTool(session, "undo", {});
        assert.deepEqual(story(), was);
    });
});

test(
    "live: a picture floated, placed, resized, cleared and locked, then put back in its line and undone",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const story = () => session.wordprocessing.model.root.body();
            const [first] = story()
                .blocks.flatMap((block) => ("paragraph" in block ? block.paragraph.spans : []))
                .flatMap((span) => ("drawing" in span ? [span.drawing.id] : []));
            const was = story();
            const on = { at: [{ body: true }] as BodyTextPath, drawings: [first!] };
            const settings = async () => {
                const answer = await callTool(session, "read_shape_properties", { at: on.at, shapes: on.drawings });
                assert.ok("shapes" in answer);
                const [shape] = answer.shapes;
                assert.ok(shape && "placement" in shape);
                const { placement, wrapDistance, locks } = shape;
                return { placement, wrapDistance, locks };
            };
            assert.equal((await settings()).placement, "inline");

            // Floated with only its wrap given, it stays where it stood on its page.
            const floated = await callTool(session, "set_drawing_placement", { ...on, placement: { wrap: "square" } });
            assert.ok("drawings" in floated);
            const [moved] = floated.drawings;
            assert.equal(moved!.placement, "floating");
            assert.equal(moved!.wrap, "square");
            const placed = (await settings()).placement;
            assert.ok(typeof placed === "object");
            assert.equal(placed.horizontal?.from, "page");
            assert.equal(placed.vertical?.from, "page");
            assert.equal(placed.wrap, "square");
            assert.equal(placed.side, "bothSides");
            assert.equal(placed.allowOverlap, true);

            // Placed against the margin, its vertical position kept.
            const centered = await callTool(session, "set_drawing_placement", {
                ...on,
                placement: { horizontal: { from: "margin", align: "center" }, side: "largest", behindText: false },
            });
            assert.ok("drawings" in centered);
            const now = (await settings()).placement;
            assert.ok(typeof now === "object");
            assert.deepEqual(now.horizontal, { from: "margin", align: "center" });
            assert.deepEqual(now.vertical, placed.vertical);
            assert.equal(now.side, "largest");

            // Resized by its width, its height following where its proportions are locked.
            const [width, height] = [moved!.width!, moved!.height!];
            const locked = ((await settings()).locks ?? []).includes("noChangeAspect");
            const resized = await callTool(session, "set_drawing_extents", { ...on, width: width / 2 });
            assert.ok("drawings" in resized);
            // The read gives a tenth of a point.
            assert.ok(Math.abs(resized.drawings[0]!.width! - width / 2) <= 0.05);
            assert.ok(Math.abs(resized.drawings[0]!.height! - (locked ? height / 2 : height)) <= 0.1);

            await callTool(session, "set_drawing_wrap_distance", { ...on, left: 12, right: 6 });
            const { wrapDistance } = await settings();
            assert.equal(wrapDistance?.left, 12);
            assert.equal(wrapDistance?.right, 6);

            await callTool(session, "set_drawing_locks", { ...on, locks: { noMove: true, noChangeAspect: !locked } });
            const { locks } = await settings();
            assert.ok(locks?.includes("noMove"));
            assert.equal(locks?.includes("noChangeAspect") ?? false, !locked);

            const back = await callTool(session, "set_drawing_placement", { ...on, placement: "inline" });
            assert.ok("drawings" in back);
            assert.equal(back.drawings[0]!.placement, "inline");

            for (let i = 0; i < 7; i++) await callTool(session, "undo", {});
            assert.deepEqual(story(), was);
        });
    },
);

test(
    "live: a picture moved through its text, floated, its anchor moved with it staying put, then undone",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const story = () => session.wordprocessing.model.root.body();
            const was = story();
            const [first] = drawingsOf(was);
            const id = first!.drawing.id;
            const on = { at: [{ body: true }] as BodyTextPath, drawings: [id] };
            const slot = () => drawingsOf(story()).find(({ drawing }) => drawing.id === id)!.offset;
            // The start of a paragraph well past the drawing's.
            const starts = blocksOf(was)
                .filter(({ block }) => "paragraph" in block)
                .map(({ start }) => start.offset)
                .filter((start) => start > first!.offset + 1);
            const [to, other] = [starts[2]!, starts[5]!];

            const moved = await callTool(session, "move_drawing", { at: on.at, drawing: id, to });
            assert.ok("drawings" in moved);
            assert.equal(moved.drawings[0]!.id, id);
            // Counted before the move, which takes its slot out from in front of `to`.
            assert.equal(slot(), to - 1);
            await assert.rejects(
                callTool(session, "move_drawing_anchor", { at: on.at, drawing: id, to: other }),
                (error: unknown) => error instanceof ToolError && error.code === "not_floating",
            );

            const floated = await callTool(session, "set_drawing_placement", {
                ...on,
                placement: { vertical: { from: "paragraph", offset: 0 }, wrap: "topAndBottom" },
            });
            assert.ok("drawings" in floated);
            const stood = floated.drawings[0]!;
            const anchored = await callTool(session, "move_drawing_anchor", { at: on.at, drawing: id, to: other });
            assert.ok("drawings" in anchored);
            const now = anchored.drawings[0]!;
            assert.equal(slot(), other - 1);
            assert.equal(now.page, stood.page);
            assert.ok(
                Math.abs(now.x! - stood.x!) <= 0.1 && Math.abs(now.y! - stood.y!) <= 0.1,
                JSON.stringify([stood, now]),
            );
            const properties = await callTool(session, "read_shape_properties", { at: on.at, shapes: [id] });
            assert.ok("shapes" in properties);
            const [shape] = properties.shapes;
            assert.ok(shape && "placement" in shape);
            const { placement } = shape;
            assert.ok(typeof placement === "object");
            assert.equal(placement.vertical?.from, "page");

            for (let i = 0; i < 3; i++) await callTool(session, "undo", {});
            assert.deepEqual(story(), was);
        });
    },
);

const GROUPED = "docx/awery_888_00008363/document.docx";

test(
    "live: shapes in a drawing's scaled group moved, placed, aligned, grouped and taken apart, each as asked, then undone",
    liveCase(GROUPED),
    async () => {
        await withCase(GROUPED, async (session) => {
            const at = [{ body: true }] as BodyTextPath;
            const story = () => session.wordprocessing.model.root.body();
            const was = story();
            const group = async () => {
                const { blocks } = await bodyRead(session);
                const found = blocks.flatMap((block) => block.drawings ?? []).find(({ kind }) => kind === "group")!;
                return { id: found.id, shapes: found.shapes! };
            };
            const { id: drawing, shapes: before } = await group();
            const box = (id: string, shapes: typeof before) => {
                const { x, y, width, height } = shapes.find((one) => one.id === id)!;
                return [x!, y!, width!, height!] as const;
            };
            const near = (a: readonly number[], b: readonly number[]) =>
                assert.ok(
                    a.every((value, i) => Math.abs(value - b[i]!) <= 0.1),
                    JSON.stringify([a, b]),
                );
            const [first, second, third] = [before[0]!.id, before[1]!.id, before[2]!.id];

            // Moved by page points, though the group's child space is scaled.
            const moved = await callTool(session, "translate_shapes", { at, shapes: [first, second], dx: 36, dy: -12 });
            assert.ok("drawings" in moved);
            assert.deepEqual(
                moved.drawings.map(({ id }) => id),
                [drawing],
            );
            for (const id of [first, second]) {
                const [x, y, width, height] = box(id, before);
                near(box(id, moved.drawings[0]!.shapes!), [x + 36, y - 12, width, height]);
            }

            // Put at a place on the page, and sized there.
            await callTool(session, "set_shape_transform", { at, shape: third, x: 100, y: 600, width: 50 });
            near(box(third, (await group()).shapes), [100, 600, 50, box(third, before)[3]]);

            const aligned = await callTool(session, "align_shapes", { at, shapes: [second, third], edge: "left" });
            assert.ok("drawings" in aligned);
            const [left] = aligned.drawings;
            assert.ok(Math.abs(box(second, left!.shapes!)[0] - box(third, left!.shapes!)[0]) <= 0.1);

            // Grouped within the drawing's group, then taken apart, each shape staying where it stood.
            const standing = (await group()).shapes;
            await callTool(session, "group_shapes", { at, shapes: [first, second] });
            const nested = (await group()).shapes.find((one) => one.kind === "group")!;
            assert.deepEqual(
                nested.shapes!.map(({ id }) => id),
                [first, second],
            );
            await callTool(session, "ungroup_shapes", { at, shapes: [nested.id] });
            const apart = (await group()).shapes;
            for (const id of [first, second]) near(box(id, apart), box(id, standing));

            const refused = async (input: object, code: string) =>
                await assert.rejects(
                    callTool(session, "translate_shapes", { at, ...input, dx: 1, dy: 1 } as never),
                    (error: unknown) => error instanceof ToolError && error.code === code,
                );
            // A drawing whole stands where the text places it, and a shape with it isn't side by side.
            await refused({ shapes: [drawing] }, "whole_drawing");
            await refused({ shapes: [first, drawing] }, "whole_drawing");

            for (let i = 0; i < 5; i++) await callTool(session, "undo", {});
            assert.deepEqual(story(), was);
        });
    },
);
