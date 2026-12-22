// The Page Setup dialog, mounted into edit mode, and the word document Text
// tab's command opening it: seeded from the section the caret is in on each
// open, its OK sending one section edit of what changed, and the document's
// Different odd and even where that changed.
import { allowsEdit } from "@docmentis/udoc-ui/internal";
import type { CommandDef, EnabledWhen } from "@docmentis/udoc-ui/internal";
import { createPageSetupModal } from "./components/PageSetupModal.js";
import type { EditHost } from "./edit-client.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import { ICON_PAGE_RESIZE } from "./icons.js";
import { pageSetupEdit, pageSetupSeed, pageSetupSetting } from "./page-setup-edits.js";
import type { PageSetupValues } from "./page-setup-edits.js";
import { editState } from "./state.js";

/** The Page Setup dialog, mounted into a shell. */
export interface PageSetup {
    /** Open the dialog on the section the caret is in. */
    open(): void;
    destroy(): void;
}

/** Whether the selection takes a page setup: a caret or a range in a word
 *  document's body. */
const whenPageSetup: EnabledWhen = (c) => allowsEdit(c.selection, "section.patchSectionProperties");

/** Mount the Page Setup dialog into `host` — once, seeded from the caret's
 *  section each open. Its OK sends one edit, of what changed of the section,
 *  and sets Different odd and even, the document's, where that changed: an
 *  undo step each. */
export function mountPageSetup(host: EditHost, i18n: I18n): PageSetup {
    const modal = createPageSetupModal(i18n);
    modal.mount(host.root);
    async function apply(seed: PageSetupValues, values: PageSetupValues): Promise<void> {
        const edit = pageSetupEdit(seed, values);
        if (edit) await host.commit(() => host.client.executeOnSelection(edit));
        const setting = pageSetupSetting(seed, values);
        if (setting) await host.commit(() => host.client.execute(setting));
    }
    return {
        open() {
            const properties = editState(host.store.getState()).selectionProperties;
            const word = properties && "wordprocessing" in properties ? properties.wordprocessing : undefined;
            if (!word?.section) return;
            const seed = pageSetupSeed(word.section, word.evenAndOddHeaders ?? false);
            modal.open(seed, (values) => void apply(seed, values));
        },
        destroy: () => modal.destroy(),
    };
}

/** Page Setup, opening the dialog with `open`. */
export function pageSetupCommand(open: () => void): CommandDef<MessageKey> {
    return {
        id: "pageSetup",
        label: "pageSetup.title",
        icon: ICON_PAGE_RESIZE,
        group: "insert",
        run: { kind: "action", press: open },
        enabledWhen: whenPageSetup,
    };
}
