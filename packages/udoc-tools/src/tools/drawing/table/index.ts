import type * as z from "zod";

import { insertColumns } from "./insert-columns.ts";
import { insertRows } from "./insert-rows.ts";
import { deleteColumns } from "./delete-columns.ts";
import { deleteRows } from "./delete-rows.ts";
import type { Tracking } from "../../../track.ts";
import type { OfficeTable } from "./office.ts";
import { patchCellCharacterProperties } from "./patch-cell-character-properties.ts";
import { patchCellParagraphProperties } from "./patch-cell-paragraph-properties.ts";
import { mergeCells } from "./merge-cells.ts";
import { patchCellBorders } from "./patch-cell-borders.ts";
import { patchCellProperties } from "./patch-cell-properties.ts";
import { patchRowProperties } from "./patch-row-properties.ts";
import { patchTableProperties } from "./patch-table-properties.ts";
import { setColumnWidth } from "./set-column-width.ts";
import { setTableCells } from "./set-table-cells.ts";
import { unmergeCells } from "./unmerge-cells.ts";
import { clearCellText } from "./clear-cell-text.ts";
import { replaceCells } from "./replace-cells.ts";
import { replaceRow } from "./replace-row.ts";
import { setCellProperties } from "./set-cell-properties.ts";
import { setRowProperties } from "./set-row-properties.ts";
import { setTableProperties } from "./set-table-properties.ts";

/**
 * The table tools of an Office document of `office`'s doc type, each the
 * engine's table command it's named for, defined once for every doc type
 * that holds tables: a table's cells' text set and cleared, cells and rows
 * copied over others, its rows and columns inserted and deleted, the
 * properties of its cells' text and paragraphs set, and how it looks: its
 * columns' widths, its merged cells, its cells' fill, margins and borders,
 * its rows' heights and the parts its style marks out, each patched or set.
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
        clearCellText(office),
        replaceCells(office),
        replaceRow(office),
        insertRows(office),
        insertColumns(office),
        deleteRows(office),
        deleteColumns(office),
        patchCellCharacterProperties(office),
        patchCellParagraphProperties(office),
        setColumnWidth(office),
        mergeCells(office),
        unmergeCells(office),
        patchCellProperties(office),
        setCellProperties(office),
        patchCellBorders(office),
        patchRowProperties(office),
        setRowProperties(office),
        patchTableProperties(office),
        setTableProperties(office),
    ] as const;
}
