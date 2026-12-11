/**
 * `read_text_properties` and `read_shape_properties` in a presentation: a
 * text's paragraphs and runs, and shapes, each property in effect as laid
 * out, by the patch tools' names and in their vocabulary, a theme's color by
 * name or as it shows, an outline's adjust values its own over its preset's
 * defaults, with those set on it; a run cut where what's in effect
 * or what's set changes, and one the layout gives twice given once; a range
 * of a text; a notes page, not laid out, with what's set alone; and, live,
 * a patch read back and cleared.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { initSync } from "@docmentis/udoc-wasm";
import type {
    ResolvedCharacterProperties,
    ResolvedParagraphProperties,
    ResolvedShapeProperties,
    ShapeNode,
    TextSpan,
} from "@docmentis/udoc-wasm";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

import { callTool } from "../../../src/call.ts";
import type { ParagraphPropertiesRead } from "../../../src/read-properties.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, shape, slidesSession, story } from "../../model.ts";

// A preset's definition is the engine's, read with no session.
initSync({ module: readFileSync(new URL(bundledWasmUrl)) });

/** A run's character properties in effect: 18-point Calibri in the theme's `text1`, but for `over`. */
function run(over: object = {}): ResolvedCharacterProperties {
    return {
        bold: false,
        italic: false,
        underline: null,
        strikethrough: "none",
        size: 18,
        fonts: { latin: "Calibri" },
        fill: { solid: { base: { scheme: "text1" }, transforms: [] } },
        highlight: null,
        caps: "none",
        baselineAlign: "baseline",
        letterSpacing: 0,
        hyperlink: null,
        ...over,
    } as unknown as ResolvedCharacterProperties;
}

/** A paragraph's properties in effect: left-aligned, single-spaced, 6 points after, no list, but for `over`. */
function paragraph(over: object = {}): ResolvedParagraphProperties {
    return {
        align: "left",
        numbering: null,
        level: 0,
        indentLeft: 0,
        indentRight: 0,
        indentFirstLine: 0,
        spacingBefore: 0,
        spacingAfter: 6,
        lineSpacing: { percent: 1 },
        keepWithNext: false,
        keepLinesTogether: false,
        pageBreakBefore: false,
        ...over,
    } as unknown as ResolvedParagraphProperties;
}

/** A run of `text` that sets `props` of its own. */
function regular(text: string, ...props: object[]): TextSpan {
    return { regular: { properties: { props }, text } } as unknown as TextSpan;
}

/** Shape `id`, a title, its text `paragraphs`, each with the paragraph properties it sets of its own. */
function titled(id: string, ...paragraphs: [TextSpan[], object[]][]): ShapeNode {
    const node = shape(id, "Title 1", { placeholder: "title", text: paragraphs.map(([spans]) => spans) }) as {
        shape: { textBody: { content: { story: ReturnType<typeof story> } } };
    };
    const { blocks } = node.shape.textBody.content.story;
    blocks.forEach((block, index) => {
        (block as { paragraph: { properties: object } }).paragraph.properties = { props: paragraphs[index]![1] };
    });
    return node as unknown as ShapeNode;
}

/** A deck of one slide, `a`, whose title says `Revenue grew` then `12%`, laid out; and its notes, not laid out. */
function deck() {
    return slidesSession([
        {
            id: "a",
            shapes: [
                titled(
                    "title",
                    [[regular("Revenue ", { bold: true }, { kerning: 12 }), regular("grew")], [{ align: "center" }]],
                    [[regular("12%")], []],
                ),
            ],
            notes: [titled("body", [[regular("Pause.", { italic: true })], []])],
            texts: {
                title: {
                    height: 40,
                    room: 50,
                    paragraphs: { 0: paragraph({ align: "center" }), 13: paragraph() },
                    runs: [
                        [{ start: 0, end: 8 }, run({ bold: true })],
                        [{ start: 8, end: 12 }, run()],
                        // A run the layout breaks across lines, given once for each.
                        [{ start: 8, end: 12 }, run()],
                        [
                            { start: 13, end: 16 },
                            run({ fill: { solid: { base: { scheme: "accent1" }, transforms: [{ lumMod: 75 }] } } }),
                        ],
                    ],
                },
            },
        },
    ]);
}

/** The properties in effect a run of `text` has by default, in the patch tools' vocabulary. */
const DEFAULTS = {
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    size: 18,
    font: "Calibri",
    color: "text1",
    caps: false,
    smallCaps: false,
    baseline: "baseline",
    letterSpacing: 0,
};

test("a text's paragraphs and runs come with each property in effect, and those set on them", async () => {
    const session = deck();
    const read = await callTool(session, "read_text_properties", { at: [{ slide: "a" }, { shape: "title" }] });
    assert.deepEqual(read, {
        text: {
            at: [{ slide: "a" }, { shape: "title" }],
            blocks: [
                {
                    kind: "paragraph",
                    start: { offset: 0 },
                    end: { offset: 12 },
                    align: "center",
                    list: "none",
                    level: 1,
                    indentLeft: 0,
                    indentRight: 0,
                    indentFirstLine: 0,
                    spaceBefore: 0,
                    spaceAfter: 6,
                    lineSpacing: 1,
                    set: ["align"],
                    runs: [
                        // Set bold, and a kerning no patch takes.
                        {
                            start: { offset: 0 },
                            end: { offset: 8 },
                            text: "Revenue ",
                            ...DEFAULTS,
                            bold: true,
                            set: ["bold"],
                        },
                        { start: { offset: 8 }, end: { offset: 12 }, text: "grew", ...DEFAULTS, set: [] },
                    ],
                },
                {
                    kind: "paragraph",
                    start: { offset: 13 },
                    end: { offset: 16 },
                    align: "left",
                    list: "none",
                    level: 1,
                    indentLeft: 0,
                    indentRight: 0,
                    indentFirstLine: 0,
                    spaceBefore: 0,
                    spaceAfter: 6,
                    lineSpacing: 1,
                    set: [],
                    runs: [
                        // A theme's color shaded reads as the color it shows.
                        {
                            start: { offset: 13 },
                            end: { offset: 16 },
                            text: "12%",
                            ...DEFAULTS,
                            color: "#ABCDEF",
                            set: [],
                        },
                    ],
                },
            ],
        },
        version: VERSION,
    });
});

test("a range reads the paragraphs it touches, and a quote the one it's in", async () => {
    const session = deck();
    const at = [{ slide: "a" }, { shape: "title" }] as const;
    const starts = async (range: object) =>
        (await callTool(session, "read_text_properties", { at: [...at], ...range })).text.blocks.map(
            (block) => (block as { start: { offset: number } }).start.offset,
        );
    assert.deepEqual(await starts({ quote: "12%" }), [13]);
    assert.deepEqual(await starts({ start: { offset: 3 }, end: { offset: 5 } }), [0]);
    assert.deepEqual(await starts({ start: { offset: 3 } }), [0, 13]);
    await assert.rejects(callTool(session, "read_text_properties", { at: [...at], start: { offset: 99 } }), {
        code: "bad_range",
    });
});

test("a notes page's text, which isn't laid out, comes with what's set on it alone", async () => {
    const read = await callTool(deck(), "read_text_properties", { at: [{ notes: "a" }, { shape: "body" }] });
    assert.deepEqual(read.text.blocks, [
        {
            kind: "paragraph",
            start: { offset: 0 },
            end: { offset: 6 },
            set: [],
            runs: [{ start: { offset: 0 }, end: { offset: 6 }, text: "Pause.", set: ["italic"] }],
        },
    ]);
});

/** A rounded rectangle that fills itself and sets where its text sits, its outline its placeholder's. */
const BOX = {
    shape: {
        id: "box",
        nonVisual: { name: "Rounded Rectangle 2", placeholder: null, hidden: false },
        properties: {
            geometry: { preset: { preset: "roundRect", adjustValues: [] } },
            fill: { solid: { base: { sRgb: { r: 255, g: 0, b: 0 } }, transforms: [] } },
        },
        textBody: { properties: { anchor: "center" }, content: { story: story("Go") } },
    },
} as unknown as ShapeNode;

/** The box's properties in effect, as laid out: its outline a dashed line in the theme's `accent2`. */
const BOX_RESOLVED = {
    geometry: { preset: { preset: "roundRect", adjustValues: [] } },
    fill: { solid: { base: { sRgb: { r: 255, g: 0, b: 0 } }, transforms: [] } },
    line: { fill: { solid: { base: { scheme: "accent2" }, transforms: [] } }, width: 1.5, dash: { preset: "dash" } },
} as unknown as ResolvedShapeProperties;

/** An arrow whose shaft is thinner than its preset's, and a custom outline with an adjust value, a guide computed. */
const [ARROW, FREE] = [
    { preset: { preset: "rightArrow", adjustValues: [{ name: "adj1", formula: "val 30000" }] } },
    {
        custom: {
            adjustValues: [
                { name: "adj", formula: "val 5000" },
                { name: "half", formula: "*/ adj 1 2" },
            ],
        },
    },
].map((geometry, i) => ({
    node: {
        shape: {
            id: ["arrow", "free"][i],
            nonVisual: { name: ["Right Arrow 4", "Freeform 5"][i], placeholder: null, hidden: false },
            properties: { geometry, fill: null, line: null },
            textBody: null,
        },
    } as unknown as ShapeNode,
    resolved: { geometry, fill: "none", line: null } as unknown as ResolvedShapeProperties,
}));

test("shapes come with their fill, line, text body and outline in effect, and those set on them", async () => {
    const session = slidesSession([
        {
            id: "a",
            shapes: [BOX, shape("oval", "Oval 3"), ARROW!.node, FREE!.node],
            resolved: { box: BOX_RESOLVED, arrow: ARROW!.resolved, free: FREE!.resolved },
            texts: {
                box: {
                    height: 10,
                    room: 20,
                    body: { anchor: "center", insetLeft: 10, wrap: "square", autoFit: "shape" },
                },
            },
        },
    ]);
    const read = await callTool(session, "read_shape_properties", {
        at: [{ slide: "a" }],
        shapes: ["box", "oval", "box", "arrow", "free"],
    });
    assert.deepEqual(read, {
        shapes: [
            {
                id: "box",
                name: "Rounded Rectangle 2",
                kind: "shape",
                geometry: "roundRect",
                // Its preset's default, as it sets none of its own.
                adjust: { adj: 16667 },
                fill: "#FF0000",
                line: { color: "accent2", width: 1.5, dash: "dash" },
                textBody: {
                    anchor: "middle",
                    insetLeft: 10,
                    insetRight: 7.2,
                    insetTop: 3.6,
                    insetBottom: 3.6,
                    wrap: true,
                    autofit: "resizeShape",
                },
                set: ["geometry", "fill", "anchor"],
            },
            // One the layout gives nothing for comes with what's set alone.
            { id: "oval", name: "Oval 3", kind: "shape", set: [] },
            {
                id: "arrow",
                name: "Right Arrow 4",
                kind: "shape",
                geometry: "rightArrow",
                adjust: { adj1: 30000, adj2: 50000 },
                fill: "none",
                line: "none",
                set: ["geometry", "adjust"],
            },
            {
                id: "free",
                name: "Freeform 5",
                kind: "shape",
                geometry: "custom",
                adjust: { adj: 5000 },
                fill: "none",
                line: "none",
                set: ["geometry", "adjust"],
            },
        ],
        version: VERSION,
    });
    await assert.rejects(callTool(session, "read_shape_properties", { at: [{ slide: "a" }], shapes: ["gone"] }), {
        code: "no_shape",
    });
});

test(
    "live: a slide's text and shape read back what the patches set, and what they inherit once cleared",
    live,
    async () => {
        await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
            const slide = (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
            const shape = slide.shapes.find((one) => one.text)!;
            const at = shape.text!.at;
            const runs = async () => {
                const { blocks } = (await callTool(session, "read_text_properties", { at })).text;
                // A slide's text is paragraphs.
                return (blocks as ParagraphPropertiesRead[])[0]!.runs.map(({ text, size, color, set }) => ({
                    text,
                    size,
                    color,
                    set,
                }));
            };
            await callTool(session, "patch_character_properties", { at, color: "accent2", size: 20 });
            assert.deepEqual(await runs(), [
                { text: "MISSION OVERVIEW", size: 20, color: "accent2", set: ["bold", "size", "font", "color"] },
            ]);
            await callTool(session, "clear_character_properties", { at, properties: ["color", "size"] });
            assert.deepEqual(await runs(), [
                { text: "MISSION OVERVIEW", size: 18, color: "text1", set: ["bold", "font"] },
            ]);

            const shapes = { at: [{ slide: slide.id }] as [{ slide: string }], shapes: [shape.id] };
            await callTool(session, "set_shapes_fill", { ...shapes, fill: "accent1" });
            await callTool(session, "patch_shapes_line", { ...shapes, color: "#FF0000", width: 2, dash: "dash" });
            const answer = await callTool(session, "read_shape_properties", shapes);
            assert.ok("shapes" in answer);
            const [read] = answer.shapes;
            assert.equal(read!.fill, "accent1");
            assert.deepEqual(read!.line, { color: "#FF0000", width: 2, dash: "dash" });
            assert.ok(read!.set.includes("fill") && read!.set.includes("line"));
        });
    },
);
