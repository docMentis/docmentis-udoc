import type { TableCommand, TextStory, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { addressIn } from "../text/office.ts";
import { type TableGrid, tableText } from "../../../table.ts";

/**
 * How an Office document of one doc type names its tables, which the table
 * tools, each defined once, act on alike: as the engine's table commands are
 * one set, each doc type running them on the tables it holds.
 */
export interface OfficeTable<
    Address extends z.ZodRawShape = z.ZodRawShape,
    Code extends string = string,
    Properties extends z.ZodRawShape = z.ZodRawShape,
> {
    /** Its doc type. */
    readonly docType: "presentation" | "wordprocessing";
    /** The fields of a tool's input that say which table it acts on. */
    readonly address: Address;
    /** The tool that reads its tables' cells, as a description names it: `read_slides`. */
    readonly reads: string;
    /** What deletes a table whole, as a description says it: `delete_shapes deletes a table whole`. */
    readonly deletes: string;
    /** The codes of the `ToolError`s finding a table rejects with. */
    readonly errors: readonly Code[];
    /** The paragraph properties its paragraphs take, as the text tools' {@link OfficeText} gives them. */
    readonly paragraphProperties: Properties;
    /** A cell's text, as its read gives it. */
    cellText(story: TextStory): string;
    /** The table `address` names, as it is now. */
    tableAt(session: WasmSession, address: z.output<z.ZodObject<Address>>): TableAt;
}

/** A table an address names: its grid, and how a command runs on it. */
export interface TableAt extends TableGrid {
    /** `command`, run on the table. */
    edit(command: TableCommand): UDocCommand;
}

/** The table `input` names, by `office`'s address. */
export function tableIn(session: WasmSession, office: OfficeTable, input: object): TableAt {
    return office.tableAt(session, addressIn(office, input));
}

/** What a tool that changes a table's cells returns: what they say after, as `office`'s read gives them. */
export function tableNow(office: OfficeTable) {
    return z.object({
        table: z.array(z.array(z.string())).describe(`Its cells' text now, row by row, as ${office.reads} gives it.`),
    });
}

/** What each cell of the table `input` names says now, row by row. */
export function textNow(session: WasmSession, office: OfficeTable, input: object): { table: string[][] } {
    return { table: tableText(tableIn(session, office, input).table, (story) => office.cellText(story)) };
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
