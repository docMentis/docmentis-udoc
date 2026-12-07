import type { ParagraphStyleSummary, TextDrawing, TextParagraph, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { anyShape, kindOf, SHAPE_KINDS, type ShapeKind } from "../../shapes.ts";
import { tableText } from "../../table.ts";
import { drawingsIn, type FlowBlock, readText, flowOf, paragraphText } from "../../text.ts";
import { defineTool } from "../../tool.ts";

/** The most characters of blocks one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** A picture or a shape in the text, as read. */
interface DrawingRead {
    id: string;
    name: string;
    kind: ShapeKind;
    width: number;
    height: number;
    text?: string;
    alt?: string;
}

/** A block of the body, as read: a paragraph, or a table. */
interface BlockRead {
    n: number;
    kind: "paragraph" | "table";
    style?: string;
    text?: string;
    table?: string[][];
    drawings?: DrawingRead[];
}

const drawing = z.object({
    id: z.string().describe("Its id."),
    name: z.string().describe("Its name, such as `Picture 1`. Empty for one without."),
    kind: z
        .enum(SHAPE_KINDS)
        .describe("What it is: `picture` for an image, `shape` for a text box or a drawn shape, `group` for several."),
    width: z.number().describe("Its width, in points, 72 to the inch."),
    height: z.number().describe("Its height, in points."),
    text: z.string().optional().describe("A text box's text, a line per paragraph. Absent for one without text."),
    alt: z.string().optional().describe("Its alternative text, which describes a picture to who can't see it."),
});

/** What a Word document's body holds: its paragraphs and tables, in reading order. */
export const wordprocessingReadDocument = defineTool({
    name: "read_document",
    description:
        "Reads the body of the document, blocks `from` to `to`, all of them by default: each paragraph's text " +
        "and the paragraph style it's in, such as `heading 1`, each table's cells, and the pictures and text " +
        "boxes in the text. Blocks are numbered through the body in reading order, a paragraph or a whole table " +
        "each, and `count` says how many there are. Text reads with its tracked changes made. It doesn't read " +
        "headers, footers, footnotes or comments, or say how text looks beyond its style. On a large document " +
        "it stops short to keep its answer short, and `next` says where to go on: find_text finds the text you " +
        "need. Others may be editing as you read, which can change what a block holds, and its number.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first block to read."),
        to: z.int().min(1).optional().describe("The number of the last block to read. Absent for the last of all."),
    }),
    output: z.object({
        count: z.int().min(0).describe("How many blocks the body has."),
        blocks: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1 through the body in reading order."),
                kind: z.enum(["paragraph", "table"]).describe("What it is."),
                style: z
                    .string()
                    .optional()
                    .describe(
                        "The name of the paragraph style a paragraph is in, such as `heading 1` or `List Bullet`. " +
                            "Absent for one in the document's default style.",
                    ),
                text: z
                    .string()
                    .optional()
                    .describe(
                        "A paragraph's text, empty for an empty paragraph. A line break is a line's end, a page " +
                            "break a form feed, `\\f`.",
                    ),
                table: z.array(z.array(z.string())).optional().describe("A table's cells' text, row by row."),
                drawings: z
                    .array(drawing)
                    .optional()
                    .describe("The pictures and shapes in a paragraph's text, in order. Absent for one without."),
            }),
        ),
        next: z
            .int()
            .min(1)
            .optional()
            .describe(
                "The number of the next block to read, where this stopped short of `to` to keep its answer " +
                    "short: read again from it. Absent where it read through `to`.",
            ),
    }),
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session, { from, to }) => {
        const flow = bodyOf(session);
        const last = Math.min(to ?? flow.length, flow.length);
        const named = styleNames(session.paragraphStyleSummaries());
        const blocks = [];
        let size = 0;
        for (let n = from; n <= last; n++) {
            const block = read(flow[n - 1]!, n, named);
            size += JSON.stringify(block).length;
            // Always at least one block, however much it holds.
            if (size > LIMIT && blocks.length > 0) return { count: flow.length, blocks, next: n };
            blocks.push(block);
        }
        return { count: flow.length, blocks };
    },
});

/** The paragraphs and tables of the document's body, section by section, in reading order. */
function bodyOf(session: WasmSession): FlowBlock[] {
    const { model } = session.wordprocessing;
    return model.root.sectionIds().flatMap((id) => [...flowOf(model.section(id).story()?.blocks ?? [])]);
}

/** Each paragraph style's name by its id, but the default style's, which a paragraph in it isn't said to be in. */
function styleNames(styles: readonly ParagraphStyleSummary[]): Map<string, string | undefined> {
    return new Map(styles.map((style) => [style.id, style.default ? undefined : style.name]));
}

/** `block`, numbered `n`, read: a paragraph's style, text and drawings, or a table's cells. */
function read(block: FlowBlock, n: number, named: Map<string, string | undefined>): BlockRead {
    if ("table" in block) return { n, kind: "table", table: tableText(block.table.table, readText) };
    const { paragraph } = block;
    const style = styleOf(paragraph, named);
    const drawings = drawingsIn(paragraph.spans).map(drawingRead);
    return {
        n,
        kind: "paragraph",
        ...(style !== undefined ? { style } : {}),
        text: paragraphText(paragraph),
        ...(drawings.length > 0 ? { drawings } : {}),
    };
}

/** The name of the style `paragraph` is in, its id where the document doesn't list it; none for the default. */
function styleOf(paragraph: TextParagraph, named: Map<string, string | undefined>): string | undefined {
    for (const property of paragraph.properties.props) {
        if ("styleRef" in property)
            return named.has(property.styleRef) ? named.get(property.styleRef) : property.styleRef;
    }
    return undefined;
}

/** `drawing`, read: what it is, how large, a text box's text and a picture's alt text. */
function drawingRead({ id, extents, tree }: TextDrawing): DrawingRead {
    const { nonVisual, textBody } = anyShape(tree.root);
    const text = textBody ? readText(textBody.story) : "";
    const alt = nonVisual.description?.trim();
    return {
        id,
        name: nonVisual.name,
        kind: kindOf(tree.root),
        width: extents.width,
        height: extents.height,
        ...(text.trim() ? { text } : {}),
        ...(alt ? { alt } : {}),
    };
}
