/**
 * The tools that put a shape on top of a slide's shapes, as one step:
 * `insert_text_box` a text box as a paste of its text makes one, a paragraph
 * per line, its box as given, its height guessed at its width where not; `insert_shape` a preset across the box given,
 * styled from the theme as PowerPoint styles a shape it inserts, its text a
 * centred paragraph per line; `insert_line` a connector from one point to
 * another, flipped to run that way, straight unless told, with its
 * arrowheads. A preset there isn't, a line given as a shape and a shape given
 * as a line are refused before anything is edited; and, live, each inserted
 * in the demo's sample presentation, read back, then undone.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { initSync } from "@docmentis/udoc-wasm";
import type { Shape, ShapeConnector, ShapeNode, UDocCommand } from "@docmentis/udoc-wasm";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { bodyStory } from "../../../src/text.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, executing, said, shape, slidesSession } from "../../model.ts";

// The tools check a preset against the engine's definitions.
initSync({ module: readFileSync(new URL(bundledWasmUrl)) });

/**
 * Stand-in slide `s1` holding a text box, 960 × 540 as the deck gives no
 * size, which takes the shapes inserted on it.
 */
function insertingOn() {
    const shapes = [shape("box", "TextBox 1", { text: ["Hi"] })];
    const { session, commands, steps } = executing(slidesSession([{ id: "s1", shapes }]), (command) => {
        const edit = (command as { presentation: { editShape: { command: object } } }).presentation.editShape.command;
        if ("insertShapes" in edit) {
            shapes.push(...(edit as { insertShapes: { nodes: ShapeNode[] } }).insertShapes.nodes);
        }
        return undefined;
    });
    return { session, commands, steps };
}

/** The node `command` put on slide `s1`, on top of the `under` shapes there. */
function insertedBy(command: UDocCommand | undefined, under = 1): ShapeNode {
    const { container, command: edit } = (
        command as {
            presentation: {
                editShape: {
                    container: unknown;
                    command: { insertShapes: { parent: unknown; index: number; nodes: ShapeNode[] } };
                };
            };
        }
    ).presentation.editShape;
    assert.deepEqual(container, { slide: "s1" });
    assert.deepEqual([edit.insertShapes.parent, edit.insertShapes.index], [null, under]);
    assert.equal(edit.insertShapes.nodes.length, 1);
    return edit.insertShapes.nodes[0]!;
}

/** The shape `node` is. */
function shapeOf(node: ShapeNode): Shape {
    assert.ok("shape" in node);
    return node.shape;
}

/** The connector `node` is. */
function connectorOf(node: ShapeNode): ShapeConnector {
    assert.ok("connector" in node);
    return node.connector;
}

const ACCENT1 = { base: { scheme: "accent1" }, transforms: [] };

test("a text box is a paste's, a paragraph a line, on top of a slide's shapes, its box as told", async () => {
    const { session, commands, steps } = insertingOn();
    const { shape: box, version } = await callTool(session, "insert_text_box", {
        at: [{ slide: "s1" }],
        text: "First\r\n\nThird",
        y: 40,
        height: 90,
    });
    assert.equal(steps.length, 1);
    // A rectangle with no fill or outline, wrapping its text and saying it fits it: where a paste puts one
    // across, two thirds of the slide wide, and where told down. Its text unformatted, so the deck's defaults
    // set it, an empty line an empty paragraph, each ending with its mark.
    const empty = { props: [] };
    const paragraph = (text: string) => ({
        paragraph: {
            properties: empty,
            spans: text ? [{ regular: { properties: empty, text } }] : [],
            end: { mark: { properties: empty } },
        },
    });
    assert.deepEqual(insertedBy(commands[0]), {
        shape: {
            id: "id1",
            nonVisual: { name: "TextBox", description: null, title: null, hidden: false, placeholder: null },
            properties: {
                transform: {
                    offset: { x: 160, y: 40 },
                    extents: { width: 640, height: 90 },
                    rotation: 0,
                    flipH: false,
                    flipV: false,
                },
                geometry: { preset: { preset: "rect", adjustValues: [] } },
                fill: null,
                line: null,
                effects: null,
                scene3d: null,
                shape3d: null,
            },
            style: null,
            textBody: {
                properties: { wrap: "square", autoFit: "shape" },
                content: { story: { id: "id2", blocks: [paragraph("First"), paragraph(""), paragraph("Third")] } },
            },
            textTransform: null,
            diagramPoint: null,
        },
    });
    assert.equal((box as { id: string }).id, "id1");
    assert.equal(version, VERSION);
});

test("a text box not given a height is as tall as its text likely runs at its width, centred down the slide", async () => {
    const { session, commands } = insertingOn();
    // 300 wide less its insets: a short line fits one line, 18 points at 1.2, and 100 characters run to four.
    await callTool(session, "insert_text_box", { at: [{ slide: "s1" }], text: "Hello", width: 300 });
    await callTool(session, "insert_text_box", { at: [{ slide: "s1" }], text: "x".repeat(100), width: 300 });
    const [short, long] = [insertedBy(commands[0]), insertedBy(commands[1], 2)].map(
        (node) => shapeOf(node).properties.transform,
    );
    assert.equal(short?.extents?.width, 300);
    assert.ok(Math.abs(short!.extents!.height - (21.6 + 7.2)) < 1e-9);
    assert.equal(short?.offset?.x, 330);
    assert.ok(Math.abs(short!.offset!.y - (540 - 28.8) / 2) < 1e-9);
    assert.ok(Math.abs(long!.extents!.height - (4 * 21.6 + 7.2)) < 1e-9);
});

test("a shape spans the box given, styled from the theme, its text a centred paragraph a line", async () => {
    const { session, commands, steps } = insertingOn();
    const { shape: placed } = await callTool(session, "insert_shape", {
        at: [{ slide: "s1" }],
        geometry: "roundRect",
        x: 100,
        y: 50,
        width: 200,
        height: 80,
        text: "Step 1\nPlan",
    });
    assert.equal(steps.length, 1);
    const inserted = shapeOf(insertedBy(commands[0]));
    assert.equal(inserted.id, "id1");
    assert.equal(inserted.nonVisual.name, "roundRect");
    assert.deepEqual(inserted.properties.transform, {
        offset: { x: 100, y: 50 },
        extents: { width: 200, height: 80 },
        rotation: 0,
        flipH: false,
        flipV: false,
    });
    assert.deepEqual(inserted.properties.geometry, { preset: { preset: "roundRect", adjustValues: [] } });
    assert.equal(inserted.properties.fill, null);
    assert.equal(inserted.properties.line, null);
    assert.deepEqual(inserted.style, {
        lineRef: { index: 2, color: { base: { scheme: "accent1" }, transforms: [{ shade: 0.15 }] } },
        fillRef: { index: 1, color: ACCENT1 },
        effectRef: { index: 0, color: ACCENT1 },
        fontRef: { index: "minor", color: { base: { scheme: "light1" }, transforms: [] } },
    });
    assert.equal(inserted.textBody?.properties.anchor, "center");
    const story = bodyStory(inserted.textBody);
    assert.equal(story?.id, "id2");
    const centred = { props: [{ align: "center" }] };
    assert.deepEqual(story?.blocks, [
        { paragraph: { properties: centred, spans: [{ regular: { properties: { props: [] }, text: "Step 1" } }] } },
        { paragraph: { properties: centred, spans: [{ regular: { properties: { props: [] }, text: "Plan" } }] } },
    ]);
    assert.equal((placed as { id: string }).id, "id1");
});

test("an arc, a bracket or a brace is styled as a line is, and with no text holds an empty paragraph", async () => {
    const { session, commands } = insertingOn();
    await callTool(session, "insert_shape", {
        at: [{ slide: "s1" }],
        geometry: "bracketPair",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
    });
    const bracket = shapeOf(insertedBy(commands[0]));
    assert.deepEqual([bracket.style?.lineRef.index, bracket.style?.fillRef.index], [1, 0]);
    assert.deepEqual(bracket.style?.fontRef.color, { base: { scheme: "text1" }, transforms: [] });
    assert.deepEqual(bodyStory(bracket.textBody)?.blocks, [
        { paragraph: { properties: { props: [{ align: "center" }] }, spans: [] } },
    ]);
});

test("a line runs from one point to the other, straight unless told, arrowed as asked", async () => {
    const { session, commands } = insertingOn();
    await callTool(session, "insert_line", { at: [{ slide: "s1" }], from: { x: 300, y: 40 }, to: { x: 100, y: 90 } });
    await callTool(session, "insert_line", {
        at: [{ slide: "s1" }],
        from: { x: 10, y: 70 },
        to: { x: 30, y: 20 },
        arrows: "end",
    });
    await callTool(session, "insert_line", {
        at: [{ slide: "s1" }],
        from: { x: 10, y: 20 },
        to: { x: 30, y: 40 },
        geometry: "bentConnector3",
        arrows: "both",
    });
    // Each on top of the one before.
    const [line, arrow, elbow] = commands.map((command, i) => connectorOf(insertedBy(command, 1 + i)));
    // PowerPoint's straight line, flipped across to run right to left.
    assert.deepEqual(line!.properties.geometry, { preset: { preset: "line", adjustValues: [] } });
    assert.deepEqual(line!.properties.transform, {
        offset: { x: 100, y: 40 },
        extents: { width: 200, height: 50 },
        rotation: 0,
        flipH: true,
        flipV: false,
    });
    assert.equal(line!.properties.line, null);
    assert.deepEqual(line!.style?.lineRef, { index: 1, color: ACCENT1 });
    assert.equal(line!.startConnection, null);
    // Its arrow PowerPoint's straight connector, flipped up, its head at the end alone.
    assert.deepEqual(arrow!.properties.geometry, { preset: { preset: "straightConnector1", adjustValues: [] } });
    assert.equal(arrow!.properties.transform?.flipV, true);
    const head = { kind: "triangle", width: null, length: null };
    assert.deepEqual([arrow!.properties.line?.headEnd, arrow!.properties.line?.tailEnd], [null, head]);
    assert.equal(arrow!.properties.line?.fill, null, "its color the style's");
    assert.deepEqual(elbow!.properties.geometry, { preset: { preset: "bentConnector3", adjustValues: [] } });
    assert.deepEqual([elbow!.properties.line?.headEnd, elbow!.properties.line?.tailEnd], [head, head]);
});

test("a preset there isn't, a line as a shape, a shape as a line and a slide there isn't are refused", async () => {
    const { session, commands } = insertingOn();
    const refused = async (call: Promise<unknown>, code: string, says: string) =>
        assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError, String(error));
            assert.equal(error.code, code);
            assert.match(error.message, new RegExp(says, "u"));
            return true;
        });
    const slide: [{ slide: string }] = [{ slide: "s1" }];
    const box = { x: 0, y: 0, width: 10, height: 10 };
    const ends = { from: { x: 0, y: 0 }, to: { x: 10, y: 10 } };
    await refused(callTool(session, "insert_shape", { at: slide, geometry: "blob", ...box }), "no_preset", "`blob`");
    await refused(
        callTool(session, "insert_shape", { at: slide, geometry: "line", ...box }),
        "no_preset",
        "insert_line",
    );
    await refused(
        callTool(session, "insert_line", { at: slide, geometry: "rect", ...ends }),
        "no_preset",
        "insert_shape",
    );
    await refused(callTool(session, "insert_text_box", { at: [{ slide: "s9" }], text: "Hi" }), "no_slide", "s9");
    await refused(
        callTool(session, "insert_shape", { at: [{ slide: "s9" }], geometry: "rect", ...box }),
        "no_slide",
        "s9",
    );
    assert.deepEqual(commands, []);
});

test("live: a text box, a shape and a line inserted on a slide, each one step, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = session.presentation.model.root.slideIds()[1]!;
        const { width: slideWidth } = session.presentation.model.root.slideSize()!;
        const read = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!.shapes;
        const was = await read();
        type Read = {
            id: string;
            name: string;
            kind: string;
            x: number;
            y: number;
            width: number;
            height: number;
            text?: { blocks: object[] };
        };

        const inserted = await callTool(session, "insert_text_box", {
            at: [{ slide }],
            text: "Launched 2021\nL2 orbit",
        });
        const box = inserted.shape as unknown as Read;
        assert.deepEqual([box.kind, box.name], ["shape", "TextBox"]);
        assert.equal(said(box.text!), "Launched 2021\nL2 orbit");
        // Two thirds of the slide's width, centred across it, as a paste puts one.
        assert.ok(Math.abs(box.width - (slideWidth * 2) / 3) < 0.01, String(box.width));
        assert.ok(Math.abs(box.x - (slideWidth - box.width) / 2) < 0.01, String(box.x));
        assert.equal(inserted.version, session.frontier());

        const told = (
            await callTool(session, "insert_text_box", {
                at: [{ slide }],
                text: "Note",
                x: 20,
                y: 30,
                width: 150,
                height: 40,
            })
        ).shape as unknown as Read;
        assert.deepEqual([told.x, told.y, told.width, told.height], [20, 30, 150, 40]);

        const step = (
            await callTool(session, "insert_shape", {
                at: [{ slide }],
                geometry: "roundRect",
                x: 60,
                y: 300,
                width: 180,
                height: 70,
                text: "Step 1",
            })
        ).shape as unknown as Read;
        assert.deepEqual(
            [step.kind, step.name, step.x, step.y, step.width, step.height],
            ["shape", "roundRect", 60, 300, 180, 70],
        );
        assert.equal(said(step.text!), "Step 1");

        const arrow = (
            await callTool(session, "insert_line", {
                at: [{ slide }],
                from: { x: 240, y: 335 },
                to: { x: 400, y: 335 },
                arrows: "end",
            })
        ).shape as unknown as Read;
        assert.deepEqual([arrow.kind, arrow.name, arrow.x, arrow.width], ["connector", "straightConnector1", 240, 160]);

        const shapes = await read();
        assert.deepEqual(
            shapes.slice(-4).map(({ id }) => id),
            [box.id, told.id, step.id, arrow.id],
        );
        for (let i = 0; i < 4; i++) await callTool(session, "undo", {});
        assert.deepEqual(await read(), was);
    });
});
