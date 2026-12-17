/**
 * `find_text` in a presentation: each match with its slide's number and the
 * path to its text, as the editing tools take it, read from the selection the
 * engine makes of it: a shape's text, a table cell's, the speaker notes'; none
 * for a match outside a text or in a shape that's gone; and, live, what it
 * finds in the demo's sample presentation, each path reaching the text matched.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchMatch, ShapeSelection, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";

import type * as z from "zod";

import { callTool } from "../../../src/call.ts";
import type { presentationFindText } from "../../../src/tools/presentation/find-text.ts";
import { slideTextAt } from "../../../src/tools/presentation/address.ts";
import { parseSource } from "../../../src/source.ts";
import { readUnits } from "../../../src/text.ts";
import { live, withSample } from "../../live.ts";
import { presentationStructure, shape, slidesSession, tableFrame } from "../../model.ts";

/** The matches presentation's `find_text` gives, which other doc types' give others of. */
type Matches = z.output<typeof presentationFindText.output>["matches"];

/** A text selection of `story` from `anchor` to `focus`. */
function range(anchor: number, focus: number) {
    return { range: { story: "s", anchor: { offset: anchor }, focus: { offset: focus } } };
}

/** A presentation whose search finds a match for each of `selections`, the engine selecting it so. */
function searching(selections: (UDocSelection | undefined)[]): WasmSession {
    const session = slidesSession([
        {
            id: "s1",
            shapes: [
                shape("title", "Title 1", { text: ["Q3 Results"] }),
                tableFrame("table", "Table 2", [
                    ["Quarter", "Revenue"],
                    ["Q3", "12"],
                ]),
            ],
            notes: [shape("body", "Notes Placeholder 2", { placeholder: "body", text: ["Say Q3"] })],
        },
    ]);
    const matches: SearchMatch[] = selections.map((_, index) => ({
        location: { start: [index], end: [index] },
        plane: 0,
        page: 0,
        quads: [],
        context: ["", "Q3", ""],
        partial: false,
    }));
    return Object.assign(session, {
        search: () => ({ matches, next: null }),
        searchMatchSelection: ({ start: [index] }: SearchMatch["location"]) => selections[index!],
    });
}

/** `selection` of shapes in `container`, as the engine makes it of a match. */
function on(container: { slide: string } | { notes: string }, selection: unknown): UDocSelection {
    return { presentation: { shapes: { container, selection: selection as ShapeSelection } } } as UDocSelection;
}

test("a match comes with the path to its text: a shape's, a cell's, or the notes'; none outside a text", async () => {
    const session = searching([
        on({ slide: "s1" }, { shapeText: ["title", range(0, 2)] }),
        on({ slide: "s1" }, { shapeText: ["title", range(2, 0)] }),
        on(
            { slide: "s1" },
            {
                shapeTable: [
                    "table",
                    { cellText: { table: "table", cell: { row: "r1", column: "c0" }, text: range(0, 2) } },
                ],
            },
        ),
        on({ notes: "s1" }, { shapeText: ["body", range(4, 6)] }),
        on({ slide: "s1" }, { shapes: ["title"] }),
        // A shape that's gone since.
        on({ slide: "s1" }, { shapeText: ["gone", range(0, 2)] }),
        undefined,
    ]);
    const { matches } = await callTool(session, "find_text", { query: "Q3" });
    const said = { page: 1, before: "", text: "Q3", after: "" };
    const at = { start: { offset: 0 }, end: { offset: 2 }, source: "udoc:text?story=s&start=0&end=2&slide=1" };
    // Outside a text, where it is is its slide.
    const onSlide = { ...said, source: "udoc:text?slide=1" };
    assert.deepEqual(matches, [
        { ...said, at: [{ slide: "s1" }, { shape: "title" }], ...at },
        // A selection made backwards is the same range.
        { ...said, at: [{ slide: "s1" }, { shape: "title" }], ...at },
        { ...said, at: [{ slide: "s1" }, { table: "table", row: 2, column: 1 }], ...at },
        {
            ...said,
            at: [{ notes: "s1" }, { shape: "body" }],
            start: { offset: 4 },
            end: { offset: 6 },
            source: "udoc:text?story=s&start=4&end=6&slide=1&notes=true",
        },
        onSlide,
        { ...said, source: at.source },
        onSlide,
    ]);
});

test("live: text is found on a presentation's slides, each match's path reaching it", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const matches = (await callTool(session, "find_text", { query: "telescope" })).matches as Matches;
        assert.equal(matches.length, 7);
        assert.deepEqual(
            matches.slice(0, 3).map(({ page, before, text, after }) => ({ page, before, text, after })),
            [
                { page: 1, before: "Space ", text: "Telescope", after: "" },
                { page: 1, before: "…most powerful space ", text: "telescope", after: " ever built" },
                { page: 2, before: "…James Webb Space ", text: "Telescope", after: " (JWST) is a…" },
            ],
        );
        const { slides } = await presentationStructure(session);
        for (const match of matches) {
            assert.ok(match.at && match.start && match.end);
            assert.deepEqual(match.at[0], { slide: slides[match.page - 1]!.id });
            const { story } = slideTextAt(session, match.at);
            assert.equal(readUnits(story!).slice(match.start.offset, match.end.offset).join(""), match.text);
            // Where it is names the same text, by its story, and the slide.
            assert.deepEqual(parseSource(match.source), {
                story: story!.id,
                start: match.start.offset,
                end: match.end.offset,
                slide: match.page,
            });
        }
        const exact = await callTool(session, "find_text", { query: "telescope", caseSensitive: true });
        assert.ok(exact.matches.length > 0 && exact.matches.length < 7);
        assert.ok(exact.matches.every(({ text }) => text === "telescope"));
    });
});
