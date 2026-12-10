import * as z from "zod";

import { tableInText } from "../../steps.ts";
import { WORD_TRACKING } from "../../track.ts";
import type { OfficeTable } from "../drawing/table/office.ts";
import { DELETING_TABLE, SECTION_TEXT_ERRORS, sectionTextAt, sectionTextPath } from "./address.ts";
import { type WordTableRead, wordTable, wordTableRead } from "./read-text.ts";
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
    tracking: WORD_TRACKING,
    address,
    reads: "read_text",
    read: "a block of its text, where it is in the text, the pages it's on and its cells",
    deletes: "delete_text deletes a table whole, its range running over it",
    errors: SECTION_TEXT_ERRORS,
    paragraphProperties: wordprocessingText.paragraphProperties,
    table: wordTable as z.ZodType<WordTableRead>,
    readTable: (session, { at, table }) => wordTableRead(session, at, table),
    tableAt: (session, { at, table }) => tableInText(sectionTextAt(session, at), table, DELETING_TABLE),
} as const satisfies OfficeTable<
    typeof address,
    (typeof SECTION_TEXT_ERRORS)[number],
    typeof wordprocessingText.paragraphProperties,
    WordTableRead,
    typeof WORD_TRACKING
>;
