import type { TableRegularCell, TableRegularRow } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { regularRowsOf, rowAt } from "../../../table.ts";
import { bodyStory } from "../../../text.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { minting, type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** A table's row put in place of another, as a copy of a row it has: the engine's `updateRow`. */
export function updateTableRow<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
>(office: OfficeTable<Address, Code, Properties, Read>) {
    return defineTool({
        name: "update_table_row",
        description:
            "Puts a copy of one of a table's rows in place of another, as one step to undo: row `row` becomes " +
            "like row `source`, its height and what else it states, and each of its cells, their text, how they " +
            "look and how they merge. The table keeps as many rows. A row whose cells hold drawings, comments or " +
            "anything else with an id of its own can't be copied: replace_table_cells copies cells' text and look. " +
            `Rows count from 1, as ${office.reads} gives the table's cells.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            row: z.int().min(1).describe("The row to put the copy in place of, counting from 1."),
            source: z.int().min(1).describe("The row to copy."),
        }),
        output: tableNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "no_cell",
            "not_copyable",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const table = tableIn(session, office, input);
            const { row, source } = input as unknown as { row: number; source: number };
            const [target, copied] = [rowAt(table, row).id, rowAt(table, source).id];
            const { row: copy } = regularRowsOf(table.table.rows).find(({ row: one }) => one.id === copied)!;
            const mint = minting(session);
            const cells = copy.cells.map((cell) => {
                if (!("regular" in cell)) throw notCopyable(source, "a content control or custom XML");
                return { regular: storyMinted(cell.regular, mint, source) };
            });
            const replaced: TableRegularRow = { ...copy, id: target, cells };
            execute(session, table.edit({ updateRow: { row: { regular: replaced } } }), recording(session, context));
            return await tableChanged(session, office, input, context);
        },
    });
}

/** `cell` with its text's story under an id `mint` mints. Rejects for a cell holding anything else with an id. */
function storyMinted(cell: TableRegularCell, mint: () => string, n: number): TableRegularCell {
    const story = bodyStory(cell.body);
    if (!story || !("story" in cell.body.content)) throw notCopyable(n, "text linked across cells");
    if (holdsIds(story.blocks)) throw notCopyable(n, "drawings, comments or anything else with an id of its own");
    return { ...cell, body: { ...cell.body, content: { story: { ...story, id: mint() } } } };
}

/** Whether `value` holds anything with an id. */
function holdsIds(value: unknown): boolean {
    if (Array.isArray(value)) return value.some(holdsIds);
    if (typeof value !== "object" || value === null) return false;
    return Object.entries(value).some(([key, held]) => key === "id" || holdsIds(held));
}

/** The `not_copyable` `ToolError` for row `n`, whose cells hold `what`. */
function notCopyable(n: number, what: string): ToolError {
    return new ToolError(
        "not_copyable",
        `Row ${n}'s cells hold ${what}, which a copy can't take: replace_table_cells copies its cells' text and look.`,
    );
}
