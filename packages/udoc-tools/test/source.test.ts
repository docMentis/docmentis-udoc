/**
 * Where a text a tool read is, as a `udoc:text` URI: written and read back,
 * what a person calls it, and the text range a selection of any doc type ends
 * in, which a host finds a source's text again by.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { parseSource, sourceTitle, sourceUri, textRangeOf } from "../src/source.ts";

test("a source is written as a URI and read back, its absent parts left out", () => {
    const uri = sourceUri({ story: "1A/2#3", start: 0, end: 12, page: undefined, slide: 4 });
    assert.equal(uri, "udoc:text?story=1A%2F2%233&start=0&end=12&slide=4");
    assert.deepEqual(parseSource(uri), { story: "1A/2#3", start: 0, end: 12, slide: 4 });
    assert.deepEqual(parseSource(sourceUri({ page: 3 })), { page: 3 });
    const notes = sourceUri({ story: "s", slide: 2, notes: true });
    assert.equal(notes, "udoc:text?story=s&slide=2&notes=true");
    assert.deepEqual(parseSource(notes), { story: "s", slide: 2, notes: true });
});

test("a URI that isn't a document text's is no source, and what isn't a number in it is left out", () => {
    assert.equal(parseSource("https://example.com/?story=s"), undefined);
    assert.equal(parseSource("udoc:page?page=3"), undefined);
    assert.deepEqual(parseSource("udoc:text?story=&start=&end=x&page=2.5&slide=-1&notes=1"), {});
});

test("a source is called by its slide, its notes, else its page, else the document's text", () => {
    assert.equal(sourceTitle({ slide: 2, page: 9 }), "Slide 2");
    assert.equal(sourceTitle({ slide: 2, notes: true }), "Slide 2 notes");
    assert.equal(sourceTitle({ page: 3 }), "Page 3");
    assert.equal(sourceTitle({ story: "s" }), "Text");
});

test("a selection's text range is found however deep, in order; none where it selects no text", () => {
    const range = (story: string, anchor: number, focus: number) => ({
        range: { story, anchor: { offset: anchor }, focus: { offset: focus } },
    });
    // A Word document's table cell: the range is the cell's, not the body's around it.
    const cell = {
        wordprocessing: {
            sectionText: {
                section: "s0",
                selection: {
                    table: {
                        story: "body",
                        offset: 11,
                        table: { cellText: { table: "t", cell: { row: "r", column: "c" }, text: range("cell", 5, 2) } },
                    },
                },
            },
        },
    };
    assert.deepEqual(textRangeOf(cell), { story: "cell", start: 2, end: 5 });
    const shape = {
        presentation: { shapes: { container: { slide: "s1" }, selection: { shapeText: ["t", range("text", 0, 4)] } } },
    };
    assert.deepEqual(textRangeOf(shape), { story: "text", start: 0, end: 4 });
    assert.equal(
        textRangeOf({ presentation: { shapes: { container: { slide: "s1" }, selection: { shapes: ["t"] } } } }),
        undefined,
    );
    assert.equal(
        textRangeOf({ portable: { objectText: { page: "p", anchor: { index: 0 }, focus: { index: 2 } } } }),
        undefined,
    );
    assert.equal(textRangeOf(undefined), undefined);
});
