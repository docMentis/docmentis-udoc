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
import type { TextBlock, TextSpan, UDocCommand } from "@docmentis/udoc-wasm";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

import { callTool } from "../../../src/call.ts";
import { blocksOf, drawingsOf } from "../../../src/text.ts";
import { ToolError } from "../../../src/error.ts";
import type { SectionTextPath } from "../../../src/tools/wordprocessing/address.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, documentSession, executing, firstSection, paragraph, shape } from "../../model.ts";

// A preset's definition is the engine's, read with no session.
initSync({ module: readFileSync(new URL(bundledWasmUrl)) });

/** A drawing `id` of `node`, in the text. */
function drawing(id: string, node: unknown): TextSpan {
    return { drawing: { id, extents: { width: 1, height: 1 }, tree: { root: node } } } as unknown as TextSpan;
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
    return executing(documentSession([[drawn, paragraph("After")]]));
}

/** The text commands each of `commands` runs on section `section0`'s text. */
function edits(commands: UDocCommand[]): unknown[] {
    return commands.map((command) => {
        const { story, command: edit } = (
            command as { wordprocessing: { editSectionText: { story: string; command: unknown } } }
        ).wordprocessing.editSectionText;
        assert.equal(story, "section0-story");
        return edit;
    });
}

/** `command`, run on the tree of the drawing at `offset`. */
function onDrawing(offset: number, command: unknown): unknown {
    return { editDrawing: { offset, command: { editShape: { command } } } };
}

const at = { at: [{ section: "section0" }] as SectionTextPath };

test("each drawing's tree takes its own command, all one step", async () => {
    const { session, commands, steps } = document();
    await callTool(session, "set_shape_hidden", { ...at, drawings: ["pic"], hidden: true });
    await callTool(session, "set_shape_fill", { ...at, drawings: ["box", "pic", "box"], fill: "background1" });
    await callTool(session, "set_shape_line", { ...at, drawings: ["pic"], color: "text1", width: 1 });
    await callTool(session, "patch_shape_text_body_properties", { ...at, drawings: ["box"], insetLeft: 0 });
    await callTool(session, "set_shape_geometry", { ...at, drawings: ["pic"], geometry: "ellipse" });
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
    await callTool(session, "rotate_shapes", { ...at, drawings: ["box", "pic"], angle: -90 });
    await callTool(session, "flip_shapes", { ...at, drawings: ["pic"], axis: "horizontal" });
    assert.deepEqual(edits(commands), [
        onDrawing(0, { rotateShapes: { ids: ["t"], angle: -Math.PI / 2 } }),
        onDrawing(1, { rotateShapes: { ids: ["p"], angle: -Math.PI / 2 } }),
        onDrawing(1, { flipShapes: { ids: ["p"], axis: "horizontal" } }),
    ]);
    assert.equal(steps.length, 2);
});

test("drawings are deleted with the text each is in, the last first, as one step", async () => {
    const { session, commands, steps } = document();
    assert.deepEqual(await callTool(session, "delete_shapes", { ...at, drawings: ["box", "pic", "box"] }), {
        deleted: 2,
        version: VERSION,
    });
    const deleted = (offset: number) => ({
        replaceText: { range: { start: { offset }, end: { offset: offset + 1 } }, fragment: { blocks: [] } },
    });
    assert.deepEqual(edits(commands), [deleted(1), deleted(0)]);
    assert.equal(steps.length, 1);
});

test("a section or a drawing there isn't, or a picture's text, is refused, naming it, and nothing is edited", async () => {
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
        callTool(session, "delete_shapes", { ...at, drawings: ["box", "x", "y"] }),
        "no_drawing",
        /^Section section0's text has no drawing with the id x, y\.$/u,
    );
    await refused(
        callTool(session, "set_shape_hidden", { at: [{ section: "section9" }], drawings: ["box"], hidden: true }),
        "no_section",
        /section9/u,
    );
    await refused(
        callTool(session, "patch_shape_text_body_properties", { ...at, drawings: ["box", "pic"], wrap: true }),
        "no_text",
        /^Drawing pic is a picture, which has no text\.$/u,
    );
    assert.deepEqual(commands, []);
});

test("live: a picture outlined, cropped to an ellipse and hidden, another deleted, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const read = async () => await firstSection(session);
        const was = await read();
        const { section } = was;
        const drawings = () =>
            session.wordprocessing.model.root
                .section(section)
                .story()!
                .blocks.flatMap((block) => ("paragraph" in block ? block.paragraph.spans : []))
                .flatMap((span) => ("drawing" in span ? [span.drawing] : []));
        const tree = (id: string) => {
            const { root } = drawings().find((one) => one.id === id)!.tree;
            assert.ok("picture" in root);
            return root.picture;
        };
        const [first, second] = drawings().map(({ id }) => id) as [string, string];

        await callTool(session, "set_shape_line", {
            at: [{ section }],
            drawings: [first],
            color: "#1F4E79",
            width: 2,
        });
        await callTool(session, "set_shape_geometry", { at: [{ section }], drawings: [first], geometry: "ellipse" });
        const properties = await callTool(session, "read_shape_properties", { at: [{ section }], drawings: [first] });
        assert.ok("drawings" in properties);
        assert.equal(properties.drawings[0]!.geometry, "ellipse");
        await callTool(session, "set_shape_hidden", { at: [{ section }], drawings: [first], hidden: true });
        assert.deepEqual(
            [tree(first).properties.line?.width, tree(first).properties.line?.fill, tree(first).nonVisual.hidden],
            [2, { solid: { base: { sRgb: { r: 0x1f, g: 0x4e, b: 0x79 } }, transforms: [] } }, true],
        );
        assert.deepEqual(tree(first).properties.geometry, { preset: { preset: "ellipse", adjustValues: [] } });
        assert.deepEqual(await callTool(session, "delete_shapes", { at: [{ section }], drawings: [second] }), {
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
        const { section } = await firstSection(session);
        const story = () => session.wordprocessing.model.root.section(section).story()!;
        const [first] = story()
            .blocks.flatMap((block) => ("paragraph" in block ? block.paragraph.spans : []))
            .flatMap((span) => ("drawing" in span ? [span.drawing.id] : []));
        const was = story();
        const on = { at: [{ section }] as SectionTextPath, drawings: [first!] };
        const turned = await callTool(session, "rotate_shapes", { ...on, angle: 15 });
        assert.ok("drawings" in turned);
        assert.equal(turned.drawings[0]!.rotation, 15);
        await callTool(session, "flip_shapes", { ...on, axis: "horizontal" });
        await callTool(session, "set_shape_geometry", { ...on, geometry: "roundRect" });
        const adjust = async () => {
            const answer = await callTool(session, "read_shape_properties", on);
            assert.ok("drawings" in answer);
            return answer.drawings[0]!.adjust;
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
            const { section } = await firstSection(session);
            const story = () => session.wordprocessing.model.root.section(section).story()!;
            const [first] = story()
                .blocks.flatMap((block) => ("paragraph" in block ? block.paragraph.spans : []))
                .flatMap((span) => ("drawing" in span ? [span.drawing.id] : []));
            const was = story();
            const on = { at: [{ section }] as SectionTextPath, drawings: [first!] };
            const settings = async () => {
                const answer = await callTool(session, "read_shape_properties", on);
                assert.ok("drawings" in answer);
                const { placement, wrapDistance, locks } = answer.drawings[0]!;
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
            const { section } = await firstSection(session);
            const story = () => session.wordprocessing.model.root.section(section).story()!;
            const was = story();
            const [first] = drawingsOf(was);
            const id = first!.drawing.id;
            const on = { at: [{ section }] as SectionTextPath, drawings: [id] };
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
            const properties = await callTool(session, "read_shape_properties", on);
            assert.ok("drawings" in properties);
            const placement = properties.drawings[0]!.placement;
            assert.ok(typeof placement === "object");
            assert.equal(placement.vertical?.from, "page");

            for (let i = 0; i < 3; i++) await callTool(session, "undo", {});
            assert.deepEqual(story(), was);
        });
    },
);
