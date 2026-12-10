import * as z from "zod";

import { tableInTree } from "../../steps.ts";
import type { OfficeTable } from "../drawing/table/office.ts";
import { DELETING_TABLE, slideShapesPath, treeAt } from "./address.ts";
import { type SlideTextRead, slideCells, slideText } from "./read-slides.ts";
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
    address,
    reads: "read_slides",
    deletes: "delete_shapes deletes a table whole",
    errors: ["no_slide", "no_shape", "no_table"],
    paragraphProperties: presentationText.paragraphProperties,
    cells: z.array(z.array(slideText)),
    readCells: (session, { at: [first], table }, grid) => slideCells(session, first, table, grid),
    tableAt: (session, { at: [first], table }) => tableInTree(treeAt(session, first), table, DELETING_TABLE),
} as const satisfies OfficeTable<
    typeof address,
    "no_slide" | "no_shape" | "no_table",
    typeof presentationText.paragraphProperties,
    SlideTextRead
>;
