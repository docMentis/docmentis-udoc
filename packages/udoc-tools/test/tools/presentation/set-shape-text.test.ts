/**
 * `set_shape_text`: a shape's text replaced whole, short of its last
 * paragraph's end, each new paragraph in the format of the one in its place,
 * the last in the last's; a shape without text given it; the shapes that hold
 * none, and ids nothing has, refused; and, live, a text box of the demo's
 * sample presentation rewritten in its own format, and undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShapeNode, TextBlock } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { executing, group, shape, slidesSession, tableFrame } from "../../model.ts";

/** A paragraph of `text` aligned `align`, its characters and its end `size` points and its characters bold. */
function paragraph(text: string, align: string, size: number): TextBlock {
    return {
        paragraph: {
            properties: { props: [{ align }] },
            end: { mark: { properties: { props: [{ size }] } } },
            spans: text ? [{ regular: { properties: { props: [{ size }, { bold: true }] }, text } }] : [],
        },
    } as unknown as TextBlock;
}

/** A text box `id` of `blocks`. */
function textBox(id: string, ...blocks: TextBlock[]): ShapeNode {
    return {
        shape: {
            id,
            nonVisual: { name: id, placeholder: null, hidden: false },
            textBody: { story: { id: "story", blocks } },
        },
    } as unknown as ShapeNode;
}

const picture = {
    picture: { id: "photo", nonVisual: { name: "Picture 1", placeholder: null } },
} as unknown as ShapeNode;

/** A stand-in presentation whose slide `s1` holds `shapes`, which executes nothing. */
function slideOf(...shapes: ShapeNode[]) {
    return executing(slidesSession([{ id: "s1", shapes }]));
}

const alpha = paragraph("Alpha", "left", 10);
const beta = paragraph("Beta", "center", 20);
const gamma = paragraph("Gamma", "right", 30);

test("each new paragraph takes the format of the one in its place, the last the last's", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    assert.deepEqual(await callTool(session, "set_shape_text", { slide: "s1", shape: "box", text: "One\r\nTwo" }), {});
    const [first, last] = [paragraph("One", "left", 10), paragraph("Two", "right", 30)];
    assert.deepEqual(commands, [
        {
            presentation: {
                editShape: {
                    container: { slide: "s1" },
                    command: {
                        editShapeText: {
                            id: "box",
                            // `Alpha\nBeta\nGamma`, short of its last paragraph's end.
                            command: {
                                replaceText: {
                                    range: { start: { offset: 0 }, end: { offset: 16 } },
                                    fragment: { blocks: [first, last] },
                                },
                            },
                        },
                    },
                },
            },
        },
    ]);
});

test("a paragraph past those there were takes the last's format", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta));
    await callTool(session, "set_shape_text", { slide: "s1", shape: "box", text: "1\n2\n\n4" });
    const command = commands[0] as {
        presentation: { editShape: { command: { editShapeText: { command: unknown } } } };
    };
    assert.deepEqual(command.presentation.editShape.command.editShapeText.command, {
        replaceText: {
            range: { start: { offset: 0 }, end: { offset: 10 } },
            fragment: {
                blocks: [
                    paragraph("1", "left", 10),
                    paragraph("2", "center", 20),
                    paragraph("", "center", 20),
                    paragraph("4", "center", 20),
                ],
            },
        },
    });
});

test("empty text deletes it all; a shape without text gets it, and stays without for none", async () => {
    const box = slideOf(textBox("box", alpha, beta));
    await callTool(box.session, "set_shape_text", { slide: "s1", shape: "box", text: "" });
    const command = box.commands[0] as { presentation: { editShape: { command: { editShapeText: unknown } } } };
    assert.deepEqual(command.presentation.editShape.command.editShapeText, {
        id: "box",
        command: { replaceText: { range: { start: { offset: 0 }, end: { offset: 10 } }, fragment: { blocks: [] } } },
    });

    const rectangle = slideOf(shape("rect", "Rectangle 1"));
    await callTool(rectangle.session, "set_shape_text", { slide: "s1", shape: "rect", text: "" });
    assert.deepEqual(rectangle.commands, [], "no text for none");
    await callTool(rectangle.session, "set_shape_text", { slide: "s1", shape: "rect", text: "Hi" });
    const empty = { props: [] };
    assert.deepEqual(rectangle.commands, [
        {
            presentation: {
                editShape: {
                    container: { slide: "s1" },
                    command: {
                        addShapeText: {
                            id: "rect",
                            command: {
                                replaceText: {
                                    range: { start: { offset: 0 }, end: { offset: 0 } },
                                    fragment: {
                                        blocks: [
                                            {
                                                paragraph: {
                                                    properties: empty,
                                                    end: { mark: { properties: empty } },
                                                    spans: [{ regular: { properties: empty, text: "Hi" } }],
                                                },
                                            },
                                        ],
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
    ]);
});

test("a shape in a group is found; ids nothing has and shapes without text are refused", async () => {
    const { session, commands } = slideOf(
        group("g", "Group 1", textBox("inner", alpha)),
        picture,
        tableFrame("table", "Table 1", [["a"]]),
    );
    await callTool(session, "set_shape_text", { slide: "s1", shape: "inner", text: "In" });
    assert.equal(commands.length, 1);

    const refusal = async (input: { slide: string; shape: string }, code: string, message: RegExp) => {
        await assert.rejects(callTool(session, "set_shape_text", { ...input, text: "x" }), (error: unknown) => {
            assert.ok(error instanceof ToolError);
            assert.equal(error.code, code);
            assert.match(error.message, message);
            return true;
        });
    };
    await refusal({ slide: "s9", shape: "inner" }, "no_slide", /`s9`/u);
    await refusal({ slide: "s1", shape: "nothing" }, "no_shape", /no shape with the id nothing/u);
    await refusal({ slide: "s1", shape: "g" }, "no_text", /is a group/u);
    await refusal({ slide: "s1", shape: "photo" }, "no_text", /is a picture/u);
    await refusal({ slide: "s1", shape: "table" }, "no_text", /is a table, whose text is in its cells/u);
    assert.equal(commands.length, 1, "nothing refused was executed");
});

test("live: a text box rewritten in its own format, a rectangle given text, and both undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const read = async () => (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
        const slide = await read();
        const named = (name: string) => slide.shapes.find((candidate) => candidate.name === name)!;
        const [box, rectangle] = [named("TextBox 18"), named("Rounded Rectangle 14")];
        assert.equal(
            box.text,
            "Observe the first galaxies\nthat formed after the Big Bang,\nover 13.5 billion years ago",
        );
        assert.equal(rectangle.text, undefined);
        const spans = () => {
            const tree = session.presentation.model.shapeTree({ slide: slide.id }).dump()!;
            const node =
                "group" in tree.root &&
                tree.root.group.children.find((child) => "shape" in child && child.shape.id === box.id);
            assert.ok(node && "shape" in node && node.shape.textBody);
            return node.shape.textBody.story.blocks.flatMap((block) =>
                "paragraph" in block ? block.paragraph.spans : [],
            );
        };
        const [format] = spans().map((span) => ("regular" in span ? span.regular.properties : undefined));

        await callTool(session, "set_shape_text", {
            slide: slide.id,
            shape: box.id,
            text: "Light from\nthe first galaxies",
        });
        await callTool(session, "set_shape_text", { slide: slide.id, shape: rectangle.id, text: "Inside" });
        const after = await read();
        assert.equal(after.shapes.find(({ id }) => id === box.id)!.text, "Light from\nthe first galaxies");
        assert.equal(after.shapes.find(({ id }) => id === rectangle.id)!.text, "Inside");
        for (const span of spans()) assert.deepEqual("regular" in span && span.regular.properties, format);

        await callTool(session, "undo", {});
        await callTool(session, "undo", {});
        const undone = await read();
        assert.equal(undone.shapes.find(({ id }) => id === box.id)!.text, box.text);
        assert.equal(undone.shapes.find(({ id }) => id === rectangle.id)!.text, undefined);
    });
});
