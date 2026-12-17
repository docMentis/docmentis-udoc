import type {
    Table,
    TableCell,
    TableCellMerge,
    TableCellRef,
    TableCommand,
    TableRegularCell,
    TableRegularRow,
    TableRow,
    TableSelection,
    TextCommand,
    TextParagraph,
    TextStory,
} from "@docmentis/udoc-wasm";

import { unitsWritten } from "./equation.ts";
import { ToolError } from "./error.ts";
import { sourceUri, type TextSource } from "./source.ts";
import { bodyStory, paragraphsIn, rewrites, selectedText, storyEnd, storyText, writing } from "./text.ts";

/** A row of a table: its id, and its cells' text, column by column. */
export interface Row {
    readonly id: string;
    readonly cells: readonly TextStory[];
}

/**
 * The text of what `selection` selects in `table`: for a block of cells, each
 * cell's text, a tab between cells and a line between rows; for text in a
 * cell, that text. Nothing for a cell gone since.
 */
export function tableSelectionText(table: Table, selection: TableSelection): string {
    const rows = rowsOf(table.rows);
    const columns = table.columns.map(({ id }) => id);
    const at = ({ row, column }: TableCellRef): [number, number] => [
        rows.findIndex(({ id }) => id === row),
        columns.indexOf(column),
    ];
    if ("cellText" in selection) {
        const [row, column] = at(selection.cellText.cell);
        const story = rows[row]?.cells[column];
        return story ? selectedText(story, selection.cellText.text) : "";
    }
    const [anchorRow, anchorColumn] = at(selection.cells.anchor);
    const [focusRow, focusColumn] = at(selection.cells.focus);
    if (Math.min(anchorRow, anchorColumn, focusRow, focusColumn) < 0) return "";
    const [top, bottom] = [Math.min(anchorRow, focusRow), Math.max(anchorRow, focusRow)];
    const [left, right] = [Math.min(anchorColumn, focusColumn), Math.max(anchorColumn, focusColumn)];
    return rows
        .slice(top, bottom + 1)
        .map(({ cells }) =>
            cells
                .slice(left, right + 1)
                .map(storyText)
                .join("\t"),
        )
        .join("\n");
}

/**
 * A table as a tool finds it, whatever the document holds it in: the table,
 * its rows, as `tableText` reads them, and the id of each of its columns, in
 * order; and what its tool's messages say of it.
 */
export interface TableGrid {
    readonly table: Table;
    readonly rows: readonly Row[];
    readonly columns: readonly string[];
    /** What a message calls it, such as `table 0-12`. */
    readonly name: string;
    /** What deletes it whole, for a message, such as `delete_shapes deletes the table`. */
    readonly whole: string;
}

/** `table`'s grid, called `name` and deleted whole by `whole` in a message. */
export function gridOf(table: Table, name: string, whole: string): TableGrid {
    return { table, rows: rowsOf(table.rows), columns: table.columns.map(({ id }) => id), name, whole };
}

/** Row `n` of `grid`, counting from 1. Rejects with a `no_cell` `ToolError` for a row it hasn't. */
export function rowAt(grid: TableGrid, n: number): Row {
    const row = grid.rows[n - 1];
    if (!row)
        throw new ToolError("no_cell", `${capital(grid.name)} has ${count(grid.rows.length, "row")}: no row ${n}.`);
    return row;
}

/** The id of column `n` of `grid`, counting from 1. Rejects with a `no_cell` `ToolError` for a column it hasn't. */
export function columnAt(grid: TableGrid, n: number): string {
    const column = grid.columns[n - 1];
    if (!column) {
        throw new ToolError(
            "no_cell",
            `${capital(grid.name)} has ${count(grid.columns.length, "column")}: no column ${n}.`,
        );
    }
    return column;
}

/**
 * How wide the text of the cell in row `row` and column `column` of `grid`
 * runs, in points, counting from 1: as wide as the columns the cell spans,
 * less its left and right margins, its own or else its table's, or `margin`
 * each where neither gives them. 0 or less where the columns say no width.
 * Rejects as `rowAt` and `columnAt` do.
 */
export function cellTextWidth(grid: TableGrid, row: number, column: number, margin: number): number {
    rowAt(grid, row);
    columnAt(grid, column);
    const { table } = grid;
    const cell = regularRowsOf(table.rows)[row - 1]?.cells[column - 1];
    const across = table.columns
        .slice(column - 1, column - 1 + spanOf(cell?.horizontal))
        .reduce((width, spanned) => width + spanned.width, 0);
    const [own, all] = [cell?.properties?.margins, table.properties?.defaultMargins];
    return across - (own?.left ?? all?.left ?? margin) - (own?.right ?? all?.right ?? margin);
}

/** Where cell `ref` of `grid` is: its row and its column, counting from 1. Undefined for a cell `grid` hasn't. */
export function cellNumbers(grid: TableGrid, ref: TableCellRef): { row: number; column: number } | undefined {
    const row = grid.rows.findIndex(({ id }) => id === ref.row) + 1;
    const column = grid.columns.indexOf(ref.column) + 1;
    return row > 0 && column > 0 ? { row, column } : undefined;
}

/**
 * The cells of `grid` in row `row` and column `column`, counting from 1:
 * every row's for no `row`, and every column's for no `column`. Rejects as
 * `rowAt` and `columnAt` do.
 */
export function cellsAt(grid: TableGrid, row?: number, column?: number): { ref: TableCellRef; story: TextStory }[] {
    const rows = row === undefined ? grid.rows : [rowAt(grid, row)];
    const columns = column === undefined ? grid.columns : [columnAt(grid, column)];
    return rows.flatMap(({ id, cells }) =>
        columns.flatMap((columnId) => {
            const story = cells[grid.columns.indexOf(columnId)];
            return story ? [{ ref: { row: id, column: columnId }, story }] : [];
        }),
    );
}

/**
 * The commands setting each of `cells`' text, by row and column, counting
 * from 1, as `rewrites` writes text in place of all of a cell's: what the new
 * text keeps stays as it is, and each stretch it changes is typed over, in the
 * format where it lands. A cell given twice takes the last text given it.
 * Rejects as `rowAt`, `columnAt` and `unitsWritten` do, before any is set.
 */
export function cellsSet(
    grid: TableGrid,
    cells: readonly { row: number; column: number; text: string }[],
): TableCommand[] {
    const last = new Map(cells.map((cell) => [`${cell.row}:${cell.column}`, cell]));
    return [...last.values()].flatMap(({ row, column, text }) => {
        const { id, cells: stories } = rowAt(grid, row);
        const cell = { row: id, column: columnAt(grid, column) };
        const story = stories[column - 1];
        const units = unitsWritten(text);
        const commands: TextCommand[] = story
            ? rewrites(story, { start: 0, end: storyEnd(story) }, units).map(({ command }) => command)
            : [writing(units)];
        return commands.map((command) => ({ editCellText: { cell, command } }));
    });
}

/**
 * The command adding `count` empty rows to `grid`, to be numbered from `at`,
 * counting from 1, or after the last for none: each like the row they go
 * beside, its height and its cells' format, as the editor's Insert Above and
 * Insert Below add them. Each row's id and each cell's text's are minted by
 * `mint`.
 */
export function rowsInserted(grid: TableGrid, at: number | undefined, count: number, mint: () => string): TableCommand {
    const index = Math.min((at ?? Infinity) - 1, grid.rows.length);
    // Above the row they're to take the place of, or below the last.
    const before = index < grid.rows.length;
    const beside = rowAt(grid, before ? index + 1 : grid.rows.length);
    // In the list of rows it's in: a content control's, say.
    const slot = slotOf(grid.table.rows, beside.id, null)!;
    const rows = Array.from({ length: count }, () => emptyRowLike(slot.row, mint));
    return { insertRows: { parent: slot.parent, index: before ? slot.index : slot.index + 1, rows } };
}

/**
 * The command adding `count` empty columns to `grid`, to be numbered from
 * `at`, as `rowsInserted` adds rows: each as wide as the column they go
 * beside, and each of its cells like that column's cell in its row.
 */
export function columnsInserted(
    grid: TableGrid,
    at: number | undefined,
    count: number,
    mint: () => string,
): TableCommand {
    const index = Math.min((at ?? Infinity) - 1, grid.columns.length);
    // Left of the column they're to take the place of, or right of the last.
    const before = index < grid.columns.length;
    const track = before ? index : grid.columns.length - 1;
    columnAt(grid, track + 1);
    const { width } = grid.table.columns[track]!;
    const columns = Array.from({ length: count }, () => ({ id: mint(), width }));
    // A cell for each row of the grid, a data binding's too, as the engine counts them.
    const cells = [...gridRowsOf(grid.table.rows)].map((row) => {
        const like = gridCellsOf(row.cells)[track - (row.properties?.gridBefore ?? 0)];
        return Array.from({ length: count }, () =>
            like
                ? { ...emptyCellLike(like, mint()), ...(like.vertical ? { vertical: like.vertical } : {}) }
                : emptyCell(mint()),
        );
    });
    return { insertColumns: { index: before ? track : track + 1, columns, cells } };
}

/**
 * The cells of `grid` in rows `rows` and columns `columns`, counting from 1:
 * every row's for no `rows`, and every column's for no `columns`. Rejects as
 * `rowAt` and `columnAt` do.
 */
export function cellRefs(grid: TableGrid, rows?: readonly number[], columns?: readonly number[]): TableCellRef[] {
    const rowIds = rows ? [...new Set(rows.map((n) => rowAt(grid, n).id))] : grid.rows.map(({ id }) => id);
    const columnIds = columns ? [...new Set(columns.map((n) => columnAt(grid, n)))] : grid.columns;
    return rowIds.flatMap((row) => columnIds.map((column) => ({ row, column })));
}

/** An empty row like `row`, its id minted by `mint`: its properties, and a cell like each of its own, each merged across as it is. */
function emptyRowLike(row: TableRegularRow, mint: () => string): TableRegularRow {
    // Not what records a change, or where the row sits in the table, or its extensions, which can name it.
    const kept = without(row.properties ?? {}, ["conditional", "propertiesChange", "extensionList"]);
    const properties = kept.exception ? { ...kept, exception: without(kept.exception, ["propertiesChange"]) } : kept;
    return {
        id: mint(),
        ...(Object.keys(properties).length > 0 ? { properties } : {}),
        cells: gridCellsOf(row.cells).map((cell) => ({
            regular: { ...emptyCellLike(cell, mint()), ...(cell.horizontal ? { horizontal: cell.horizontal } : {}) },
        })),
    };
}

/**
 * An empty cell like `cell`, its text's id `story`: its properties, its text
 * body's, and an empty paragraph like its first.
 */
function emptyCellLike(cell: TableRegularCell, story: string): TableRegularCell {
    const properties = without(cell.properties ?? {}, ["conditional", "propertiesChange", "extensionList"]);
    const first = paragraphsIn(bodyStory(cell.body)?.blocks ?? []).find(({ end }) => end !== "none");
    return {
        ...(Object.keys(properties).length > 0 ? { properties } : {}),
        body: {
            properties: cell.body.properties,
            ...(cell.body.listStyle ? { listStyle: cell.body.listStyle } : {}),
            content: {
                story: { id: story, blocks: [{ paragraph: first ? emptyParagraphLike(first) : EMPTY_PARAGRAPH }] },
            },
        },
    };
}

/** An empty cell, its text's id `story`, where there's none to take after. */
function emptyCell(story: string): TableRegularCell {
    return { body: { properties: {}, content: { story: { id: story, blocks: [{ paragraph: EMPTY_PARAGRAPH }] } } } };
}

/** An empty paragraph like `paragraph`: its properties and its mark's, without what records a change. */
function emptyParagraphLike(paragraph: TextParagraph): TextParagraph {
    // An end left out is a mark of no properties.
    const mark = paragraph.end !== undefined && paragraph.end !== "none" ? paragraph.end.mark.properties.props : [];
    return {
        properties: { props: paragraph.properties.props },
        end: { mark: { properties: { props: mark } } },
        spans: [],
    };
}

const EMPTY_PARAGRAPH: TextParagraph = {
    properties: { props: [] },
    end: { mark: { properties: { props: [] } } },
    spans: [],
};

/** `value` without `keys`. */
function without<T extends object, K extends keyof T>(value: T, keys: readonly K[]): Omit<T, K> {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>;
}

/**
 * Where row `id` is among `rows`, held by `parent`, or by what holds the list
 * of rows it's in, however deep: that list's holder, the row's index in it,
 * and the row.
 */
function slotOf(
    rows: readonly TableRow[],
    id: string,
    parent: string | null,
): { parent: string | null; index: number; row: TableRegularRow } | undefined {
    for (const [index, row] of rows.entries()) {
        if ("regular" in row && row.regular.id === id) return { parent, index, row: row.regular };
        for (const [list, held] of listsOf(row)) {
            const found = slotOf(held, id, list);
            if (found) return found;
        }
    }
    return undefined;
}

/** The story of each cell of `table`, row by row, those a content control, custom XML or a data binding holds too. */
export function cellStoriesOf(table: Table): TextStory[] {
    return [...gridRowsOf(table.rows)].flatMap(({ cells }) =>
        gridCellsOf(cells).flatMap((cell) => bodyStory(cell.body) ?? []),
    );
}

/**
 * The story of each cell of `table` that holds its own content, row by row,
 * as the engine reads them in order: short of a cell a merge covers, across or
 * down, and of one past the grid's last column.
 */
export function contentStoriesOf(table: Table): TextStory[] {
    return [...gridRowsOf(table.rows)].flatMap(({ cells, properties }) => {
        const before = properties?.gridBefore ?? 0;
        return gridCellsOf(cells).flatMap((cell, index) =>
            cell.horizontal === "merged" || cell.vertical === "merged" || before + index >= table.columns.length
                ? []
                : (bodyStory(cell.body) ?? []),
        );
    });
}

/** The rows of the grid `rows` hold, in order, however deep, a data binding's too, as the engine counts them. */
function* gridRowsOf(rows: readonly TableRow[]): Generator<TableRegularRow> {
    for (const row of rows) {
        if ("regular" in row) yield row.regular;
        else for (const [, held] of listsOf(row)) yield* gridRowsOf(held);
    }
}

/** The lists of rows `row` holds, each by the id of what holds it: none for a regular row. */
function listsOf(row: TableRow): [string, readonly TableRow[]][] {
    if ("control" in row) return [[row.control.id, row.control.rows ?? []]];
    if ("customXml" in row) return [[row.customXml.id, row.customXml.rows ?? []]];
    if (!("binding" in row)) return [];
    const { binding } = row;
    if ("repeat" in binding) return [[binding.repeat.id, binding.repeat.rows ?? []]];
    if ("condition" in binding) return [[binding.condition.id, binding.condition.rows ?? []]];
    const { options = [], otherwise } = binding.choice;
    const lists: [string, readonly TableRow[]][] = options.map((option) => [option.id, option.rows ?? []]);
    if (otherwise) lists.push([otherwise.id, otherwise.rows ?? []]);
    return lists;
}

/** A merged cell of a table, as a read gives it: its top-left cell, counting from 1, and how many rows and columns it takes. */
export interface MergeRead {
    row: number;
    column: number;
    rows: number;
    columns: number;
}

/**
 * The merged cells of `table`, row by row: each by its top-left cell, as the
 * table tools number them, and how many rows and columns it takes.
 */
export function mergesOf(table: Table): MergeRead[] {
    return regularRowsOf(table.rows).flatMap(({ cells }, r) =>
        cells.flatMap((cell, c) => {
            // A cell a merge covers on either axis isn't one's top left, though it starts a run on the other.
            if (cell.horizontal === "merged" || cell.vertical === "merged") return [];
            const rows = spanOf(cell.vertical);
            const columns = spanOf(cell.horizontal);
            return rows > 1 || columns > 1 ? [{ row: r + 1, column: c + 1, rows, columns }] : [];
        }),
    );
}

/** How many tracks a merge starting here takes: one where none starts. */
function spanOf(merge: TableCellMerge | undefined): number {
    return merge && merge !== "merged" ? Math.max(1, merge.origin) : 1;
}

/** The cells of `cells`, in the grid's order, those in a content control or custom XML among them. */
function gridCellsOf(cells: readonly TableCell[]): TableRegularCell[] {
    return cells.flatMap((cell): TableRegularCell[] => {
        if ("regular" in cell) return [cell.regular];
        if ("control" in cell) return gridCellsOf(cell.control.cells ?? []);
        return gridCellsOf(cell.customXml.cells ?? []);
    });
}

/**
 * The command deleting `grid`'s rows numbered `rows`, counting from 1, each
 * once. Rejects as `rowAt` does, and with a `whole_table` `ToolError` for
 * every row: a table keeps at least one.
 */
export function rowsDeleted(grid: TableGrid, rows: readonly number[]): TableCommand {
    const ids = [...new Set(rows.map((n) => rowAt(grid, n).id))];
    if (ids.length === grid.rows.length) throw wholeTable(grid, "row");
    return { deleteRows: { rows: ids } };
}

/** The command deleting `grid`'s columns numbered `columns`, as `rowsDeleted` deletes rows. */
export function columnsDeleted(grid: TableGrid, columns: readonly number[]): TableCommand {
    const ids = [...new Set(columns.map((n) => columnAt(grid, n)))];
    if (ids.length === grid.columns.length) throw wholeTable(grid, "column");
    return { deleteColumns: { columns: ids } };
}

function wholeTable(grid: TableGrid, part: string): ToolError {
    return new ToolError(
        "whole_table",
        `That's every ${part} of ${grid.name}: a table keeps at least one, and ${grid.whole}.`,
    );
}

/** `n` `things`: "1 row", "3 rows". */
function count(n: number, thing: string): string {
    return `${n} ${thing}${n === 1 ? "" : "s"}`;
}

/** `text` with its first letter a capital. */
function capital(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The text of each cell of `table`, row by row, as `text` reads each: as {@link storyText} does by default. */
export function tableText(table: Table, text: (story: TextStory) => string = storyText): string[][] {
    return rowsOf(table.rows).map(({ cells }) => cells.map((cell) => text(cell)));
}

/** A table's cell as a read gives it: its text, and where that is, as a `source`, where it says anything. */
export interface CellRead {
    text: string;
    source?: string;
}

/**
 * Each cell of `table`, row by row, as a read gives it: its text, as `text`
 * reads each, and where it says anything, where that is: the cell's story,
 * and the rest of `where`, such as the slide the table is on.
 */
export function tableCells(
    table: Table,
    text: (story: TextStory) => string = storyText,
    where: TextSource = {},
): CellRead[][] {
    return rowsOf(table.rows).map(({ cells }) =>
        cells.map((story) => {
            const said = text(story);
            return said.trim() ? { text: said, source: sourceUri({ ...where, story: story.id }) } : { text: said };
        }),
    );
}

/** The rows of `rows`, those inside a content control, custom XML or a row binding place among them. */
function rowsOf(rows: readonly TableRow[]): Row[] {
    return regularRowsOf(rows).map(({ row, cells }) => ({
        id: row.id,
        cells: cells.flatMap((cell) => {
            const story = bodyStory(cell.body);
            return story ? [story] : [];
        }),
    }));
}

/**
 * The rows of `rows` as the model holds them, each with its cells, as the
 * table tools number them, counting from 1 in order: those inside a content
 * control, custom XML or a row binding place among them, as the engine
 * counts them, a choice's every option's.
 */
export function regularRowsOf(rows: readonly TableRow[]): { row: TableRegularRow; cells: TableRegularCell[] }[] {
    return [...gridRowsOf(rows)].map((row) => ({ row, cells: regularCellsOf(row.cells) }));
}

/** The cells of `cells`, those inside a content control or custom XML among them. */
function regularCellsOf(cells: readonly TableCell[]): TableRegularCell[] {
    return cells.flatMap((cell): TableRegularCell[] => {
        if ("regular" in cell) return [cell.regular];
        if ("control" in cell) return regularCellsOf(cell.control.cells ?? []);
        return regularCellsOf(cell.customXml.cells ?? []);
    });
}
