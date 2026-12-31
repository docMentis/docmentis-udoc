/**
 * `get_structure` in a workbook, a PDF and an image. A workbook's sheets, each
 * with its used range, its frozen panes, its tables and its drawings where
 * the file anchors them, and the names it defines; a PDF's pages' sizes, its
 * bookmarks with their pages and what else it holds; an image's pages with
 * their resolution; and, live, the structure of each of the demo's samples.
 * A presentation's and a Word document's have their own tests.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type {
    Destination,
    GridDrawingAnchor,
    GridDrawingMarker,
    GridTable,
    OutlineItem,
    ShapeNode,
    WasmSession,
    WorksheetView,
} from "@docmentis/udoc-wasm";

import { callTool } from "../../src/call.ts";
import { numbered } from "../../src/tools/portable/get-structure.ts";
import { live, withSample } from "../live.ts";
import { VERSION } from "../model.ts";

/** A stand-in session on a document of `docType` whose model holds `root`, and whose doc type's reads are `reads`. */
function standIn(docType: string, root: object, reads: object = {}): WasmSession {
    return {
        docType: () => docType,
        frontier: () => VERSION,
        fontStandIns: () => [],
        [docType]: { model: { root }, ...reads },
    } as unknown as WasmSession;
}

/** What a stand-in sheet holds: a chartsheet has no cells. */
interface StandInSheet {
    chartsheet?: boolean;
    usedRange?: string;
    views?: Partial<WorksheetView>[];
    tables?: Partial<GridTable>[];
    fixedContent?: string[];
    anchors?: GridDrawingAnchor[];
}

/**
 * A stand-in sheet's reads. Its row `rN` and its column `cN` are the Nth,
 * counting from 0, and a row or a column `gone` is no longer there.
 */
function sheetReads(sheet: StandInSheet) {
    const letters = (n: number) => String.fromCharCode(65 + n);
    return {
        drawing: { dump: () => (sheet.anchors ? { id: "drawing", anchors: sheet.anchors } : undefined) },
        cellRef: (address: string) => {
            assert.equal(address, "A1");
            return sheet.chartsheet ? undefined : { row: "r0", column: "c0" };
        },
        cellAddress: ({ row, column }: { row: string; column: string }) =>
            row === "gone" || column === "gone"
                ? undefined
                : `${letters(Number(column.slice(1)))}${Number(row.slice(1)) + 1}`,
        usedRange: () => sheet.usedRange,
        views: () => sheet.views ?? [],
        tables: { dump: () => sheet.tables ?? [] },
        fixedContent: () => sheet.fixedContent ?? [],
    };
}

/** A drawing marker at the Nth column and row, `offsets` into them. */
const marker = (column: number | "gone", row: number | "gone", offsets: [number, number] = [0, 0]): GridDrawingMarker =>
    ({
        column: column === "gone" ? column : `c${column}`,
        columnOffset: offsets[0],
        row: row === "gone" ? row : `r${row}`,
        rowOffset: offsets[1],
    }) as GridDrawingMarker;

/** An anchor of `node`, named `name`, placed at `placement`. */
function anchor(
    id: string,
    node: "chart" | "picture" | "shape",
    name: string,
    placement: object,
    more: { hidden?: boolean; description?: string } = {},
): GridDrawingAnchor {
    const nonVisual = { name, ...more };
    const root =
        node === "chart" ? { graphicFrame: { nonVisual, graphic: { chart: "chart" } } } : { [node]: { nonVisual } };
    return { id, placement, tree: { root: root as unknown as ShapeNode } } as GridDrawingAnchor;
}

/** A table of `name` from the Nth column and row to the Mth. */
const table = (
    name: string,
    [c0, r0, c1, r1]: (number | "gone")[],
    made: Partial<GridTable> = {},
): Partial<GridTable> =>
    ({
        displayName: name,
        range: { firstRow: `r${r0}`, firstCol: `c${c0}`, lastRow: r1 === "gone" ? r1 : `r${r1}`, lastCol: `c${c1}` },
        headerRowCount: 0,
        totalsRowCount: 0,
        columns: [],
        ...made,
    }) as Partial<GridTable>;

test("a workbook's sheets, each with its used range, frozen panes, tables and drawings, and its names", async () => {
    const extents = { width: 144, height: 72 };
    const sheets: Record<string, StandInSheet> = {
        a: {
            usedRange: "A1:F120",
            views: [
                {
                    topLeftCell: null,
                    pane: { state: { frozen: { row: "r1", column: null } } } as WorksheetView["pane"],
                },
            ],
            tables: [
                table("Sales", [0, 0, 3, 39], {
                    headerRowCount: 1,
                    totalsRowCount: 1,
                    columns: ["Region", "Q1", "Q2", "Q3"].map((name) => ({ name })) as GridTable["columns"],
                }),
                table("Raw", [5, 0, 5, 8]),
                // A table whose last row is gone.
                table("Gone", [0, 0, 0, "gone"]),
            ],
            fixedContent: ["pivotTable"],
            anchors: [
                // Its far corner on a cell's top-left edge: the box ends in the cell before.
                anchor("d1", "chart", "Chart 1", {
                    twoCell: { from: marker(7, 1), to: marker(14, 18), editAs: "twoCell" },
                }),
                anchor("d2", "shape", "Box 2", {
                    twoCell: { from: marker(2, 2), to: marker(4, 5, [3, 4]), editAs: "twoCell" },
                }),
                // Its rows are gone.
                anchor(
                    "d3",
                    "shape",
                    "Line 3",
                    { twoCell: { from: marker(2, "gone"), to: marker(4, "gone"), editAs: "twoCell" } },
                    { hidden: true },
                ),
                anchor(
                    "d4",
                    "picture",
                    "Picture 4",
                    { oneCell: { from: marker(1, 2), extents } },
                    { description: " Our logo " },
                ),
                anchor("d5", "shape", "Shape 5", { absolute: { position: { x: 10, y: 20 }, extents } }),
                // Once it keeps its size, its far corner places it no more.
                anchor("d6", "picture", "Picture 6", {
                    twoCell: { from: marker(0, 0), to: marker(9, 9), editAs: { oneCell: { kept: extents } } },
                }),
            ],
        },
        b: {
            // Scrolled one column right: columns B and C stay in view.
            views: [
                {
                    topLeftCell: { row: "r0", column: "c1" },
                    pane: { state: { frozenSplit: { row: null, column: "c3" } } } as WorksheetView["pane"],
                },
            ],
        },
        c: {
            chartsheet: true,
            anchors: [anchor("d7", "chart", "Chart 1", { absolute: { position: { x: 0, y: 0 }, extents } })],
        },
    };
    const session = standIn("spreadsheet", {
        sheetList: () => ({
            sheets: [
                { id: "a", name: "Data", state: "visible" },
                { id: "b", name: "Calc", state: "hidden" },
                { id: "c", name: "Trend", state: "veryHidden" },
            ],
        }),
        definedNames: () => [
            { name: "Total", sheet: null, formula: { text: "Data!$B$10" }, hidden: false },
            { name: "_xlnm.Print_Area", sheet: "a", formula: { text: "Data!$A$1:$F$20" }, hidden: false },
            { name: "_xlnm._FilterDatabase", sheet: "a", formula: { text: "Data!$A$1:$F$20" }, hidden: true },
        ],
    });
    (session.spreadsheet.model as unknown as { sheet: (id: string) => unknown }).sheet = (id) =>
        sheetReads(sheets[id]!);
    // The first sheet's tab is red; the others' are in no color.
    (session as unknown as { planeTabColor: (index: number) => unknown }).planeTabColor = (index) =>
        index === 0 ? { r: 255, g: 0, b: 0 } : undefined;
    assert.deepEqual(await callTool(session, "get_structure", {}), {
        sheets: [
            {
                n: 1,
                name: "Data",
                tabColor: "#FF0000",
                usedRange: "A1:F120",
                frozen: { rows: 1 },
                tables: [
                    { name: "Sales", range: "A1:D40", headers: ["Region", "Q1", "Q2", "Q3"], totalsRow: true },
                    { name: "Raw", range: "F1:F9" },
                ],
                pivotTables: true,
                // Each told as any shape is, then where the file anchors it.
                drawings: [
                    { id: "d1", name: "Chart 1", kind: "chart", cells: "H2:N18" },
                    { id: "d2", name: "Box 2", kind: "shape", cells: "C3:E6" },
                    { id: "d3", name: "Line 3", kind: "shape", hidden: true },
                    { id: "d4", name: "Picture 4", kind: "picture", alt: "Our logo", cell: "B3", ...extents },
                    { id: "d5", name: "Shape 5", kind: "shape", x: 10, y: 20, ...extents },
                    { id: "d6", name: "Picture 6", kind: "picture", cell: "A1", ...extents },
                ],
            },
            { n: 2, name: "Calc", hidden: true, frozen: { columns: 2 } },
            {
                n: 3,
                name: "Trend",
                hidden: true,
                chartsheet: true,
                drawings: [{ id: "d7", name: "Chart 1", kind: "chart", x: 0, y: 0, ...extents }],
            },
        ],
        names: [
            { name: "Total", formula: "Data!$B$10" },
            { name: "Print_Area", sheet: "Data", formula: "Data!$A$1:$F$20" },
        ],
        version: VERSION,
    });
});

/** What a stand-in PDF holds. */
interface StandInPdf {
    catalog?: object;
    /** Each page's MediaBox width and height, and its rotation, by its id. */
    pages?: Record<string, [number, number, string?]>;
    outline?: OutlineItem[];
    named?: Record<string, object>;
}

/** A stand-in session on a PDF of `pdf`, its pages' boxes read and none of their content. */
function pdfSession(pdf: StandInPdf): WasmSession {
    const pages = pdf.pages ?? {};
    const ids = Object.keys(pages);
    const portable = {
        resolveDestination: (to: Destination) => {
            if ("named" in to) return pdf.named?.[to.named];
            return "explicit" in to && ids.includes(to.explicit.page) ? to : undefined;
        },
        model: {
            root: {
                dump: () => ({
                    outline: pdf.outline ? "outline" : null,
                    acroForm: null,
                    optionalContentProperties: null,
                    markInfo: null,
                    ...pdf.catalog,
                }),
                pageIds: () => ids,
                pageIndexById: (id: string) => (ids.includes(id) ? ids.indexOf(id) : undefined),
            },
            page: (id: string) => ({
                dump: () => {
                    const [width, height, rotation = "none"] = pages[id]!;
                    return { id, mediaBox: { x0: 0, y0: 0, x1: width, y1: height }, rotation };
                },
            }),
            outline: { dump: () => ({ items: pdf.outline ?? [] }) },
        },
    };
    return { docType: () => "portable", frontier: () => VERSION, portable } as unknown as WasmSession;
}

/** An outline item going `to` by its action or its destination, with `children` under it. */
const item = (title: string, to: { action?: object; destination?: object }, children: OutlineItem[] = []) =>
    ({ title, action: to.action ?? null, destination: to.destination ?? null, children }) as OutlineItem;

const explicit = (page: string) => ({ explicit: { page, view: "fit" } });

test("a PDF's page sizes, turned as they show, its bookmarks with their pages, and what else it holds", async () => {
    const full = pdfSession({
        catalog: {
            acroForm: "f",
            optionalContentProperties: "l",
            markInfo: { marked: true, userProperties: false, suspects: false },
        },
        pages: {
            p1: [612, 792],
            p2: [612, 792, "clockwise180"],
            p3: [612, 792],
            // A quarter turn shows a page on its side.
            p4: [612, 792, "clockwise90"],
            p5: [612, 792],
        },
        outline: [
            item("Contents", { destination: explicit("p1") }, [
                // A named destination, through the document's, followed by a go-to action.
                item("Scans", { action: { kind: { goTo: { destination: { named: "scans" } } }, next: [] } }),
            ]),
            item("Website", {
                action: { kind: { uri: { uri: "https://example.com", isMap: false } }, next: [] },
            }),
            item("Deleted", { destination: explicit("p9") }),
            item("Unnamed", { destination: { named: "nowhere" } }),
        ],
        named: { scans: explicit("p2") },
    });
    assert.deepEqual(await callTool(full, "get_structure", {}), {
        pages: 5,
        pageSizes: [
            { pages: "1-3, 5", width: 612, height: 792 },
            { pages: "4", width: 792, height: 612 },
        ],
        bookmarks: [
            { title: "Contents", page: 1, bookmarks: [{ title: "Scans", page: 2 }] },
            { title: "Website" },
            { title: "Deleted" },
            { title: "Unnamed" },
        ],
        form: true,
        layers: true,
        tagged: true,
        version: VERSION,
    });
    // Marked as not following tagged PDF's conventions.
    const plain = pdfSession({
        catalog: { markInfo: { marked: false, userProperties: false, suspects: false } },
        pages: { p1: [612, 792] },
    });
    assert.deepEqual(await callTool(plain, "get_structure", {}), {
        pages: 1,
        pageSizes: [{ pages: "1", width: 612, height: 792 }],
        version: VERSION,
    });
});

test("pages by number, runs joined as people write them", () => {
    assert.equal(numbered([1, 2, 3, 5, 7, 8]), "1-3, 5, 7-8");
    assert.equal(numbered([4]), "4");
    assert.equal(numbered([]), "");
});

test("an image's pages, each with its size in pixels and the resolution its file gives", async () => {
    // Its size as it shows, in points: 1200 by 800 pixels at 300 to the inch, and 640 by 480 at 96.
    const pages = [
        {
            id: "a",
            width: 1200,
            height: 800,
            dpi: [300, 300],
            size: { width: 288, height: 192 },
            imageRotation: "none",
        },
        { id: "b", width: 640, height: 480, dpi: null, size: { width: 480, height: 360 }, imageRotation: "none" },
    ];
    const session = standIn("image", { pageInfoByIndex: (index: number) => pages[index] });
    assert.deepEqual(await callTool(session, "get_structure", {}), {
        pages: [
            { n: 1, width: 1200, height: 800, dpi: { x: 300, y: 300 } },
            { n: 2, width: 640, height: 480 },
        ],
        version: VERSION,
    });
});

test("live: the structure of each of the demo's samples", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        assert.deepEqual(await callTool(session, "get_structure", {}), {
            sheets: [{ n: 1, name: "6-Month Schedule", usedRange: "A1:Z27" }],
            names: [{ name: "Print_Titles", sheet: "6-Month Schedule", formula: "'6-Month Schedule'!$A:$B" }],
            version: session.frontier(),
        });
    });
    await withSample("pdf/nasa-hubble-focus-black-holes-ebook.pdf", async (session) => {
        assert.deepEqual(await callTool(session, "get_structure", {}), {
            pages: 51,
            pageSizes: [{ pages: "1-51", width: 627.84, height: 891.842 }],
            bookmarks: [
                { title: "Cover", page: 1 },
                { title: "Table of Contents", page: 2 },
                { title: "About the Hubble Space Telescope", page: 3 },
                { title: "Introduction", page: 5 },
                { title: "Chapter 1: Hunting Elusive Black Holes", page: 8 },
                { title: "Chapter 2: Black Holes: Agents of Change", page: 19 },
                { title: "Chapter 3: Black Holes Behaving Oddly", page: 29 },
                { title: "Chapter 4: Black Hole Neighbors", page: 40 },
                { title: "Summary", page: 48 },
                { title: "More Information", page: 49 },
                { title: "Credits", page: 50 },
            ],
            tagged: true,
            version: session.frontier(),
        });
    });
    // The png's pHYs chunk says 984 pixels a metre.
    await withSample("image/pillars-of-creation.png", async (session) => {
        assert.deepEqual(await callTool(session, "get_structure", {}), {
            pages: [{ n: 1, width: 1155, height: 2000, dpi: { x: 24.9936, y: 24.9936 } }],
            version: session.frontier(),
        });
    });
});
