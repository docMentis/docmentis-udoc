import * as z from "zod";

import { slideStep, tableInTree } from "../../steps.ts";
import { NO_TRACKING } from "../../track.ts";
import type { TableInserting } from "../drawing/table/insert-table.ts";
import type { OfficeTable } from "../drawing/table/office.ts";
import { DELETING_TABLE, slideShapesPath, treeAt } from "./address.ts";
import { type ShapeRead, slideShape, slideShapesRead } from "./read-slides.ts";
import { presentationText } from "./text.ts";

/** Where a table is in a presentation: the graphic frame on a slide, or in its speaker notes, that holds it. */
const address = {
    at: slideShapesPath,
    table: z.string().describe("The table's id, as read_slides gives it."),
};

/**
 * How a presentation names its tables for the table tools: a table is a
 * shape on a slide, a graphic frame holding it, deleted whole as a shape is.
 */
export const presentationTable = {
    docType: "presentation",
    tracking: NO_TRACKING,
    address,
    reads: "read_slides",
    read: "a shape, where it stands on the slide and its cells",
    deletes: "delete_shapes deletes a table whole",
    errors: ["no_slide", "no_shape", "no_table"],
    paragraphProperties: presentationText.paragraphProperties,
    table: slideShape as z.ZodType<ShapeRead>,
    readTable: (session, { at: [first], table }) => slideShapesRead(session, first, [table])[0]!,
    tableAt: (session, { at: [first], table }) => tableInTree(treeAt(session, first), table, DELETING_TABLE),
} as const satisfies OfficeTable<
    typeof address,
    "no_slide" | "no_shape" | "no_table",
    typeof presentationText.paragraphProperties,
    ShapeRead,
    typeof NO_TRACKING
>;

/** Where a new table goes on a slide: the slide, and the box it stands in where Insert Table's won't do. */
const place = {
    at: z.tuple([slideStep]).describe("Where it goes: `[{ slide }]`, the slide's id."),
    x: z
        .number()
        .optional()
        .describe("How far its left edge is from the slide's, in points. Absent to centre it across the slide."),
    y: z
        .number()
        .optional()
        .describe(
            "How far its top edge is from the slide's. Absent to centre it down the slide, as Insert Table does.",
        ),
    width: z
        .number()
        .positive()
        .optional()
        .describe(
            "Its width, its columns sharing it alike. Absent for two thirds of the slide's, as Insert Table makes it.",
        ),
};

/**
 * How a presentation puts a new table on a slide: the graphic frame its
 * Insert Table makes, on top of the slide's shapes, its box as the input says.
 */
export const presentationTableInserting = {
    place,
    where:
        "on a slide, on top of its shapes, as PowerPoint's Insert Table puts one: in the Medium Style 2 - Accent 1 " +
        "table style with the header row and banded rows on, its columns alike, each row at least as tall as " +
        "Insert Table makes it and growing to fit its text. It stands centred on the slide, two thirds of its " +
        "width, unless `x`, `y` or `width` say otherwise.",
    most: { rows: 75, columns: 75, said: "At most 75 rows and 75 columns, as PowerPoint allows." },
    errors: ["no_slide"],
    insert: (session, { at: [first], x, y, width }, rows, columns) => {
        const tree = treeAt(session, first);
        const node = session.presentation.insertedTable(rows, columns);
        if (!("graphicFrame" in node) || !("table" in node.graphicFrame.graphic)) {
            throw new Error("The engine's Insert Table made no table frame.");
        }
        const frame = node.graphicFrame;
        const { table } = node.graphicFrame.graphic;
        const { offset, extents } = frame.transform ?? {};
        if (!offset || !extents) throw new Error("The engine's Insert Table placed its table nowhere.");
        const wide = width ?? extents.width;
        for (const column of table.columns) column.width = wide / columns;
        frame.transform = {
            ...frame.transform!,
            offset: { x: x ?? offset.x + (extents.width - wide) / 2, y: y ?? offset.y },
            extents: { width: wide, height: extents.height },
        };
        const root = tree.tree?.root;
        const index = root && "group" in root ? root.group.children.length : 0;
        session.execute(tree.edit({ insertShapes: { parent: null, index, nodes: [node] } }));
        return { at: [first], table: frame.id };
    },
} as const satisfies TableInserting<typeof place, "no_slide", typeof address>;
