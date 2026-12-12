import type * as z from "zod";

import { insertTableColumns } from "./insert-table-columns.ts";
import { insertTableRows } from "./insert-table-rows.ts";
import { deleteTableColumns } from "./delete-table-columns.ts";
import { deleteTableRows } from "./delete-table-rows.ts";
import type { Tracking } from "../../../track.ts";
import type { OfficeTable } from "./office.ts";
import { patchCellCharacterProperties } from "./patch-cell-character-properties.ts";
import { patchCellParagraphProperties } from "./patch-cell-paragraph-properties.ts";
import { setTableCells } from "./set-table-cells.ts";

/**
 * The table tools of an Office document of `office`'s doc type, each the
 * engine's table command it's named for, defined once for every doc type
 * that holds tables: a table's cells' text set, its rows and columns inserted
 * and deleted, and the properties of its cells' text and paragraphs set.
 */
export function tableTools<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeTable<Address, Code, Properties, Read, Tracking<TrackIn, TrackOut>>) {
    return [
        setTableCells(office),
        insertTableRows(office),
        insertTableColumns(office),
        deleteTableRows(office),
        deleteTableColumns(office),
        patchCellCharacterProperties(office),
        patchCellParagraphProperties(office),
    ] as const;
}
