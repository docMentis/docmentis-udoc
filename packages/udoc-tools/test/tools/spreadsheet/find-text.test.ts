/**
 * `find_text` in a workbook: each match named by its sheet and its cell, and,
 * live, what it finds in the demo's sample.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchMatch, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/**
 * A stand-in workbook of two sheets, whose search finds a match on each of
 * `planes`: in B3 on "Budget", and on "Actuals" in a cell gone by the time
 * it's named.
 */
function workbook(...planes: number[]): WasmSession {
    return {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        search: () => ({
            matches: planes.map(
                (plane): SearchMatch => ({
                    location: { start: [plane], end: [plane] },
                    plane,
                    page: 0,
                    quads: [],
                    context: ["Q3 ", "forecast", ""],
                    partial: false,
                }),
            ),
            next: null,
        }),
        searchMatchSelection: ({ start: [plane] }: SearchMatch["location"]): UDocSelection | undefined =>
            plane === 0
                ? {
                      spreadsheet: {
                          cells: {
                              sheet: "0-1",
                              ranges: [],
                              activeRange: 0,
                              activeCell: { row: "0-3", column: "0-2" },
                              entry: null,
                          },
                      },
                  }
                : undefined,
        planeName: (plane: number) => ["Budget", "Actuals"][plane],
        spreadsheet: { model: { sheet: () => ({ cellAddress: () => "B3" }) } },
    } as unknown as WasmSession;
}

test("a match is named by its sheet and its cell", async () => {
    const { matches } = await callTool(workbook(0), "find_text", { query: "forecast" });
    assert.deepEqual(matches, [{ sheet: "Budget", cell: "B3", before: "Q3 ", text: "forecast", after: "" }]);
});

test("a match in no cell fails the call as the tool's fault", async () => {
    await assert.rejects(callTool(workbook(0, 1), "find_text", { query: "forecast" }), {
        code: "internal",
        message: "A match isn't in a cell of a sheet.",
    });
});

test("live: text is found in a workbook's cells", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const { matches, more } = await callTool(session, "find_text", { query: "2026" });
        assert.equal(matches.length, 5);
        assert.equal(more, false);
        assert.deepEqual(matches.slice(0, 3), [
            {
                sheet: "6-Month Schedule",
                cell: "B1",
                before: "…Schedule starting January ",
                text: "2026",
                after: " (generated 3/27/2026)",
            },
            { sheet: "6-Month Schedule", cell: "B1", before: "…2026 (generated 3/27/", text: "2026", after: ")" },
            { sheet: "6-Month Schedule", cell: "B2", before: "FY", text: "2026", after: "" },
        ]);
    });
});
