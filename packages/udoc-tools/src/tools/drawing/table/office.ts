import type {
    TableCellRef,
    TableCommand,
    TableSelection,
    UDocCommand,
    UDocSelection,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { changedNow, substitutionsOutput } from "../../../settle.ts";
import { columnAt, rowAt, type TableGrid } from "../../../table.ts";
import type { ToolContext } from "../../../tool.ts";
import { addressIn } from "../text/office.ts";
import type { Tracking } from "../../../track.ts";

/**
 * How an Office document of one doc type names its tables, which the table
 * tools, each defined once, act on alike: as the engine's table commands are
 * one set, each doc type running them on the tables it holds.
 */
export interface OfficeTable<
    Address extends z.ZodRawShape = z.ZodRawShape,
    Code extends string = string,
    Properties extends z.ZodRawShape = z.ZodRawShape,
    Read = unknown,
    Tracks extends Tracking = Tracking,
> {
    /** Its doc type. */
    readonly docType: "presentation" | "wordprocessing";
    /**
     * The fields its editing tools take and answer for Track Changes: a Word
     * document's `track` and `tracked`, none in a presentation.
     */
    readonly tracking: Tracks;
    /** The fields of a tool's input that say which table it acts on. */
    readonly address: Address;
    /** The tool that reads its tables, as a description names it: `read_slides`. */
    readonly reads: string;
    /** What a table is as its read gives it, as a description says it: `a shape, where it stands and its cells`. */
    readonly read: string;
    /** What deletes a table whole, as a description says it: `delete_shapes deletes a table whole`. */
    readonly deletes: string;
    /** The codes of the `ToolError`s finding a table rejects with. */
    readonly errors: readonly Code[];
    /** The paragraph properties its paragraphs take, as the text tools' {@link OfficeText} gives them. */
    readonly paragraphProperties: Properties;
    /** A table as its read gives it, its cells each a text with the path to it. */
    readonly table: z.ZodType<Read>;
    /** The table `address` names, as its read gives it now. */
    readTable(session: WasmSession, address: z.output<z.ZodObject<Address>>): Read;
    /** The table `address` names, as it is now. */
    tableAt(session: WasmSession, address: z.output<z.ZodObject<Address>>): TableAt;
}

/** A table an address names: its grid, and how a command runs on it. */
export interface TableAt extends TableGrid {
    /** `command`, run on the table. */
    edit(command: TableCommand): UDocCommand;
    /** `selection`, a selection in the table, as the editor holds one: in what holds it, level by level. */
    select(selection: TableSelection): UDocSelection;
}

/** The table `input` names, by `office`'s address. */
export function tableIn(session: WasmSession, office: OfficeTable, input: object): TableAt {
    return office.tableAt(session, addressIn(office, input));
}

/**
 * What a tool that changes a table answers: the table after, as `office`'s
 * read gives it, laid out, and the fonts that stood in for others.
 */
export function tableNow<Read>(office: OfficeTable<z.ZodRawShape, string, z.ZodRawShape, Read>) {
    return z.object({
        table: office.table.describe(`The table now, as ${office.reads} gives it: ${office.read}, as laid out.`),
        substitutions: substitutionsOutput,
    });
}

/**
 * The table `input` names, as `office`'s read gives it once the pages it's
 * on are settled, after an edit; and the fonts that stood in for others.
 */
export async function tableChanged<Address extends z.ZodRawShape, Read>(
    session: WasmSession,
    office: OfficeTable<Address, string, z.ZodRawShape, Read>,
    input: object,
    context: ToolContext,
) {
    const address = addressIn(office, input);
    return await changedNow(session, context, office.reads, () => ({ table: office.readTable(session, address) }));
}

/** The ids `session` mints, one a call. */
export function minting(session: WasmSession): () => string {
    return () => {
        const id = session.mintId();
        if (id === undefined) throw new Error("The session mints no ids.");
        return id;
    };
}

/** Which cells of a table a tool acts on, by row and column, as its input gives them. */
export const cellsGiven = {
    rows: z
        .array(z.int().min(1))
        .min(1)
        .optional()
        .describe("The numbers of the rows the cells are in, counting from 1. Absent for every row."),
    columns: z
        .array(z.int().min(1))
        .min(1)
        .optional()
        .describe("The numbers of the columns the cells are in. Absent for every column."),
};

/** A cell of a table, by its row and column, as a tool's input gives it. */
const cellGiven = z.strictObject({
    row: z.int().min(1).describe("Its row, counting from 1."),
    column: z.int().min(1).describe("Its column, counting from 1."),
});

/** A cell of a table, as a tool's input gives it. */
export type CellGiven = z.output<typeof cellGiven>;

/** A block of a table's cells, by the cells at two opposite corners, as a tool's input gives it. */
export const blockGiven = {
    from: cellGiven.describe("The cell at one corner of the block, such as its top left."),
    to: cellGiven.describe("The cell at the opposite corner, such as its bottom right. The same cell for one."),
};

/** The block of `grid` from cell `from` to cell `to`, by its corner cells. Rejects as `rowAt` and `columnAt` do. */
export function blockOf(
    grid: TableGrid,
    from: CellGiven,
    to: CellGiven,
): { anchor: TableCellRef; focus: TableCellRef } {
    return {
        anchor: { row: rowAt(grid, from.row).id, column: columnAt(grid, from.column) },
        focus: { row: rowAt(grid, to.row).id, column: columnAt(grid, to.column) },
    };
}
