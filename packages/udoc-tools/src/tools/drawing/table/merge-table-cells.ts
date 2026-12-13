import * as z from "zod";

import { execute } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { blockGiven, blockOf, type CellGiven, type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** A block of a table's cells merged into one: the engine's `mergeCells`. */
export function mergeTableCells<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
>(office: OfficeTable<Address, Code, Properties, Read>) {
    return defineTool({
        name: "merge_table_cells",
        description:
            "Merges a block of a table's cells into one cell, as one step to undo, as the editor's Merge Cells " +
            "does, such as a title across a table's top row. The merged cell shows its top-left cell's text; the " +
            "text of the cells it covers stays, unseen, and shows again when unmerge_table_cells splits it. Rows and " +
            `columns count from 1, as ${office.reads} gives the table's cells, and the table's \`merges\` after ` +
            "says what's merged." +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({ ...office.address, ...blockGiven }),
        output: tableNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "no_cell",
            "one_cell",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const table = tableIn(session, office, input);
            const { from, to } = input as unknown as { from: CellGiven; to: CellGiven };
            const { anchor, focus } = blockOf(table, from, to);
            if (from.row === to.row && from.column === to.column) {
                throw new ToolError("one_cell", "The block is one cell: give `from` and `to` at opposite corners.");
            }
            execute(session, table.edit({ mergeCells: { anchor, focus } }), recording(session, context));
            return await tableChanged(session, office, input, context);
        },
    });
}
