import type { TextBlock } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { range, rangeIn } from "../../address.ts";
import { execute } from "../../edit.ts";
import { sectionStep, tableInText } from "../../steps.ts";
import { blocksOf } from "../../text.ts";
import { WORD_TRACKING } from "../../track.ts";
import type { TableInserting } from "../drawing/table/insert-table.ts";
import type { OfficeTable } from "../drawing/table/office.ts";
import { RANGE_ERRORS, rangeGivenIn } from "../drawing/text/office.ts";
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

/** Where a new table goes in a Word document: a place in a section's body, as insert_text takes one. */
const place = {
    at: z
        .tuple([sectionStep])
        .describe("Where it goes: `[{ section }]`, a section's body, by the id read_text and get_structure give."),
    ...range,
    before: z.boolean().default(false).describe("At the start of the text meant, rather than at its end."),
};

/**
 * How a Word document puts a new table in a section's body: the table its
 * Insert Table makes, at a place in the text, splitting the paragraph there
 * as Insert Table does.
 */
export const wordprocessingTableInserting = {
    place,
    where:
        "into a section's body, as Word's Insert Table puts one: at the end of the text meant, or at its start with " +
        "`before`; at the end of the body where none is meant. At the start of a paragraph or a table it goes " +
        "before it; anywhere else the paragraph splits there, the table between its halves. Its columns share the " +
        "text's width alike, in the document's Table Grid style, or a single line on every edge where it has none, " +
        "with the header row, first column and banded rows on.",
    most: {
        rows: 1000,
        columns: 63,
        said: "At most 63 columns, as Word allows, and 1000 rows a call: insert_table_rows inserts more.",
    },
    errors: ["no_section", ...RANGE_ERRORS],
    insert: (session, input, rows, columns, revision) => {
        const [{ section }] = input.at;
        const at = sectionTextAt(session, [{ section }]);
        const story = at.story!;
        const found = rangeIn(story, at.name, rangeGivenIn(input));
        const there = input.before ? found.start : found.end;
        const table = session.wordprocessing.insertedTable(section, rows, columns);
        // As Insert Table: at a block's start the table goes before it, and
        // elsewhere the paragraph splits, its first half keeping a mark.
        const opens = blocksOf(story).some(({ start }) => start.offset === there.offset);
        const block: TextBlock = { table: { table } };
        const blocks = opens ? [block] : [paragraph(true), block, paragraph(false)];
        execute(
            session,
            at.edit({ replaceText: { range: { start: there, end: there }, fragment: { blocks } } }),
            revision,
        );
        return { at: [{ section }], table: table.id };
    },
} as const satisfies TableInserting<typeof place, "no_section" | (typeof RANGE_ERRORS)[number], typeof address>;

/** An empty paragraph, ending in a mark of its own or open, as a fragment splitting a paragraph brings either side. */
function paragraph(marked: boolean): TextBlock {
    return {
        paragraph: {
            properties: { props: [] },
            end: marked ? { mark: { properties: { props: [] } } } : "none",
            spans: [],
        },
    };
}
