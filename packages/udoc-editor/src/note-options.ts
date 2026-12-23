// The Footnote and Endnote dialog, mounted into edit mode, and the word
// document Text tab's command opening it: seeded from the section the caret is
// in on each open, its OK sending one section edit of what changed.
import { allowsEdit } from "@docmentis/udoc-ui/internal";
import type { CommandDef, EnabledWhen } from "@docmentis/udoc-ui/internal";
import { createNoteOptionsModal } from "./components/NoteOptionsModal.js";
import type { EditHost } from "./edit-client.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import { ICON_SUPERSCRIPT } from "./icons.js";
import { noteOptionsEdit, noteOptionsSeed } from "./note-options-edits.js";
import { editState } from "./state.js";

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
 *  caret's section each open. Its OK sends one edit, of what changed of the
 *  section's notes: an undo step. */
export function mountNoteOptions(host: EditHost, i18n: I18n): NoteOptions {
    const modal = createNoteOptionsModal(i18n);
    modal.mount(host.root);
    return {
        open() {
            const properties = editState(host.store.getState()).selectionProperties;
            const word = properties && "wordprocessing" in properties ? properties.wordprocessing : undefined;
            const section = word?.section;
            if (!section) return;
            const seed = noteOptionsSeed(section);
            modal.open(seed, (values) => {
                const edit = noteOptionsEdit(section, seed, values);
                if (edit) void host.commit(() => host.client.executeOnSelection(edit));
            });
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
