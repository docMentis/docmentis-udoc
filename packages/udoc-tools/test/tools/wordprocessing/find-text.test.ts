/**
 * `find_text` in a Word document: each match with its page and the path to its
 * text, as the editing tools take it, read from the selection the engine
 * makes of it: a section's text, a table cell's in it, a text box's, a table's
 * in a cell, a step a level; none for a match in a header; and, live, what it
 * finds in the demo's sample document, each path reaching the text matched.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchMatch, TextBlock, TextSpan, TextStory, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import type * as z from "zod";

import { callTool } from "../../../src/call.ts";
import type { wordprocessingFindText } from "../../../src/tools/wordprocessing/find-text.ts";
import { readTextAt } from "../../../src/tools/wordprocessing/address.ts";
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

/** A drawing `id` in the text, of text box `t` saying `text`. */
function textBox(id: string, text: string): TextSpan {
    return {
        drawing: {
            id,
            extents: { width: 1, height: 1 },
            tree: { root: shape("t", "Text Box 1", { text: [text] }) },
        },
    } as unknown as TextSpan;
}

/**
 * A document whose section `section0` holds a paragraph, a table and a
 * paragraph with a text box `box`, and whose search finds a match for each of
 * `selections`, on page 2, the engine selecting it so. The table's cell 2, 1
 * holds `Q3` from 0 to 2, table `inner` at 3, and text box `celled` at 4.
 */
function searching(selections: (UDocSelection | undefined)[]): WasmSession {
    const outer = table([["Quarter"], ["Q3"]]);
    const cell = (outer.rows[1] as { regular: { cells: { regular: { body: { content: { story: TextStory } } } }[] } })
        .regular.cells[0]!.regular.body.content.story;
    (cell.blocks as TextBlock[]).push(
        { table: { table: { ...table([["Q3"]]), id: "inner" } } } as unknown as TextBlock,
        paragraph([textBox("celled", "Q3")]),
    );
    const session = documentSession(
        [
            [
                paragraph("Q3 results"),
                { table: { table: outer } } as unknown as TextBlock,
                paragraph([textBox("box", "In Q3")]),
            ],
        ],
        [],
        [],
        { headers: { h: [paragraph("Q3 draft")] } },
    );
    const matches: SearchMatch[] = selections.map((_, index) => ({
        location: { start: [index], end: [index] },
        plane: 0,
        page: 1,
        quads: [],
        context: ["", "Q3", ""],
        partial: false,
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

/** `selection` in the text of cell 2, 1 of the table at 11 in section `section0`. */
function inCell(selection: unknown): UDocSelection {
    return inSection({
        table: {
            story: "s",
            offset: 11,
            table: { cellText: { table: "table", cell: { row: "r1", column: "c0" }, text: selection } },
        },
    });
}

test("a match comes with the path to its text, a step a level, a header's by its id; none for what's selected whole", async () => {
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
        inCell({
            table: {
                story: "s",
                offset: 3,
                table: { cellText: { table: "inner", cell: { row: "r0", column: "c0" }, text: range(0, 2) } },
            },
        }),
        inCell({ drawing: { story: "s", offset: 4, shape: { shapeText: ["t", range(0, 2)] } } }),
        // A cell selected whole, and a drawing that's gone.
        inSection({
            table: {
                story: "s",
                offset: 11,
                table: {
                    cells: { table: "table", anchor: { row: "r0", column: "c0" }, focus: { row: "r0", column: "c0" } },
                },
            },
        }),
        inSection({ drawing: { story: "s", offset: 13, shape: { shapeText: ["t", range(0, 2)] } } }),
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
    const cell = { table: "table", row: 2, column: 1 };
    assert.deepEqual(matches, [
        { ...said, at: [{ section: "section0" }], ...at, source },
        { ...said, at: [{ section: "section0" }, cell], ...at, source },
        {
            ...said,
            at: [{ section: "section0" }, { drawing: "box", shape: "t" }],
            start: { offset: 3 },
            end: { offset: 5 },
            source: "udoc:text?story=s&start=3&end=5&page=2",
        },
        { ...said, at: [{ section: "section0" }, cell, { table: "inner", row: 1, column: 1 }], ...at, source },
        { ...said, at: [{ section: "section0" }, cell, { drawing: "celled", shape: "t" }], ...at, source },
        { ...said, source: "udoc:text?page=2" },
        { ...said, source },
        // A header's text, by the header's id, which read_text takes.
        { ...said, at: [{ header: "h" }], ...at, source },
        { ...said, source: "udoc:text?page=2" },
    ]);
});

test("live: text is found on a Word document's pages, each match's path reaching it", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const matches = (await callTool(session, "find_text", { query: "Artemis" })).matches as Matches;
        assert.equal(matches.length, 32);
        const { page, before, text, after } = matches[0]!;
        assert.deepEqual({ page, before, text, after }, { page: 1, before: "", text: "Artemis", after: " Program" });
        let cells = 0;
        for (const match of matches) {
            assert.ok(match.at && match.start && match.end, JSON.stringify(match));
            if (match.at.length > 1) cells++;
            const { story } = readTextAt(session, match.at);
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
