/**
 * The Footnote and Endnote dialog's pure half: what it opens on, and what its
 * OK sends — the section edit of its notes' settings.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SectionProperties } from "@docmentis/udoc-wasm";

import { noteOptionsEdit, noteOptionsSeed } from "../src/note-options-edits.ts";

/** A section as the selection reads it, stating nothing of its notes. */
function section(overrides: Partial<SectionProperties> = {}): SectionProperties {
    return {
        start: "nextPage",
        pageSize: { width: 612, height: 792 },
        pageMargins: { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36 },
        headers: [],
        footers: [],
        titlePage: false,
        columns: null,
        ...overrides,
    };
}

test("a section stating nothing opens on Word's: footnotes 1, 2, 3 at the foot, endnotes i, ii, iii", () => {
    assert.deepEqual(noteOptionsSeed(section()), {
        footnoteLocation: "pageBottom",
        footnotes: { numberFormat: "decimal", numberStart: 1, numberRestart: "continuous" },
        endnotes: { numberFormat: "lowerRoman", numberStart: 1, numberRestart: "continuous" },
    });
});

test("the dialog opens on the section's own settings, a footnote at the section's end under the text", () => {
    const seed = noteOptionsSeed(
        section({
            footnoteProperties: { position: "sectionEnd", numberFormat: "upperLetter", numberStart: 3 },
            endnoteProperties: { numberRestart: "eachSection" },
        }),
    );
    assert.deepEqual(seed, {
        footnoteLocation: "beneathText",
        footnotes: { numberFormat: "upperLetter", numberStart: 3, numberRestart: "continuous" },
        endnotes: { numberFormat: "lowerRoman", numberStart: 1, numberRestart: "eachSection" },
    });
});

test("nothing changed sends nothing", () => {
    const held = section({ footnoteProperties: { numberFormat: { bullet: "*" } } });
    const seed = noteOptionsSeed(held);
    assert.equal(noteOptionsEdit(held, seed, noteOptionsSeed(held)), null);
});

test("OK sends a kind's settings whole where any changed, over what the section states", () => {
    const held = section({ endnoteProperties: { position: "sectionEnd", numberStart: 2 } });
    const seed = noteOptionsSeed(held);
    const values = noteOptionsSeed(held);
    values.footnoteLocation = "beneathText";
    values.endnotes.numberFormat = "decimal";
    assert.deepEqual(noteOptionsEdit(held, seed, values), {
        family: "section",
        kind: "patchSectionProperties",
        footnoteProperties: { position: "beneathText" },
        endnoteProperties: { position: "sectionEnd", numberStart: 2, numberFormat: "decimal" },
    });

    const restarted = noteOptionsSeed(held);
    restarted.footnotes.numberRestart = "eachSection";
    restarted.footnotes.numberStart = 5;
    assert.deepEqual(noteOptionsEdit(held, seed, restarted), {
        family: "section",
        kind: "patchSectionProperties",
        footnoteProperties: { numberStart: 5, numberRestart: "eachSection" },
    });
});
