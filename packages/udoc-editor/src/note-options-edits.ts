// The Footnote and Endnote dialog's pure half, which touches neither the DOM
// nor the engine: what it opens on, and what its OK sends — the section edit
// of how the notes of the section the caret is in stand and number, the
// document's setting of where its endnotes stand, and the command converting
// its notes — and the note a caret is in, which a right-click converts.
import type {
    SectionEndnoteProperties,
    SectionFootnoteProperties,
    SectionNoteNumberRestart,
    SectionProperties,
    TextNoteId,
    TextNoteKind,
    TextNoteRef,
    TextNumberFormat,
    UDocCommand,
    UDocSelection,
} from "@docmentis/udoc-wasm";
import type { SelectionEdit } from "@docmentis/udoc-ui/internal";

/** Where the section's footnotes stand, as the dialog offers it: at the
 *  page's foot, or under the page's last line of text. */
export type FootnoteLocation = "pageBottom" | "beneathText";

/** Where the document's endnotes stand, as the dialog offers it: at the end
 *  of each section, or at the document's end. */
export type EndnoteLocation = "sectionEnd" | "documentEnd";

/** Which notes OK makes again as the other kind, as Word's Convert Notes
 *  offers it: none, every footnote, every endnote, or both, swapping them. */
export type NoteConversion = "none" | "footnotesToEndnotes" | "endnotesToFootnotes" | "swap";

/** How a kind of note numbers, as the dialog shows it. */
export interface NoteNumberingValues {
    numberFormat: TextNumberFormat;
    /** What the first note paints, counted from 1. */
    numberStart: number;
    numberRestart: SectionNoteNumberRestart;
}

/** The section's footnote and endnote settings as the dialog shows them,
 *  with the document's endnote location and the notes to convert. */
export interface NoteOptionsValues {
    footnoteLocation: FootnoteLocation;
    endnoteLocation: EndnoteLocation;
    footnotes: NoteNumberingValues;
    endnotes: NoteNumberingValues;
    convert: NoteConversion;
}

/** How a section stating nothing numbers a kind of note, as the engine lays
 *  it out: in `numberFormat`, from 1, on through the document. */
function numbering(
    properties: SectionFootnoteProperties | SectionEndnoteProperties,
    numberFormat: TextNumberFormat,
): NoteNumberingValues {
    return {
        numberFormat: properties.numberFormat ?? numberFormat,
        numberStart: properties.numberStart ?? 1,
        numberRestart: properties.numberRestart ?? "continuous",
    };
}

/** The dialog's opening values for `section`, the caret's section as the
 *  selection reads it, and the document's `endnotesAtSectionEnd`, as it reads
 *  that: what it lays its notes out with — footnotes at the page's foot
 *  numbered 1, 2, 3 and endnotes i, ii, iii where it states nothing, as
 *  Word's. A footnote standing at the section's end stands under the text, as
 *  Word lays it out, and one at the document's end at the foot. No notes to
 *  convert. */
export function noteOptionsSeed(section: SectionProperties, endnotesAtSectionEnd: boolean): NoteOptionsValues {
    const footnotes = section.footnoteProperties ?? {};
    const position = footnotes.position;
    return {
        footnoteLocation: position === "beneathText" || position === "sectionEnd" ? "beneathText" : "pageBottom",
        endnoteLocation: endnotesAtSectionEnd ? "sectionEnd" : "documentEnd",
        footnotes: numbering(footnotes, "decimal"),
        endnotes: numbering(section.endnoteProperties ?? {}, "lowerRoman"),
        convert: "none",
    };
}

/** Whether two number formats are the same. */
function sameFormat(a: TextNumberFormat, b: TextNumberFormat): boolean {
    return typeof a === "string" || typeof b === "string" ? a === b : a.bullet === b.bullet;
}

/** `held`, what the section states of a kind of note, with what changed of
 *  its numbering from `seed` to `values` laid over it: `null` where nothing
 *  did. What the dialog doesn't show of the section's, an endnote's position,
 *  stays: the document's setting places its endnotes. */
function patched<T extends SectionFootnoteProperties | SectionEndnoteProperties>(
    held: T | undefined,
    seed: NoteNumberingValues,
    values: NoteNumberingValues,
): T | null {
    const next: T = { ...held } as T;
    let changed = false;
    if (!sameFormat(values.numberFormat, seed.numberFormat)) {
        next.numberFormat = values.numberFormat;
        changed = true;
    }
    if (values.numberStart !== seed.numberStart) {
        next.numberStart = values.numberStart;
        changed = true;
    }
    if (values.numberRestart !== seed.numberRestart) {
        next.numberRestart = values.numberRestart;
        changed = true;
    }
    return changed ? next : null;
}

/**
 * The section edit OK sends for `values` against `seed`, what the dialog
 * opened on for `section`: each kind of note's settings whole where any of
 * them changed — what the section states, with what changed laid over it — so
 * one left as it was stays as the section states it. `null` where nothing did.
 */
export function noteOptionsEdit(
    section: SectionProperties,
    seed: NoteOptionsValues,
    values: NoteOptionsValues,
): SelectionEdit | null {
    const edit: Extract<SelectionEdit, { kind: "patchSectionProperties" }> = {
        family: "section",
        kind: "patchSectionProperties",
    };
    let footnotes = patched(section.footnoteProperties, seed.footnotes, values.footnotes);
    if (values.footnoteLocation !== seed.footnoteLocation) {
        footnotes = { ...(footnotes ?? section.footnoteProperties), position: values.footnoteLocation };
    }
    if (footnotes) edit.footnoteProperties = footnotes;
    const endnotes = patched(section.endnoteProperties, seed.endnotes, values.endnotes);
    if (endnotes) edit.endnoteProperties = endnotes;
    return Object.keys(edit).length > 2 ? edit : null;
}

/** The command OK sends for the endnote location in `values` against `seed`,
 *  a setting of the document's rather than the section's. `null` where it
 *  didn't change. */
export function noteOptionsSetting(seed: NoteOptionsValues, values: NoteOptionsValues): UDocCommand | null {
    if (values.endnoteLocation === seed.endnoteLocation) return null;
    return {
        wordprocessing: {
            setEndnotesAtSectionEnd: { endnotesAtSectionEnd: values.endnoteLocation === "sectionEnd" },
        },
    };
}

/** The command OK sends to convert the notes `values` names, out of `refs`,
 *  the document's note references in reading order: every footnote, every
 *  endnote, or every note to swap them. `null` where it names none, or the
 *  document holds none of them. */
export function noteOptionsConversion(values: NoteOptionsValues, refs: readonly TextNoteRef[]): UDocCommand | null {
    if (values.convert === "none") return null;
    const kind: TextNoteKind | null =
        values.convert === "footnotesToEndnotes"
            ? "footnote"
            : values.convert === "endnotesToFootnotes"
              ? "endnote"
              : null;
    const notes = [...new Set(refs.filter((ref) => kind === null || ref.kind === kind).map((ref) => ref.note))];
    return notes.length > 0 ? noteConversion(notes) : null;
}

/** The command converting `notes`, each a footnote or an endnote by its id,
 *  to the other kind: one undo step. */
export function noteConversion(notes: TextNoteId[]): UDocCommand {
    return { wordprocessing: { convertNotes: { notes } } };
}

/** The footnote or endnote `selection` is in, a word document's: its kind
 *  and id. `null` for a selection anywhere else. */
export function noteCaret(selection: UDocSelection | null): { kind: TextNoteKind; note: TextNoteId } | null {
    if (selection === null || !("wordprocessing" in selection) || selection.wordprocessing === "none") return null;
    const word = selection.wordprocessing;
    if ("footnoteText" in word) return { kind: "footnote", note: word.footnoteText.note };
    if ("endnoteText" in word) return { kind: "endnote", note: word.endnoteText.note };
    return null;
}
