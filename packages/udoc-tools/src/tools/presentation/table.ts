import * as z from "zod";

import { tableInTree } from "../../steps.ts";
import { NO_TRACKING } from "../../track.ts";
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
