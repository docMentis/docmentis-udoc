/**
 * `find_text` in a Word document: each match with its page and its address,
 * as the editing tools take it, read from the selection the engine makes of
 * it: a section's text, a table cell's in it, a text box's; none for a match
 * in a header; and, live, what it finds in the demo's sample document, each
 * address saying the text matched.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchMatch, TextBlock, TextSpan, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import type * as z from "zod";

import { callTool } from "../../../src/call.ts";
import type { wordprocessingFindText } from "../../../src/tools/wordprocessing/find-text.ts";
import { sectionTextAt } from "../../../src/tools/wordprocessing/address.ts";
import { parseSource } from "../../../src/source.ts";
import { readUnits } from "../../../src/text.ts";
import { live, withSample } from "../../live.ts";
import { documentSession, paragraph, shape, table } from "../../model.ts";

/** The matches Word's `find_text` gives, which other doc types' give others of. */
type Matches = z.output<typeof wordprocessingFindText.output>["matches"];

/** A text selection from `anchor` to `focus`. */
function range(anchor: number, focus: number) {
    return { range: { story: "s", anchor: { offset: anchor }, focus: { offset: focus } } };
}

/**
 * A document whose section `section0` holds a paragraph, a table and a
 * paragraph with a text box `box`, and whose search finds a match for each of
 * `selections`, on page 2, the engine selecting it so.
 */
function searching(selections: (UDocSelection | undefined)[]): WasmSession {
    const session = documentSession([
        [
            paragraph("Q3 results"),
            { table: { table: table([["Quarter"], ["Q3"]]) } } as unknown as TextBlock,
            paragraph([
                {
                    drawing: {
                        id: "box",
                        extents: { width: 1, height: 1 },
                        tree: { root: shape("t", "Text Box 1", { text: ["In Q3"] }) },
                    },
                },
            ] as unknown as TextSpan[]),
        ],
    ]);
    const matches: SearchMatch[] = selections.map((_, index) => ({
        location: { start: [index], end: [index] },
        plane: 0,
        page: 1,
        quads: [],
        context: ["", "Q3", ""],
    }));
    return Object.assign(session, {
        search: () => ({ matches, next: null }),
        searchMatchSelection: ({ start: [index] }: SearchMatch["location"]) => selections[index!],
    });
}

/** `selection` in section `section0`'s text, as the engine makes it of a match. */
function inSection(selection: unknown): UDocSelection {
    return { wordprocessing: { sectionText: { section: "section0", selection } } } as UDocSelection;
}

test("a match comes with its address: a section's text, a cell's, a text box's; none in a header", async () => {
    // `Q3 results` runs from 0 to 10, the table is at 11, and the text box at 12.
    const session = searching([
        inSection(range(2, 0)),
        inSection({
            table: {
                story: "s",
                offset: 11,
                table: { cellText: { table: "table", cell: { row: "r1", column: "c0" }, text: range(0, 2) } },
            },
        }),
        inSection({ drawing: { story: "s", offset: 12, shape: { shapeText: ["t", range(3, 5)] } } }),
        {
            wordprocessing: { headerText: { section: "section0", header: "h", selection: range(0, 2) } },
        } as UDocSelection,
        undefined,
    ]);
    const { matches } = await callTool(session, "find_text", { query: "Q3" });
    const said = { page: 2, before: "", text: "Q3", after: "" };
    const at = { start: { offset: 0 }, end: { offset: 2 } };
    // Where each is: the story its text is in, the range of it, and its page.
    const source = "udoc:text?story=s&start=0&end=2&page=2";
    assert.deepEqual(matches, [
        { ...said, section: "section0", ...at, source },
        { ...said, section: "section0", table: "table", row: 2, column: 1, ...at, source },
        {
            ...said,
            section: "section0",
            drawing: "box",
            start: { offset: 3 },
            end: { offset: 5 },
            source: "udoc:text?story=s&start=3&end=5&page=2",
        },
        // A header's text has no address, but is in a story still.
        { ...said, source },
        { ...said, source: "udoc:text?page=2" },
    ]);
});

test("live: text is found on a Word document's pages, each match's address saying it", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const matches = (await callTool(session, "find_text", { query: "Artemis" })).matches as Matches;
        assert.equal(matches.length, 32);
        const { page, before, text, after } = matches[0]!;
        assert.deepEqual({ page, before, text, after }, { page: 1, before: "", text: "Artemis", after: " Program" });
        let cells = 0;
        for (const match of matches) {
            assert.ok(match.section && match.start && match.end, JSON.stringify(match));
            if (match.table !== undefined) cells++;
            const { story } = sectionTextAt(session, { ...match, section: match.section });
            assert.equal(readUnits(story!).slice(match.start.offset, match.end.offset).join(""), match.text);
            // Where it is names the same text, by its story, and the page.
            assert.deepEqual(parseSource(match.source), {
                story: story!.id,
                start: match.start.offset,
                end: match.end.offset,
                page: match.page,
            });
        }
        assert.ok(cells > 0, "some are in a table's cells");
        const many = await callTool(session, "find_text", { query: "e" });
        assert.equal(many.matches.length, 100);
        assert.equal(many.more, true);
    });
});
