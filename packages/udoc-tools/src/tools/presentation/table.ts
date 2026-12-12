import type { ShapeNode } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { slideStep, tableInTree } from "../../steps.ts";
import { NO_TRACKING } from "../../track.ts";
import type { TableInserting } from "../drawing/table/insert-table.ts";
import { newTable } from "../drawing/table/new-table.ts";
import { type OfficeTable, minting } from "../drawing/table/office.ts";
import { DELETING_TABLE, slideShapesPath, treeAt } from "./address.ts";
import { type ShapeRead, slideShape, slideShapesRead } from "./read-slides.ts";
import { insertOnTop, slideSizeOf } from "./shapes.ts";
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

/** PowerPoint's Medium Style 2 - Accent 1, the table style its Insert Table gives a table. */
const MEDIUM_STYLE_2_ACCENT_1 = "{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}";

/** How PowerPoint's Insert Table looks a table: the header row and banded rows on. */
const INSERT_TABLE_LOOK = {
    firstRow: true,
    lastRow: false,
    firstColumn: false,
    lastColumn: false,
    rowBanding: true,
    columnBanding: false,
};

/** How tall each row of a table PowerPoint's Insert Table makes is at least, in points. */
const ROW_HEIGHT = 29.2;

/**
 * How a presentation puts a new table on a slide: a graphic frame holding a
 * table as PowerPoint's Insert Table makes one, on top of the slide's shapes,
 * its box as the input says.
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
        const slide = slideSizeOf(session);
        const wide = width ?? (slide.width * 2) / 3;
        const high = ROW_HEIGHT * rows;
        const mint = minting(session);
        const table = newTable(
            {
                rows,
                columns,
                width: wide / columns,
                properties: { style: { id: MEDIUM_STYLE_2_ACCENT_1 }, look: INSERT_TABLE_LOOK },
                row: { height: { atLeast: ROW_HEIGHT } },
                cell: { margins: { top: 3.6, bottom: 3.6, left: 7.2, right: 7.2 } },
            },
            mint,
        );
        const id = mint();
        const node = {
            graphicFrame: {
                id,
                nonVisual: { name: "Table", description: null, title: null, hidden: false, placeholder: null },
                transform: {
                    offset: { x: x ?? (slide.width - wide) / 2, y: y ?? (slide.height - high) / 2 },
                    extents: { width: wide, height: high },
                    rotation: 0,
                    flipH: false,
                    flipV: false,
                },
                graphic: { table },
            },
        } as ShapeNode;
        insertOnTop(session, first, node);
        return { at: [first], table: id };
    },
} as const satisfies TableInserting<typeof place, "no_slide", typeof address>;
