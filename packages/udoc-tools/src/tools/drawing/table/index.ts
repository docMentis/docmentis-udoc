import type * as z from "zod";

import type { TextRead } from "../../../read.ts";
import type { OfficeBindings } from "../automation/office.ts";
import { bindRows } from "./bind-rows.ts";
import { createRowBindingOption } from "./create-row-binding-option.ts";
import { createRowBindingOtherwise } from "./create-row-binding-otherwise.ts";
import { deleteRowBindingOption } from "./delete-row-binding-option.ts";
import { deleteRowBindingOtherwise } from "./delete-row-binding-otherwise.ts";
import { rebindRows } from "./rebind-rows.ts";
import { unbindRows } from "./unbind-rows.ts";
import { insertTableColumns } from "./insert-table-columns.ts";
import { insertTableRows } from "./insert-table-rows.ts";
import { deleteTableColumns } from "./delete-table-columns.ts";
import { deleteTableRows } from "./delete-table-rows.ts";
import type { Tracking } from "../../../track.ts";
import type { OfficeTable } from "./office.ts";
import { patchTableCellCharacterProperties } from "./patch-table-cell-character-properties.ts";
import { patchTableCellParagraphProperties } from "./patch-table-cell-paragraph-properties.ts";
import { mergeTableCells } from "./merge-table-cells.ts";
import { patchTableCellBorders } from "./patch-table-cell-borders.ts";
import { patchTableCellProperties } from "./patch-table-cell-properties.ts";
import { patchTableRowProperties } from "./patch-table-row-properties.ts";
import { patchTableProperties } from "./patch-table-properties.ts";
import { setTableColumnWidth } from "./set-table-column-width.ts";
import { setTableCells } from "./set-table-cells.ts";
import { unmergeTableCells } from "./unmerge-table-cells.ts";
import { clearTableCellText } from "./clear-table-cell-text.ts";
import { replaceTableCells } from "./replace-table-cells.ts";
import { updateTableRow } from "./update-table-row.ts";
import { setTableCellProperties } from "./set-table-cell-properties.ts";
import { setTableRowProperties } from "./set-table-row-properties.ts";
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
        clearTableCellText(office),
        replaceTableCells(office),
        updateTableRow(office),
        insertTableRows(office),
        insertTableColumns(office),
        deleteTableRows(office),
        deleteTableColumns(office),
        patchTableCellCharacterProperties(office),
        patchTableCellParagraphProperties(office),
        setTableColumnWidth(office),
        mergeTableCells(office),
        unmergeTableCells(office),
        patchTableCellProperties(office),
        setTableCellProperties(office),
        patchTableCellBorders(office),
        patchTableRowProperties(office),
        setTableRowProperties(office),
        patchTableProperties(office),
        setTableProperties(office),
    ] as const;
}

/**
 * The row binding tools of a template of `office`'s doc type, one for each
 * of the engine's table commands on binding places of rows, each defined
 * once for every doc type with templates: a run of `table`'s rows bound,
 * bound anew, its choices' options and otherwise made and deleted, and its
 * binding places taken away.
 */
export function rowBindingTools<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
    TableAddress extends z.ZodRawShape,
    Code extends string,
    TableRead,
>(
    office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>,
    table: OfficeTable<TableAddress, Code, z.ZodRawShape, TableRead>,
) {
    return [
        bindRows(office, table),
        rebindRows(office),
        createRowBindingOption(office),
        createRowBindingOtherwise(office),
        deleteRowBindingOption(office),
        deleteRowBindingOtherwise(office),
        unbindRows(office),
    ] as const;
}
