/**
 * The Footnote and Endnote dialog's pure half: what it opens on, and what its
 * OK sends — the section edit of its notes' settings, the document's endnote
 * location, and the notes' conversion.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type {
    SectionProperties,
    TextNoteKind,
    TextNoteRef,
    TextSelection,
    UDocSelection,
    WordprocessingSelection,
} from "@docmentis/udoc-wasm";

import {
    noteCaret,
    noteConversion,
    noteOptionsConversion,
    noteOptionsEdit,
    noteOptionsSeed,
    noteOptionsSetting,
} from "../src/note-options-edits.ts";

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
    assert.deepEqual(noteOptionsSeed(section(), false), {
        footnoteLocation: "pageBottom",
        endnoteLocation: "documentEnd",
        footnotes: { numberFormat: "decimal", numberStart: 1, numberRestart: "continuous" },
        endnotes: { numberFormat: "lowerRoman", numberStart: 1, numberRestart: "continuous" },
        convert: "none",
    });
});

test("the dialog opens on the section's own settings, a footnote at the section's end under the text", () => {
    const seed = noteOptionsSeed(
        section({
            footnoteProperties: { position: "sectionEnd", numberFormat: "upperLetter", numberStart: 3 },
            endnoteProperties: { numberRestart: "eachSection" },
        }),
        true,
    );
    assert.deepEqual(seed, {
        footnoteLocation: "beneathText",
        endnoteLocation: "sectionEnd",
        footnotes: { numberFormat: "upperLetter", numberStart: 3, numberRestart: "continuous" },
        endnotes: { numberFormat: "lowerRoman", numberStart: 1, numberRestart: "eachSection" },
        convert: "none",
    });
});

test("nothing changed sends nothing", () => {
    const held = section({ footnoteProperties: { numberFormat: { bullet: "*" } } });
    const seed = noteOptionsSeed(held, false);
    const values = noteOptionsSeed(held, false);
    assert.equal(noteOptionsEdit(held, seed, values), null);
    assert.equal(noteOptionsSetting(seed, values), null);
    assert.equal(noteOptionsConversion(values, []), null);
});

test("OK sends a kind's settings whole where any changed, over what the section states", () => {
    const held = section({ endnoteProperties: { position: "sectionEnd", numberStart: 2 } });
    const seed = noteOptionsSeed(held, false);
    const values = noteOptionsSeed(held, false);
    values.footnoteLocation = "beneathText";
    values.endnotes.numberFormat = "decimal";
    assert.deepEqual(noteOptionsEdit(held, seed, values), {
        family: "section",
        kind: "patchSectionProperties",
        footnoteProperties: { position: "beneathText" },
        endnoteProperties: { position: "sectionEnd", numberStart: 2, numberFormat: "decimal" },
    });

    const restarted = noteOptionsSeed(held, false);
    restarted.footnotes.numberRestart = "eachPage";
    restarted.footnotes.numberStart = 5;
    assert.deepEqual(noteOptionsEdit(held, seed, restarted), {
        family: "section",
        kind: "patchSectionProperties",
        footnoteProperties: { numberStart: 5, numberRestart: "eachPage" },
    });
});

test("the endnote location is the document's setting, sent where it changed", () => {
    const held = section();
    const seed = noteOptionsSeed(held, false);
    const values = noteOptionsSeed(held, false);
    values.endnoteLocation = "sectionEnd";
    assert.equal(noteOptionsEdit(held, seed, values), null, "no section edit");
    assert.deepEqual(noteOptionsSetting(seed, values), {
        wordprocessing: { setEndnotesAtSectionEnd: { endnotesAtSectionEnd: true } },
    });
    const back = noteOptionsSeed(held, true);
    back.endnoteLocation = "documentEnd";
    assert.deepEqual(noteOptionsSetting(noteOptionsSeed(held, true), back), {
        wordprocessing: { setEndnotesAtSectionEnd: { endnotesAtSectionEnd: false } },
    });
});

test("a conversion converts every note of the kind it names, every note to swap them", () => {
    const values = noteOptionsSeed(section(), false);
    const ref = (kind: TextNoteKind, note: string): TextNoteRef => ({
        properties: { props: [] },
        kind,
        note,
        customMark: false,
    });
    // In reading order, the second footnote referenced twice.
    const refs = [ref("footnote", "f1"), ref("endnote", "e1"), ref("footnote", "f2"), ref("footnote", "f2")];
    const converting = (convert: typeof values.convert, among = refs) =>
        noteOptionsConversion({ ...values, convert }, among);
    assert.equal(converting("none"), null);
    assert.deepEqual(converting("footnotesToEndnotes"), noteConversion(["f1", "f2"]));
    assert.deepEqual(converting("endnotesToFootnotes"), noteConversion(["e1"]));
    assert.deepEqual(converting("swap"), noteConversion(["f1", "e1", "f2"]));
    // None of the kind named: nothing to send.
    assert.equal(converting("endnotesToFootnotes", [ref("footnote", "f1")]), null);
    assert.deepEqual(noteConversion(["e1"]), { wordprocessing: { convertNotes: { notes: ["e1"] } } });
});

test("a caret in a note names it, for its right-click conversion", () => {
    const at: TextSelection = { range: { story: "s", anchor: { offset: 0 }, focus: { offset: 0 } } };
    const inNote = (wordprocessing: WordprocessingSelection): UDocSelection => ({ wordprocessing });
    assert.deepEqual(noteCaret(inNote({ footnoteText: { note: "f1", selection: at } })), {
        kind: "footnote",
        note: "f1",
    });
    assert.deepEqual(noteCaret(inNote({ endnoteText: { note: "e1", selection: at } })), {
        kind: "endnote",
        note: "e1",
    });
    assert.equal(noteCaret(inNote({ bodyText: { selection: at } })), null);
    assert.equal(noteCaret({ wordprocessing: "none" }), null);
    assert.equal(noteCaret(null), null);
});
