import type { Table, TableCellProperties, TableProperties, TableRowProperties } from "@docmentis/udoc-wasm";

/** What every cell of a new table, and every row, starts with, and how wide each of its columns is. */
export interface NewTable {
    readonly rows: number;
    readonly columns: number;
    /** Each column's width, in points. */
    readonly width: number;
    readonly properties: TableProperties;
    /** Each row's properties, or none of its own. */
    readonly row?: TableRowProperties;
    readonly cell: TableCellProperties;
}

/**
 * A new table of `rows` × `columns` empty cells, its columns alike, as each
 * doc type's Insert Table builds one: each cell an empty paragraph. Its ids
 * are minted as the engine's builder mints them: the table's, its columns',
 * then each row's and its cells' stories.
 */
export function newTable({ rows, columns, width, properties, row, cell }: NewTable, mint: () => string): Table {
    return {
        id: mint(),
        properties,
        columns: Array.from({ length: columns }, () => ({ id: mint(), width })),
        rows: Array.from({ length: rows }, () => ({
            regular: {
                id: mint(),
                ...(row ? { properties: row } : {}),
                cells: Array.from({ length: columns }, () => ({
                    regular: {
                        properties: cell,
                        body: {
                            properties: {},
                            content: {
                                story: {
                                    id: mint(),
                                    blocks: [{ paragraph: { properties: { props: [] }, spans: [] } }],
                                },
                            },
                        },
                    },
                })),
            },
        })),
    } as Table;
}
