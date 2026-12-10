import * as z from "zod";

import { tableInText } from "../../steps.ts";
import type { OfficeTable } from "../drawing/table/office.ts";
import { DELETING_TABLE, SECTION_TEXT_ERRORS, sectionTextAt, sectionTextPath } from "./address.ts";
import { type WordTextRead, wordCells, wordText } from "./read-text.ts";
import { wordprocessingText } from "./text.ts";

/** Where a table is in a Word document: the text that holds it, a section's body or a cell's in it, say. */
const address = {
    at: sectionTextPath,
    table: z.string().describe("The table's id, as read_text gives it."),
};

/**
 * How a Word document names its tables for the table tools: a table is a
 * block of a text, deleted whole as text is.
 */
export const wordprocessingTable = {
    docType: "wordprocessing",
    address,
    reads: "read_text",
    deletes: "delete_text deletes a table whole, its range running over it",
    errors: SECTION_TEXT_ERRORS,
    paragraphProperties: wordprocessingText.paragraphProperties,
    cells: z.array(z.array(wordText)),
    readCells: (session, { at, table }, grid) => wordCells(session, at, table, grid),
    tableAt: (session, { at, table }) => tableInText(sectionTextAt(session, at), table, DELETING_TABLE),
} as const satisfies OfficeTable<
    typeof address,
    (typeof SECTION_TEXT_ERRORS)[number],
    typeof wordprocessingText.paragraphProperties,
    WordTextRead
>;
