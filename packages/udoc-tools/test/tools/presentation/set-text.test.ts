/**
 * `set_text` in a presentation: a shape's text replaced whole, short of its
 * last paragraph's end, each new paragraph in the format of the one in its
 * place, the last in the last's; a shape without text given it; part of a
 * text, by its range or its quote, in the format where it starts, a quote
 * moved since found again; a table cell's text and a shape's in the speaker
 * notes; the shapes that hold none, ids nothing has and ranges that aren't
 * there refused; and, live, a text box of the demo's sample presentation
 * rewritten in its own format, a phrase in it and a table cell's text, and
 * undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShapeNode, TextBlock } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import type { SlideAddress } from "../../../src/tools/presentation/address.ts";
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
    assert.deepEqual(await callTool(session, "set_text", { slide: "s1", shape: "box", text: "One\r\nTwo" }), {
        start: { offset: 0 },
        end: { offset: 7 },
    });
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
    await callTool(session, "set_text", { slide: "s1", shape: "box", text: "1\n2\n\n4" });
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
    await callTool(box.session, "set_text", { slide: "s1", shape: "box", text: "" });
    const command = box.commands[0] as { presentation: { editShape: { command: { editShapeText: unknown } } } };
    assert.deepEqual(command.presentation.editShape.command.editShapeText, {
        id: "box",
        command: { replaceText: { range: { start: { offset: 0 }, end: { offset: 10 } }, fragment: { blocks: [] } } },
    });

    const rectangle = slideOf(shape("rect", "Rectangle 1"));
    await callTool(rectangle.session, "set_text", { slide: "s1", shape: "rect", text: "" });
    assert.deepEqual(rectangle.commands, [], "no text for none");
    await callTool(rectangle.session, "set_text", { slide: "s1", shape: "rect", text: "Hi" });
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

/** The text command each of `commands` runs on a shape's text, a cell's or the notes'. */
function textCommands(commands: unknown[]): unknown[] {
    return commands.map((command) => {
        const shape = (command as { presentation: { editShape: { command: Record<string, unknown> } } }).presentation
            .editShape.command;
        const edit = (shape["editShapeText"] ?? shape["editShapeTable"]) as { command: unknown };
        const inner = edit.command as { editCellText?: { command: unknown } };
        return inner.editCellText ? inner.editCellText.command : edit.command;
    });
}

test("part of a text, by its range or its quote, takes the format where it starts", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    // `Alpha\nBeta\nGamma`: Beta runs from 6 to 10.
    const quoted = await callTool(session, "set_text", { slide: "s1", shape: "box", quote: "Beta", text: "Better" });
    assert.deepEqual(quoted, { start: { offset: 6 }, end: { offset: 12 } });
    const ranged = await callTool(session, "set_text", {
        slide: "s1",
        shape: "box",
        start: { offset: 11 },
        end: { offset: 13 },
        text: "Two\nlines",
    });
    assert.deepEqual(ranged, { start: { offset: 11 }, end: { offset: 20 } });
    assert.deepEqual(textCommands(commands), [
        {
            replaceText: {
                range: { start: { offset: 6 }, end: { offset: 10 } },
                fragment: { blocks: [paragraph("Better", "center", 20)] },
            },
        },
        {
            replaceText: {
                range: { start: { offset: 11 }, end: { offset: 13 } },
                fragment: { blocks: [paragraph("Two", "right", 30), paragraph("lines", "right", 30)] },
            },
        },
    ]);
});

test("a quote in its range narrows it; one moved since is found again where it's said once", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    await callTool(session, "set_text", {
        slide: "s1",
        shape: "box",
        start: { offset: 0 },
        end: { offset: 16 },
        quote: "amm",
        text: "",
    });
    // Others typed above it: Beta's no longer between 0 and 5, and is found where it is.
    await callTool(session, "set_text", {
        slide: "s1",
        shape: "box",
        start: { offset: 0 },
        end: { offset: 5 },
        quote: "Beta",
        text: "B",
    });
    assert.deepEqual(
        textCommands(commands).map((command) => (command as { replaceText: { range: unknown } }).replaceText.range),
        [
            { start: { offset: 12 }, end: { offset: 15 } },
            { start: { offset: 6 }, end: { offset: 10 } },
        ],
    );
});

test("ranges that aren't in the text, and quotes it doesn't say once there, are refused", async () => {
    const { session, commands } = slideOf(textBox("box", alpha, beta, gamma));
    const refusal = async (given: object, code: string, message: RegExp) => {
        await assert.rejects(
            callTool(session, "set_text", { slide: "s1", shape: "box", ...given, text: "x" }),
            (error: unknown) => {
                assert.ok(error instanceof ToolError);
                assert.equal(error.code, code);
                assert.match(error.message, message);
                return true;
            },
        );
    };
    await refusal({ start: { offset: 12 }, end: { offset: 5 } }, "bad_range", /runs from 0 to 17: 12 to 5/u);
    await refusal({ end: { offset: 99 } }, "bad_range", /0 to 99 isn't in it/u);
    await refusal({ quote: "a" }, "ambiguous", /says `a` 4 times\. Give `start` and `end`/u);
    await refusal({ start: { offset: 6 }, end: { offset: 16 }, quote: "a" }, "ambiguous", /3 times between 6/u);
    await refusal({ quote: "Delta" }, "no_match", /doesn't say `Delta`, as written/u);
    await refusal(
        { start: { offset: 0 }, end: { offset: 5 }, quote: "Delta" },
        "stale",
        /between 0 and 5 or anywhere else: it has changed/u,
    );
    await refusal(
        { start: { offset: 0 }, end: { offset: 5 }, quote: "m" },
        "stale",
        /says it 2 times elsewhere: it has changed/u,
    );
    assert.deepEqual(commands, [], "nothing refused was executed");
});

test("a table cell's text, and a shape's in the speaker notes", async () => {
    const { session, commands } = executing(
        slidesSession([
            {
                id: "s1",
                shapes: [
                    tableFrame("table", "Table 1", [
                        ["a", "b"],
                        ["c", "Delta"],
                    ]),
                ],
                notes: [textBox("notes", alpha)],
            },
        ]),
    );
    const cell = await callTool(session, "set_text", {
        slide: "s1",
        shape: "table",
        row: 2,
        column: 2,
        quote: "elt",
        text: "ELT",
    });
    assert.deepEqual(cell, { start: { offset: 1 }, end: { offset: 4 } });
    await callTool(session, "set_text", { slide: "s1", notes: true, shape: "notes", text: "Say this" });
    const [table, notes] = commands as [
        { presentation: { editShape: { container: unknown; command: { editShapeTable: unknown } } } },
        { presentation: { editShape: { container: unknown; command: { editShapeText: { id: string } } } } },
    ];
    assert.deepEqual(table.presentation.editShape.container, { slide: "s1" });
    const { editShapeTable } = table.presentation.editShape.command as {
        editShapeTable: {
            id: string;
            command: {
                editCellText: {
                    cell: unknown;
                    command: { replaceText: { range: unknown; fragment: { blocks: TextBlock[] } } };
                };
            };
        };
    };
    assert.equal(editShapeTable.id, "table");
    const { cell: ref, command } = editShapeTable.command.editCellText;
    assert.deepEqual(ref, { row: "r1", column: "c1" });
    assert.deepEqual(command.replaceText.range, { start: { offset: 1 }, end: { offset: 4 } });
    assert.deepEqual(
        command.replaceText.fragment.blocks.map((block) =>
            "paragraph" in block ? block.paragraph.spans.map((span) => "regular" in span && span.regular.text) : [],
        ),
        [["ELT"]],
    );
    assert.deepEqual(notes.presentation.editShape.container, { notes: "s1" });
    assert.equal(notes.presentation.editShape.command.editShapeText.id, "notes");
});

test("a shape in a group is found; ids nothing has and shapes without text are refused", async () => {
    const { session, commands } = slideOf(
        group("g", "Group 1", textBox("inner", alpha)),
        picture,
        tableFrame("table", "Table 1", [["a"]]),
    );
    await callTool(session, "set_text", { slide: "s1", shape: "inner", text: "In" });
    assert.equal(commands.length, 1);

    const refusal = async (input: SlideAddress, code: string, message: RegExp) => {
        await assert.rejects(callTool(session, "set_text", { ...input, text: "x" }), (error: unknown) => {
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
    await refusal({ slide: "s1", shape: "inner", row: 1, column: 1 }, "no_table", /isn't a table/u);
    await refusal({ slide: "s1", shape: "table", row: 1 }, "no_cell", /both its `row` and its `column`/u);
    await refusal({ slide: "s1", shape: "table", row: 2, column: 1 }, "no_cell", /has 1 row: no row 2/u);
    await refusal({ slide: "s1", notes: true, shape: "inner" }, "no_shape", /speaker notes have no shape/u);
    assert.equal(commands.length, 1, "nothing refused was executed");
});

test(
    "live: a text box rewritten in its own format, a phrase in it, a rectangle given text, all undone",
    live,
    async () => {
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

            await callTool(session, "set_text", {
                slide: slide.id,
                shape: box.id,
                text: "Light from\nthe first galaxies",
            });
            // A phrase, at the address find_text gives it.
            const { matches } = await callTool(session, "find_text", { query: "the first galaxies" });
            const match = matches.find((candidate) => "shape" in candidate && candidate.shape === box.id);
            assert.ok(match && "start" in match);
            assert.deepEqual([match.start, match.end], [{ offset: 11 }, { offset: 29 }]);
            const phrase = await callTool(session, "set_text", {
                slide: slide.id,
                shape: box.id,
                start: match.start,
                end: match.end,
                quote: "first",
                text: "earliest",
            });
            assert.deepEqual(phrase, { start: { offset: 15 }, end: { offset: 23 } });
            await callTool(session, "set_text", { slide: slide.id, shape: rectangle.id, text: "Inside" });
            const after = await read();
            assert.equal(after.shapes.find(({ id }) => id === box.id)!.text, "Light from\nthe earliest galaxies");
            assert.equal(after.shapes.find(({ id }) => id === rectangle.id)!.text, "Inside");
            for (const span of spans()) assert.deepEqual("regular" in span && span.regular.properties, format);

            await callTool(session, "undo", {});
            await callTool(session, "undo", {});
            await callTool(session, "undo", {});
            const undone = await read();
            assert.equal(undone.shapes.find(({ id }) => id === box.id)!.text, box.text);
            assert.equal(undone.shapes.find(({ id }) => id === rectangle.id)!.text, undefined);
        });
    },
);
