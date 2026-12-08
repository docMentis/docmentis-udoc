import type { ParagraphStyleSummary, TextDrawing, TextParagraph, TextStoryPointer } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { pointer, source, sourcedText } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { anyShape, kindOf, SHAPE_KINDS, type ShapeKind } from "../../shapes.ts";
import { sourceUri } from "../../source.ts";
import { type CellRead, tableCells } from "../../table.ts";
import { blocksOf, drawingsIn, type PlacedBlock, paragraphText, readText } from "../../text.ts";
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
    source?: string;
    alt?: string;
}

/** A block of a section's body, as read: a paragraph, or a table. */
interface BlockRead {
    kind: "paragraph" | "table";
    start: TextStoryPointer;
    end: TextStoryPointer;
    style?: string;
    text?: string;
    source?: string;
    table?: string;
    cells?: CellRead[][];
    drawings?: DrawingRead[];
}

const drawing = z.object({
    id: z.string().describe("Its id: a text box's address's `drawing`, and one of the shape tools' `drawings`."),
    name: z.string().describe("Its name, such as `Picture 1`. Empty for one without."),
    kind: z
        .enum(SHAPE_KINDS)
        .describe("What it is: `picture` for an image, `shape` for a text box or a drawn shape, `group` for several."),
    width: z.number().describe("Its width, in points, 72 to the inch."),
    height: z.number().describe("Its height, in points."),
    text: z.string().optional().describe("A text box's text, a line per paragraph. Absent for one without text."),
    source: source.optional().describe("Where a text box's text is. Absent for one without text."),
    alt: z.string().optional().describe("Its alternative text, which describes a picture to who can't see it."),
});

/** Where a read starts, or goes on from. */
const place = z.strictObject({
    section: z.string().describe("The id of the section."),
    start: pointer.describe("A place in its text: the read starts with the block it's in."),
});

/** What a Word document's body holds: its paragraphs and tables, in reading order. */
export const wordprocessingReadDocument = defineTool({
    name: "read_document",
    description:
        "Reads the body of the document, section by section, from its start or `from` a place in it: each " +
        "paragraph's text and the paragraph style it's in, such as `heading 1`, each table's cells, and the " +
        "pictures and text boxes in the text. Each paragraph and table comes with the `start` and `end` of " +
        "where it is in its section's text: with the section's id, the address the editing tools take, as " +
        "find_text gives one for each match. Text reads with its tracked changes made. It doesn't read headers, " +
        "footers, footnotes or comments, or say how text looks beyond its style. On a large document it stops " +
        "short to keep its answer short, and `next` says where to go on: find_text finds the text you need. " +
        "Others may be editing as you read, which moves what follows their edit, so an edit quotes what it " +
        "means to change.",
    input: z.strictObject({
        from: place
            .optional()
            .describe(
                "Where to start: `next` from a read that stopped short, or a place find_text gives. Absent for the start.",
            ),
    }),
    output: z.object({
        sections: z.array(
            z.object({
                section: z.string().describe("Its id, every address in it starts with."),
                blocks: z
                    .array(
                        z.object({
                            kind: z.enum(["paragraph", "table"]).describe("What it is."),
                            start: pointer.describe("Where it starts in its section's text."),
                            end: pointer.describe("Where it ends: a paragraph's, short of its end."),
                            style: z
                                .string()
                                .optional()
                                .describe(
                                    "The name of the paragraph style a paragraph is in, such as `heading 1` or " +
                                        "`List Bullet`. Absent for one in the document's default style.",
                                ),
                            text: z
                                .string()
                                .optional()
                                .describe(
                                    "A paragraph's text, empty for an empty paragraph. A line break is a line's end, " +
                                        "a page break a form feed, `\\f`.",
                                ),
                            source: source.optional().describe("Where a paragraph's text is."),
                            table: z.string().optional().describe("A table's id, a cell's address's `table`."),
                            cells: z
                                .array(z.array(sourcedText("Its text, a line per paragraph.")))
                                .optional()
                                .describe(
                                    "A table's cells, row by row, each with its text and where it is: a cell's " +
                                        "address's `row` and `column`.",
                                ),
                            drawings: z
                                .array(drawing)
                                .optional()
                                .describe(
                                    "The pictures and shapes in a paragraph's text, in order. Absent for one without.",
                                ),
                        }),
                    )
                    .describe("Its paragraphs and tables, in reading order."),
            }),
        ),
        next: place
            .optional()
            .describe("Where to go on, where this stopped short to keep its answer short: read again `from` it."),
    }),
    errors: ["no_section"],
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session, { from }) => {
        const { model } = session.wordprocessing;
        const ids = model.root.sectionIds();
        const first = from === undefined ? 0 : ids.indexOf(from.section);
        if (first < 0) {
            throw new ToolError("no_section", `The document has no section with the id ${from!.section}.`);
        }
        const named = styleNames(session.paragraphStyleSummaries());
        const sections: { section: string; blocks: BlockRead[] }[] = [];
        let size = 0;
        let read = 0;
        for (const [index, section] of ids.slice(first).entries()) {
            const story = model.root.section(section).story();
            if (!story) continue;
            const blocks: BlockRead[] = [];
            const offset = index === 0 && from !== undefined ? from.start.offset : 0;
            for (const placed of blocksOf(story)) {
                if (!reaches(placed, offset)) continue;
                const block = blockRead(story.id, placed, named);
                size += JSON.stringify(block).length;
                // Always at least one block, however much it holds.
                if (size > LIMIT && read > 0) {
                    if (blocks.length > 0) sections.push({ section, blocks });
                    return { sections, next: { section, start: placed.start } };
                }
                blocks.push(block);
                read++;
            }
            if (blocks.length > 0) sections.push({ section, blocks });
        }
        return { sections };
    },
});

/** Whether `placed` is at `offset` or past it: a paragraph through its end, a table short of the block after. */
function reaches({ block, end }: PlacedBlock, offset: number): boolean {
    return "table" in block ? end.offset > offset : end.offset >= offset;
}

/** Each paragraph style's name by its id, but the default style's, which a paragraph in it isn't said to be in. */
function styleNames(styles: readonly ParagraphStyleSummary[]): Map<string, string | undefined> {
    return new Map(styles.map((style) => [style.id, style.default ? undefined : style.name]));
}

/**
 * `placed`, a block of story `story`, read: where it is, and a paragraph's
 * style, text, where its text is and drawings, or a table's id and cells.
 */
function blockRead(
    story: string,
    { block, start, end }: PlacedBlock,
    named: Map<string, string | undefined>,
): BlockRead {
    if ("table" in block) {
        const { table } = block.table;
        return { kind: "table", start, end, table: table.id, cells: tableCells(table, readText) };
    }
    const { paragraph } = block;
    const style = styleOf(paragraph, named);
    const drawings = drawingsIn(paragraph.spans).map(drawingRead);
    return {
        kind: "paragraph",
        start,
        end,
        ...(style !== undefined ? { style } : {}),
        text: paragraphText(paragraph),
        source: sourceUri({ story, start: start.offset, end: end.offset }),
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

/** `drawing`, read: what it is, how large, a text box's text and where it is, and a picture's alt text. */
function drawingRead({ id, extents, tree }: TextDrawing): DrawingRead {
    const { nonVisual, textBody } = anyShape(tree.root);
    const story = textBody?.story;
    const text = story ? readText(story) : "";
    const alt = nonVisual.description?.trim();
    return {
        id,
        name: nonVisual.name,
        kind: kindOf(tree.root),
        width: extents.width,
        height: extents.height,
        ...(story && text.trim() ? { text, source: sourceUri({ story: story.id }) } : {}),
        ...(alt ? { alt } : {}),
    };
}
