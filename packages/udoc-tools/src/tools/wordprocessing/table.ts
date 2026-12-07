import type { TableCommand, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { readText } from "../../text.ts";
import type { OfficeTable, TableAt } from "../drawing/table/office.ts";
import { sectionEdit, sectionStory, tableIn } from "./address.ts";
import { wordprocessingText } from "./text.ts";

/** Where a table is in a Word document: a section's body, which holds it. */
const address = {
    section: z.string().describe("The id of the section the table is in, as read_document gives it."),
    table: z.string().describe("The table's id, as read_document gives it."),
};

/**
 * How a Word document names its tables for the table tools: a table is a
 * block of a section's body, deleted whole as text is.
 */
export const wordprocessingTable = {
    docType: "wordprocessing",
    address,
    reads: "read_document",
    deletes: "delete_text deletes a table whole, its range running over it",
    errors: ["no_section", "no_table"],
    paragraphProperties: wordprocessingText.paragraphProperties,
    cellText: readText,
    tableAt,
} as const satisfies OfficeTable<
    typeof address,
    "no_section" | "no_table",
    typeof wordprocessingText.paragraphProperties
>;

/**
 * Table `table` in section `section`'s body. Rejects with a `no_section`
 * `ToolError` for a section there isn't, and `no_table` for a table it hasn't.
 */
function tableAt(session: WasmSession, { section, table }: { section: string; table: string }): TableAt {
    const body = sectionStory(session, section);
    const { offset, grid } = tableIn(body, section, table);
    const edit = (command: TableCommand): UDocCommand => sectionEdit(body, { editTable: { offset, command } });
    return { ...grid, edit };
}
