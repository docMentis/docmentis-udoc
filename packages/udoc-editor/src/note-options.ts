// The Footnote and Endnote dialog, mounted into edit mode, and the word
// document Text tab's command opening it: seeded from the section the caret is
// in on each open, its OK sending one section edit of what changed, the
// document's endnote location where it changed, and the notes' conversion. And
// Convert to Endnote and Convert to Footnote, a right-click's on a note.
import { allowsEdit } from "@docmentis/udoc-ui/internal";
import type { CommandDef, EnabledWhen } from "@docmentis/udoc-ui/internal";
import type { SectionProperties } from "@docmentis/udoc-wasm";
import { createNoteOptionsModal } from "./components/NoteOptionsModal.js";
import type { EditHost } from "./edit-client.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import { ICON_SUPERSCRIPT } from "./icons.js";
import type { NoteOptionsValues } from "./note-options-edits.js";
import { noteOptionsConversion, noteOptionsEdit, noteOptionsSeed, noteOptionsSetting } from "./note-options-edits.js";
import { editState, editStateOf } from "./state.js";

/** The Footnote and Endnote dialog, mounted into a shell. */
export interface NoteOptions {
    /** Open the dialog on the section the caret is in. */
    open(): void;
    destroy(): void;
}

/** Whether the selection takes the section's note settings: where it takes a
 *  page setup, a caret or a range in a word document's body. */
const whenNoteOptions: EnabledWhen = (c) => allowsEdit(c.selection, "section.patchSectionProperties");

/** Mount the Footnote and Endnote dialog into `host` — once, seeded from the
 *  caret's section each open. Its OK sends an edit of what changed of the
 *  section's notes, the document's endnote location where it changed, and the
 *  conversion it names, each an undo step, as Page Setup's OK does. */
export function mountNoteOptions(host: EditHost, i18n: I18n): NoteOptions {
    const modal = createNoteOptionsModal(i18n);
    modal.mount(host.root);
    async function apply(
        section: SectionProperties,
        seed: NoteOptionsValues,
        values: NoteOptionsValues,
    ): Promise<void> {
        const edit = noteOptionsEdit(section, seed, values);
        if (edit) await host.commit(() => host.client.executeOnSelection(edit));
        const setting = noteOptionsSetting(seed, values);
        if (setting) await host.commit(() => host.client.execute(setting));
        if (values.convert === "none") return;
        const conversion = noteOptionsConversion(values, await host.client.wordprocessing.noteRefs());
        if (conversion) await host.commit(() => host.client.execute(conversion));
    }
    return {
        open() {
            const properties = editState(host.store.getState()).selectionProperties;
            const word = properties && "wordprocessing" in properties ? properties.wordprocessing : undefined;
            const section = word?.section;
            if (!section) return;
            const seed = noteOptionsSeed(section, word.endnotesAtSectionEnd ?? false);
            modal.open(seed, (values) => void apply(section, seed, values));
        },
        destroy: () => modal.destroy(),
    };
}

/** Footnote and Endnote, opening the dialog with `open`. */
export function noteOptionsCommand(open: () => void): CommandDef<MessageKey> {
    return {
        id: "noteOptions",
        label: "noteOptions.title",
        icon: ICON_SUPERSCRIPT,
        group: "insert",
        run: { kind: "action", press: open },
        enabledWhen: whenNoteOptions,
    };
}

/** Whether the note the caret is in can be converted. */
const whenInNote: EnabledWhen = (c) => allowsEdit(c.selection, "convertNotes");

/** Whether the caret is in a footnote, which Convert to Endnote converts. */
export const whenInFootnote: EnabledWhen = (c) => whenInNote(c) && editStateOf(c).note?.kind === "footnote";

/** Whether the caret is in an endnote, which Convert to Footnote converts. */
export const whenInEndnote: EnabledWhen = (c) => whenInNote(c) && editStateOf(c).note?.kind === "endnote";

/** Convert the note the caret is in to the other kind, as Word's Convert to
 *  Endnote and Convert to Footnote on a note do, the caret going on in the
 *  note made of it. One undo step. */
export function convertNote(host: EditHost): Promise<void> {
    return host.commit(() => host.client.executeOnSelection({ kind: "convertNotes" }));
}
