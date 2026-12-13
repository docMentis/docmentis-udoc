import * as z from "zod";

import { execute } from "../../../edit.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { blockGiven, blockOf, type CellGiven, type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** Every merged cell a block of a table's cells touches split: the engine's `unmergeCells`. */
export function unmergeTableCells<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
>(office: OfficeTable<Address, Code, Properties, Read>) {
    return defineTool({
        name: "unmerge_table_cells",
        description:
            "Splits every merged cell a block of a table's cells touches back into the cells it covers, as one " +
            "step to undo, as the editor's Unmerge Cells does: each whole, though the block takes in part of it. " +
            "Each cell shows its own text again. Rows and columns count from 1, as " +
            `${office.reads} gives the table's cells and its \`merges\`.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({ ...office.address, ...blockGiven }),
        output: tableNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "no_cell",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const table = tableIn(session, office, input);
            const { from, to } = input as unknown as { from: CellGiven; to: CellGiven };
            execute(session, table.edit({ unmergeCells: blockOf(table, from, to) }), recording(session, context));
            return await tableChanged(session, office, input, context);
        },
    });
}
