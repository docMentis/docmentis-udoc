/**
 * `read_slides` in a presentation: each slide's shapes back to front, by what
 * they are and what they say, a group's within it, and its speaker notes,
 * each text with where it is;
 * where each stands on the slide as laid out, turned or mirrored, and none
 * on a slide that fails to lay out; how a shape's text fits its box, and each
 * paragraph's level, label and lines, a table cell's as a shape's; the shapes
 * its layout and master show
 * beneath its own; the slides of a range; read once the fonts and pictures
 * they ask for have arrived, saying which stood in for others, and failing
 * past the time limit; stopping short at its size limit, saying where to go
 * on; and, live, the demo's sample presentation's.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Affine, PaintFill, Rect, ShapeNode } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { parseSource } from "../../../src/source.ts";
import { bodyStory } from "../../../src/text.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, group, shape, slidesSession, tableFrame, textRead } from "../../model.ts";

/** A picture, a video where `media` says so, with `alt` as its alternative text. */
function picture(id: string, name: string, alt: string | null, media = false): ShapeNode {
    return {
        picture: { id, nonVisual: { name, placeholder: null, description: alt, ...(media ? { media: {} } : {}) } },
    } as unknown as ShapeNode;
}

/** A graphic frame holding `graphic`, something other than a table. */
function frame(id: string, name: string, graphic: object): ShapeNode {
    return { graphicFrame: { id, nonVisual: { name, placeholder: null }, graphic } } as unknown as ShapeNode;
}

test("a slide's shapes are told back to front, by what they are and what they say, and its notes", async () => {
    const session = slidesSession([
        {
            id: "a",
            shapes: [
                shape("title", "Title 1", { placeholder: "title", text: ["Q3 Results"] }),
                shape("empty", "Text Placeholder 2", { placeholder: "body", text: [" "] }),
                shape("oval", "Oval 3"),
                shape("note", "TextBox 4", { text: ["Draft", "not final"], hidden: true }),
                picture("photo", "Picture 5", " A rocket on its pad "),
                picture("clip", "Video 6", null, true),
                tableFrame("table", "Table 7", [
                    ["Quarter", "Revenue"],
                    ["Q3", " "],
                ]),
                frame("chart", "Chart 8", { chart: "0-1" }),
                frame("smart", "Diagram 9", { diagram: {} }),
                group("group", "Group 10", shape("label", "TextBox 11", { text: ["Up 4%"] })),
            ],
            notes: [
                shape("image", "Slide Image Placeholder 1", { placeholder: "slideImage" }),
                shape("body", "Notes Placeholder 2", { placeholder: "body", text: ["Speak slowly.", ""] }),
                shape("number", "Slide Number Placeholder 3", { placeholder: "slideNumber", text: ["1"] }),
            ],
        },
    ]);
    // Each text is the path to it and its paragraphs, each where it is: its story, which the test's all call
    // `story`, and its slide.
    const on = (step: object, texts: string[]) => textRead([{ slide: "a" }, step], texts, "&slide=1");
    const cell = (row: number, column: number, text: string) => on({ table: "table", row, column }, [text]);
    assert.deepEqual(await callTool(session, "read_slides", {}), {
        slides: [
            {
                n: 1,
                id: "a",
                layout: "Title and Content",
                shapes: [
                    {
                        id: "title",
                        name: "Title 1",
                        kind: "shape",
                        placeholder: "title",
                        text: on({ shape: "title" }, ["Q3 Results"]),
                    },
                    { id: "empty", name: "Text Placeholder 2", kind: "shape", placeholder: "body" },
                    { id: "oval", name: "Oval 3", kind: "shape" },
                    {
                        id: "note",
                        name: "TextBox 4",
                        kind: "shape",
                        hidden: true,
                        text: on({ shape: "note" }, ["Draft", "not final"]),
                    },
                    { id: "photo", name: "Picture 5", kind: "picture", alt: "A rocket on its pad" },
                    { id: "clip", name: "Video 6", kind: "media" },
                    {
                        id: "table",
                        name: "Table 7",
                        kind: "table",
                        // Each cell, one that says nothing too, a text with its path.
                        cells: [
                            [cell(1, 1, "Quarter"), cell(1, 2, "Revenue")],
                            [cell(2, 1, "Q3"), cell(2, 2, " ")],
                        ],
                    },
                    { id: "chart", name: "Chart 8", kind: "chart" },
                    { id: "smart", name: "Diagram 9", kind: "diagram" },
                    {
                        id: "group",
                        name: "Group 10",
                        kind: "group",
                        shapes: [
                            { id: "label", name: "TextBox 11", kind: "shape", text: on({ shape: "label" }, ["Up 4%"]) },
                        ],
                    },
                ],
                notes: [textRead([{ notes: "a" }, { shape: "body" }], ["Speak slowly.", ""], "&slide=1&notes=true")],
            },
        ],
        version: VERSION,
    });
});

test("notes in more than one placeholder are each a text of their own", async () => {
    const session = slidesSession([
        {
            id: "a",
            notes: [
                shape("one", "Notes Placeholder 1", { placeholder: "body", text: ["Speak slowly."] }),
                shape("two", "Notes Placeholder 2", { placeholder: "body", text: ["Then pause."] }),
                shape("three", "Notes Placeholder 3", { placeholder: "body", text: [" "] }),
            ],
        },
    ]);
    const [slide] = (await callTool(session, "read_slides", {})).slides;
    const where = "&slide=1&notes=true";
    assert.deepEqual(slide?.notes, [
        textRead([{ notes: "a" }, { shape: "one" }], ["Speak slowly."], where),
        textRead([{ notes: "a" }, { shape: "two" }], ["Then pause."], where),
    ]);
});

/**
 * Where the layout puts a shape `width` by `height` at (`x`, `y`), turned
 * `degrees` clockwise about its center, `mirrored` left to right: as a
 * presentation places it, its box in its own space and the transform onto the
 * slide.
 */
function placed(x: number, y: number, width: number, height: number, degrees = 0, mirrored = false): [Rect, Affine] {
    const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
    const m = mirrored ? -1 : 1;
    const [cx, cy] = [x + width / 2, y + height / 2];
    return [
        { x0: 0, y0: 0, x1: width, y1: height },
        {
            scaleX: m * cos,
            skewY: m * sin,
            skewX: -sin,
            scaleY: cos,
            translateX: cx - (m * cos * width) / 2 + (sin * height) / 2,
            translateY: cy - (m * sin * width) / 2 - (cos * height) / 2,
        },
    ];
}

test("each shape stands where the slide's layout puts it, in points, turned clockwise about its center", async () => {
    const session = slidesSession(
        [
            {
                id: "a",
                shapes: [
                    shape("title", "Title 1", { placeholder: "title" }),
                    shape("turned", "Rectangle 2"),
                    shape("tilted", "Diamond 3"),
                    shape("mirrored", "Arrow 4"),
                    shape("both", "Arrow 5"),
                    shape("line", "Straight Connector 6"),
                    shape("note", "TextBox 7", { hidden: true }),
                    group("group", "Group 8", shape("label", "TextBox 9")),
                ],
                placements: {
                    title: placed(36, 20, 648, 60),
                    turned: placed(10, 20, 100, 50, 90),
                    tilted: placed(0, 0, 100, 100, 45.04),
                    mirrored: placed(100, 100, 40, 20, 0, true),
                    both: placed(100, 200, 40, 20, 30, true),
                    line: placed(50, 300, 200.04, 0),
                    group: placed(400, 200, 100, 50),
                    label: placed(410, 210, 80, 30),
                },
            },
            {
                id: "b",
                shapes: [shape("title", "Title 1", { placeholder: "title", text: ["Unlaid"] })],
                placements: { title: placed(36, 20, 648, 60) },
                unlaid: true,
            },
        ],
        { size: { width: 720, height: 405 } },
    );
    const read = await callTool(session, "read_slides", {});
    assert.deepEqual(read.slideSize, { width: 720, height: 405 });
    const box = ({
        id,
        x,
        y,
        width,
        height,
        rotation,
        shapes,
    }: (typeof read.slides)[number]["shapes"][number]): object => ({
        id,
        ...(x !== undefined ? { x, y, width, height } : {}),
        ...(rotation !== undefined ? { rotation } : {}),
        ...(shapes ? { shapes: shapes.map(box) } : {}),
    });
    assert.deepEqual(read.slides[0]!.shapes.map(box), [
        { id: "title", x: 36, y: 20, width: 648, height: 60 },
        { id: "turned", x: 10, y: 20, width: 100, height: 50, rotation: 90 },
        { id: "tilted", x: 0, y: 0, width: 100, height: 100, rotation: 45 },
        { id: "mirrored", x: 100, y: 100, width: 40, height: 20 },
        { id: "both", x: 100, y: 200, width: 40, height: 20, rotation: 30 },
        { id: "line", x: 50, y: 300, width: 200, height: 0 },
        { id: "note" },
        {
            id: "group",
            x: 400,
            y: 200,
            width: 100,
            height: 50,
            shapes: [{ id: "label", x: 410, y: 210, width: 80, height: 30 }],
        },
    ]);
    // A slide that fails to lay out still reads, without positions.
    assert.deepEqual(read.slides[1]!.shapes.map(box), [{ id: "title" }]);
    assert.equal(read.slides[1]!.shapes[0]!.text?.blocks[0]?.text, "Unlaid");
});

/** `node`, a shape whose text has a paragraph `index`, with that paragraph at list level `level`, 0 the outermost. */
function leveled(node: ShapeNode, index: number, level: number): ShapeNode {
    const blocks = ("shape" in node ? bodyStory(node.shape.textBody)?.blocks : undefined) ?? [];
    const block = blocks[index]!;
    if ("paragraph" in block) block.paragraph.properties.props.push({ level });
    return node;
}

test("a shape's text says how it fits its box, and each paragraph its level, and its label and lines as laid out", async () => {
    const session = slidesSession([
        {
            id: "a",
            shapes: [
                leveled(
                    shape("body", "Content Placeholder 2", {
                        placeholder: "body",
                        text: ["Revenue grew in every region", "Asia", "", "Costs fell"],
                    }),
                    1,
                    1,
                ),
                shape("box", "TextBox 3", { text: ["Draft"] }),
                shape("unlaid", "TextBox 4", { text: ["Not laid out"] }),
            ],
            texts: {
                body: {
                    height: 120.04,
                    room: 100,
                    fontScale: 0.925,
                    lineSpaceReduction: 0.2,
                    labels: [
                        [0, "•"],
                        [29, "– "],
                    ],
                    lines: { 0: [0, 1], 29: [2], 34: [3], 35: [4] },
                },
                box: { height: 14.4, room: null },
            },
        },
    ]);
    const on = (id: string, texts: string[]) => textRead([{ slide: "a" }, { shape: id }], texts, "&slide=1");
    const [body, box, unlaid] = (await callTool(session, "read_slides", {})).slides[0]!.shapes;
    const { at, blocks } = on("body", ["Revenue grew in every region", "Asia", "", "Costs fell"]);
    const [revenue, asia, empty, costs] = blocks as object[];
    assert.deepEqual(body!.text, {
        at,
        // Shrunk to fit, but still taller than its box.
        fit: { height: 120, room: 100, fontScale: 0.925, lineSpacingReduction: 0.2 },
        blocks: [
            // Each paragraph's bullet as it shows, trimmed, and its lines where it takes more than one.
            { ...revenue, label: "•", lines: 2 },
            { ...asia, level: 2, label: "–" },
            empty,
            costs,
        ],
    });
    // A text in a box that grows to fit it has no room to tell.
    assert.deepEqual(box!.text, { ...on("box", ["Draft"]), fit: { height: 14.4 } });
    // One the layout gives nothing of reads as written.
    assert.deepEqual(unlaid!.text, on("unlaid", ["Not laid out"]));
});

test("a table's cell's text shows its level, bullet and lines as laid out, as a shape's text does", async () => {
    const session = slidesSession([
        {
            id: "a",
            shapes: [tableFrame("table", "Table 1", [["Risks", "Owner"]])],
            cells: { "r0/c0": { height: 30, room: null, labels: [[0, "• "]], levels: { 0: 1 }, lines: { 0: [0, 1] } } },
        },
    ]);
    const [grid] = (await callTool(session, "read_slides", {})).slides[0]!.shapes;
    const cell = (column: number, text: string) =>
        textRead([{ slide: "a" }, { table: "table", row: 1, column }], [text], "&slide=1", "story");
    const [risks] = cell(1, "Risks").blocks as object[];
    // A cell has no box of its own, so no fit; its paragraphs show as a shape's do.
    assert.deepEqual(grid!.cells?.[0]?.[0], {
        ...cell(1, "Risks"),
        blocks: [{ ...risks, level: 2, label: "•", lines: 2 }],
    });
    assert.deepEqual(grid!.cells?.[0]?.[1], cell(2, "Owner"));
});

test("the shapes a slide's layout and master show beneath its own come first, each from where it is", async () => {
    const session = slidesSession([
        {
            id: "a",
            shapes: [shape("title", "Title 1", { placeholder: "title", text: ["Q3 Results"] })],
            placements: { title: placed(36, 20, 648, 60) },
            beneath: { logo: placed(650, 10, 60, 30), band: placed(0, 380, 720, 25) },
        },
        // One that fails to lay out shows none.
        { id: "b", beneath: { logo: placed(650, 10, 60, 30) }, unlaid: true },
    ]);
    const [a, b] = (await callTool(session, "read_slides", {})).slides;
    assert.deepEqual(
        a!.shapes.map(({ id, name, kind, from, x, y, width, height }) => ({
            id,
            name,
            kind,
            from,
            x,
            y,
            width,
            height,
        })),
        [
            { id: "logo", name: "Logo 2", kind: "shape", from: "master", x: 650, y: 10, width: 60, height: 30 },
            { id: "band", name: "Rectangle 6", kind: "shape", from: "layout", x: 0, y: 380, width: 720, height: 25 },
            { id: "title", name: "Title 1", kind: "shape", from: undefined, x: 36, y: 20, width: 648, height: 60 },
        ],
    );
    assert.deepEqual(b!.shapes, []);
});

test("a range reads its slides alone, a hidden one and one on an unnamed layout told as such", async () => {
    const session = slidesSession([
        { id: "a" },
        { id: "b", hidden: true },
        { id: "c", layout: "unnamed" },
        { id: "d" },
    ]);
    const read = async (input: { from?: number; to?: number }) =>
        (await callTool(session, "read_slides", input)).slides.map(({ n, id, layout, hidden }) => ({
            n,
            id,
            ...(layout !== undefined ? { layout } : {}),
            ...(hidden ? { hidden } : {}),
        }));
    assert.deepEqual(await read({ from: 2, to: 3 }), [
        { n: 2, id: "b", layout: "Title and Content", hidden: true },
        { n: 3, id: "c" },
    ]);
    assert.deepEqual(
        (await read({ from: 4, to: 9 })).map(({ n }) => n),
        [4],
    );
    assert.deepEqual(await read({ from: 5 }), []);
});

test("each slide's background is read as set_slide_background takes it, a picture as its kind", async () => {
    const solid: PaintFill = { solid: { base: { scheme: "accent1" }, transforms: [] } };
    const pattern: PaintFill = {
        pattern: {
            preset: "smallGrid",
            foreground: { base: { scheme: "text1" }, transforms: [] },
            // A theme's color tinted reads as the color it shows.
            background: { base: { scheme: "background1" }, transforms: [{ lumMod: 50_000 }] },
        },
    };
    const picture = { blip: { blip: { embed: "i1" }, sourceRect: null, mode: { stretch: null } } };
    const session = slidesSession([
        { id: "a", background: solid },
        { id: "b", background: pattern },
        { id: "c", background: picture as unknown as PaintFill },
        { id: "d" },
    ]);
    const { slides } = await callTool(session, "read_slides", {});
    assert.deepEqual(
        slides.map(({ background }) => background),
        ["accent1", { pattern: { pattern: "smallGrid", color: "text1", background: "#ABCDEF" } }, "picture", undefined],
    );
});

test("reading stops short at its size limit, saying where to go on, but always gives a slide", async () => {
    const big = (id: string, characters: number) => ({
        id,
        shapes: [shape("box", "TextBox 1", { text: ["x".repeat(characters)] })],
    });
    const session = slidesSession([big("a", 25_000), big("b", 25_000), big("c", 25_000), big("d", 100_000)]);
    const first = await callTool(session, "read_slides", {});
    assert.deepEqual(
        first.slides.map(({ n }) => n),
        [1, 2],
    );
    assert.equal(first.next, 3);
    const rest = await callTool(session, "read_slides", { from: 4 });
    assert.deepEqual(
        rest.slides.map(({ n }) => n),
        [4],
    );
    assert.equal(rest.next, undefined);
});

test("the slides are read once each font they ask for has arrived, laid out again against it", async () => {
    let laid = 0;
    const session = slidesSession([{ id: "a" }, { id: "b" }], {
        onLayout: () => laid++,
        standIns: [{ family: "Brand Sans", with: "Arial", sameMetrics: false }],
    });
    // The fonts the first layout ordered arrive; the second orders none.
    const arrivals = [true, false];
    const settle = async () => arrivals.shift()!;
    const read = await callTool(session, "read_slides", {}, { settle });
    // Each slide laid out, then each again once the fonts arrived.
    assert.equal(laid, 4);
    assert.deepEqual(
        read.slides.map(({ n }) => n),
        [1, 2],
    );
    assert.deepEqual(read.substitutions, [{ font: "Brand Sans", with: "Arial", sameMetrics: false }]);
    // Every font here, none are said.
    assert.equal((await callTool(slidesSession([{ id: "a" }]), "read_slides", {})).substitutions, undefined);
});

test("fonts still on their way past the time limit fail the read", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const session = slidesSession([{ id: "a" }]);
    const settle = (signal: AbortSignal) =>
        new Promise<boolean>((resolve) => signal.addEventListener("abort", () => resolve(false)));
    const call = callTool(session, "read_slides", {}, { settle });
    await Promise.resolve();
    t.mock.timers.tick(30_000);
    await assert.rejects(call, { code: "layout_not_ready", message: /still waiting, after 30 seconds/ });
});

test("live: the sample presentation read whole, and a slide of it alone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        // Read whole, a read at a time, each going on where the one before stopped short.
        const first = await callTool(session, "read_slides", {});
        const whole = { slideSize: first.slideSize, slides: [...first.slides] };
        for (let { next } = first; next !== undefined; ) {
            const more = await callTool(session, "read_slides", { from: next });
            whole.slides.push(...more.slides);
            ({ next } = more);
        }
        assert.deepEqual(
            whole.slides.map(({ n }) => n),
            [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        );
        const second = await callTool(session, "read_slides", { from: 2, to: 2 });
        assert.deepEqual(second.slides, [whole.slides[1]]);
        const said = (shape: (typeof whole.slides)[number]["shapes"][number]) =>
            shape.text?.blocks.map(({ text }) => text).join("\n");
        const texts = second.slides[0]!.shapes.flatMap((shape) => said(shape) ?? []);
        assert.ok(texts.includes("MISSION OVERVIEW"), JSON.stringify(texts));
        // Each paragraph is where its story, its range and its slide are, as find_text finds it.
        const title = second.slides[0]!.shapes.find((shape) => said(shape) === "MISSION OVERVIEW")!;
        assert.deepEqual(title.text!.at, [{ slide: second.slides[0]!.id }, { shape: title.id }]);
        const [paragraph] = title.text!.blocks;
        const story = parseSource(paragraph!.source)?.story;
        assert.deepEqual(parseSource(paragraph!.source), { story, start: 0, end: 16, slide: 2 });
        const found = await callTool(session, "find_text", { query: "MISSION OVERVIEW" });
        assert.ok(found.matches.some((match) => "source" in match && parseSource(match.source)?.story === story));
        // Each text of a shape says how it fits its box, and a paragraph that wraps how many lines it takes.
        assert.deepEqual(title.text!.fit, { height: 13.2, room: 21.6 });
        const overview = second.slides[0]!.shapes.find((shape) => said(shape)?.startsWith("The James Webb"))!;
        assert.equal(overview.text!.blocks[0]!.lines, 4);
        for (const slide of whole.slides) {
            for (const shape of slide.shapes)
                assert.ok(!shape.text || shape.text.fit!.height > 0, JSON.stringify(shape));
        }

        // Every shape that shows stands where its own transform puts it, or,
        // a placeholder without one, where its slide layout's does.
        const { slideSize } = whole;
        assert.ok(slideSize, "the sample gives its slide size");
        const tree = session.presentation.model.shapeTree({ slide: second.slides[0]!.id }).dump()!;
        const top = "group" in tree.root ? tree.root.group.children : [];
        const transforms = new Map(
            top.flatMap((node) => {
                const own = "shape" in node ? node.shape : "picture" in node ? node.picture : undefined;
                const transform = own?.properties.transform;
                return own && transform?.offset && transform.extents ? [[own.id, transform] as const] : [];
            }),
        );
        let placed = 0;
        for (const slide of whole.slides) {
            for (const shape of slide.shapes) {
                if (shape.hidden) continue;
                assert.ok(shape.width !== undefined, `${shape.name} on slide ${slide.n} has a box`);
                assert.ok(shape.x! < slideSize.width && shape.y! < slideSize.height, JSON.stringify(shape));
            }
        }
        for (const shape of second.slides[0]!.shapes) {
            const transform = transforms.get(shape.id);
            if (!transform || shape.kind === "group") continue;
            const near = (a: number | undefined, b: number) => assert.ok(Math.abs(a! - b) <= 0.05, `${a} ≠ ${b}`);
            near(shape.x, transform.offset!.x);
            near(shape.y, transform.offset!.y);
            near(shape.width, transform.extents!.width);
            near(shape.height, transform.extents!.height);
            placed++;
        }
        assert.ok(placed > 0, "slide 2 has a shape with its own transform");
    });
});
