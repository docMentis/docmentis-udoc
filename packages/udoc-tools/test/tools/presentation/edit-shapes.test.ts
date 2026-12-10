/**
 * The shape tools in a presentation, each the engine's shape command it's
 * named for, run on shapes on a slide: deleted and hidden, of each shape
 * once, a group's shapes found too; filled; outlined, each shape's own line
 * kept but for what's given; their text set in them; a shape the slide
 * hasn't refused before anything is edited; and, live, shapes of the demo's
 * sample presentation hidden, shown, filled, outlined and deleted, then
 * undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { PaintLine, UDocCommand } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, editOnly, executing, group, shape, slidesSession } from "../../model.ts";

/** A line 2 points wide in the theme's first accent, the rest left to the shape's style. */
const LINE: PaintLine = {
    width: 2,
    cap: "round",
    compound: null,
    align: null,
    fill: { solid: { base: { scheme: "accent1" }, transforms: [] } },
    dash: null,
    join: null,
    headEnd: null,
    tailEnd: null,
};

/** A stand-in slide `s1` of a title with a line of its own and a group of two, which executes nothing. */
function slideOf() {
    const shapes = [
        shape("t", "Title 1", { text: ["Hello"], line: LINE }),
        group("g", "Group 1", shape("a", "A", { line: null }), shape("b", "B")),
    ];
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

/** `call`'s rejection, as an error of `code` whose message matches `message`. */
async function refused(call: Promise<unknown>, code: string, message: RegExp): Promise<void> {
    await assert.rejects(call, (error: unknown) => {
        assert.ok(error instanceof ToolError || error instanceof UDocError, String(error));
        assert.equal(error.code, code);
        assert.match(error.message, message);
        return true;
    });
}

test("each asks for its one edit, of each shape once, a group's shapes too", async () => {
    const { session, commands, steps } = slideOf();
    assert.deepEqual(await callTool(session, "delete_shapes", { at: [{ slide: "s1" }], shapes: ["a", "t", "a"] }), {
        deleted: 2,
        version: VERSION,
    });
    assert.deepEqual(
        editOnly(await callTool(session, "set_shapes_hidden", { at: [{ slide: "s1" }], shapes: ["g"], hidden: true })),
        { version: VERSION },
    );
    await callTool(session, "set_shapes_hidden", { at: [{ slide: "s1" }], shapes: ["b"], hidden: false });
    assert.deepEqual(
        editOnly(
            await callTool(session, "set_shapes_fill", { at: [{ slide: "s1" }], shapes: ["t", "b"], fill: "#FF8000" }),
        ),
        { version: VERSION },
    );
    await callTool(session, "set_shapes_fill", { at: [{ slide: "s1" }], shapes: ["t"], fill: "none" });
    await callTool(session, "set_shapes_fill", { at: [{ slide: "s1" }], shapes: ["t"], fill: "accent2" });
    assert.deepEqual(edits(commands), [
        [{ slide: "s1" }, { deleteShapes: { ids: ["a", "t"] } }],
        [{ slide: "s1" }, { setShapeHidden: { ids: ["g"], hidden: true } }],
        [{ slide: "s1" }, { setShapeHidden: { ids: ["b"], hidden: false } }],
        [
            { slide: "s1" },
            {
                setShapeFill: {
                    ids: ["t", "b"],
                    fill: { solid: { base: { sRgb: { r: 255, g: 128, b: 0 } }, transforms: [] } },
                },
            },
        ],
        [{ slide: "s1" }, { setShapeFill: { ids: ["t"], fill: "none" } }],
        [
            { slide: "s1" },
            { setShapeFill: { ids: ["t"], fill: { solid: { base: { scheme: "accent2" }, transforms: [] } } } },
        ],
    ]);
    assert.equal(steps.length, 6);
});

test("a line takes what's given over each shape's own, the rest of it kept, all one step", async () => {
    const { session, commands, steps } = slideOf();
    await callTool(session, "patch_shapes_line", { at: [{ slide: "s1" }], shapes: ["t", "a"], width: 4, dash: "dash" });
    await callTool(session, "patch_shapes_line", { at: [{ slide: "s1" }], shapes: ["t"], color: "none" });
    const none = { cap: null, compound: null, align: null, join: null, headEnd: null, tailEnd: null };
    assert.deepEqual(edits(commands), [
        [{ slide: "s1" }, { setShapeLine: { ids: ["t"], line: { ...LINE, width: 4, dash: { preset: "dash" } } } }],
        // A shape with no line of its own takes what's given, its style the rest.
        [
            { slide: "s1" },
            { setShapeLine: { ids: ["a"], line: { ...none, width: 4, fill: null, dash: { preset: "dash" } } } },
        ],
        [{ slide: "s1" }, { setShapeLine: { ids: ["t"], line: { ...LINE, fill: "none" } } }],
    ]);
    assert.equal(steps.length, 2);
});

test("how text sits in a shape is patched, by the engine's names for each", async () => {
    const { session, commands } = slideOf();
    await callTool(session, "patch_shapes_text_body_properties", {
        at: [{ slide: "s1" }],
        shapes: ["t"],
        anchor: "middle",
        insetLeft: 0,
        insetRight: 0,
        insetTop: 3.6,
        insetBottom: 3.6,
        wrap: false,
        autofit: "shrinkText",
    });
    await callTool(session, "patch_shapes_text_body_properties", {
        at: [{ slide: "s1" }],
        shapes: ["t"],
        autofit: "resizeShape",
    });
    assert.deepEqual(edits(commands), [
        [
            { slide: "s1" },
            {
                patchShapeTextBodyProperties: {
                    ids: ["t"],
                    properties: {
                        anchor: "center",
                        insetLeft: 0,
                        insetRight: 0,
                        insetTop: 3.6,
                        insetBottom: 3.6,
                        wrap: "none",
                        autoFit: { normal: { fontScale: null, lineSpaceReduction: null } },
                    },
                },
            },
        ],
        [{ slide: "s1" }, { patchShapeTextBodyProperties: { ids: ["t"], properties: { autoFit: "shape" } } }],
    ]);
});

test("a shape or a slide there isn't, or nothing to set, is refused, naming it, and nothing is edited", async () => {
    const { session, commands } = slideOf();
    await refused(
        callTool(session, "delete_shapes", { at: [{ slide: "s1" }], shapes: ["t", "x", "y"] }),
        "no_shape",
        /id x, y\.$/u,
    );
    await refused(
        callTool(session, "set_shapes_hidden", { at: [{ slide: "s1" }], shapes: ["x"], hidden: true }),
        "no_shape",
        /x/u,
    );
    await refused(callTool(session, "delete_shapes", { at: [{ slide: "s9" }], shapes: ["t"] }), "no_slide", /`s9`/u);
    await refused(
        callTool(session, "set_shapes_fill", { at: [{ slide: "s1" }], shapes: ["t"], fill: "red" }),
        "invalidRequest",
        /`#RRGGBB` or a theme's/u,
    );
    await refused(
        callTool(session, "patch_shapes_line", { at: [{ slide: "s1" }], shapes: ["t"] }),
        "invalidRequest",
        /at least one of `color`, `width` and `dash`/u,
    );
    await refused(
        callTool(session, "patch_shapes_text_body_properties", {
            at: [{ slide: "s1" }],
            shapes: ["t", "g"],
            wrap: true,
        }),
        "no_text",
        /^Shape g is a group, which has no text/u,
    );
    assert.deepEqual(commands, []);
});

test("live: shapes hidden, shown, filled, outlined and deleted, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const shapes = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
        const slide = await shapes();
        const named = (name: string) => slide.shapes.find((one) => one.name === name)!.id;
        const [title, star] = [named("TextBox 12"), named("Oval 1")];
        const hidden = async (id: string) => (await shapes()).shapes.find((one) => one.id === id)?.hidden;
        const tree = () => session.presentation.model.shapeTree({ slide: slide.id }).dump()!;
        const node = (id: string) => {
            const root = tree().root;
            const found =
                "group" in root && root.group.children.find((child) => "shape" in child && child.shape.id === id);
            assert.ok(found && "shape" in found);
            return found.shape;
        };
        const was = tree();

        await callTool(session, "set_shapes_hidden", { at: [{ slide: slide.id }], shapes: [title], hidden: true });
        assert.equal(await hidden(title), true);
        await callTool(session, "set_shapes_hidden", { at: [{ slide: slide.id }], shapes: [title], hidden: false });
        assert.equal(await hidden(title), undefined);

        await callTool(session, "set_shapes_fill", { at: [{ slide: slide.id }], shapes: [star], fill: "accent2" });
        await callTool(session, "patch_shapes_line", {
            at: [{ slide: slide.id }],
            shapes: [star],
            color: "#FF0000",
            width: 6,
        });
        await callTool(session, "patch_shapes_text_body_properties", {
            at: [{ slide: slide.id }],
            shapes: [title],
            anchor: "bottom",
            autofit: "shrinkText",
        });
        assert.deepEqual(node(star).properties.fill, { solid: { base: { scheme: "accent2" }, transforms: [] } });
        assert.deepEqual(
            [node(star).properties.line?.width, node(star).properties.line?.fill],
            [6, { solid: { base: { sRgb: { r: 255, g: 0, b: 0 } }, transforms: [] } }],
        );
        assert.equal(node(title).textBody?.properties.anchor, "bottom");

        await callTool(session, "delete_shapes", { at: [{ slide: slide.id }], shapes: [title, star] });
        const after = (await shapes()).shapes.map(({ id }) => id);
        assert.equal(after.length, slide.shapes.length - 2);
        assert.ok(!after.includes(title) && !after.includes(star));

        for (let i = 0; i < 6; i++) await callTool(session, "undo", {});
        assert.deepEqual(tree(), was);
    });
});
