// Equations: the dialog that writes one in LaTeX, and what opens it — the Text
// tab's Equation at a caret or over a range, and on a selected equation that, its
// context menu's row and a double-click. An equation is edited as one thing: OK
// puts the one written in place of the one selected.

import { allowsTextEdit, drawingProperties } from "@docmentis/udoc-ui/internal";
import type { CommandContext, CommandDef, EnabledWhen } from "@docmentis/udoc-ui/internal";
import { createEquationModal } from "./components/EquationModal.js";
import type { EditHost } from "./edit-client.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import { ICON_EQUATION } from "./icons.js";
import { editState, editStateOf } from "./state.js";

/** The Equation dialog, mounted into a shell. */
export interface Equations {
    /** Open the dialog on the equation selected, or on none to write a new one. */
    open(): void;
    /** Open the dialog where the selection is an equation the document's text
     *  takes another in place of — as a double-click has just left it — and not
     *  otherwise. */
    openSelected(): Promise<void>;
    /** The canvas was pressed: what the dialog was about to open on is no longer
     *  what is selected, as a double-click's third press selects the paragraph. */
    pressed(): void;
    destroy(): void;
}

/** Whether an equation can go in at the selection. */
const whenEquation: EnabledWhen = (c) => allowsTextEdit(c.selection, "insertMath");

/** Whether the selection is an equation another can go in place of. */
export const whenEquationSelected = (c: CommandContext): boolean =>
    whenEquation(c) && drawingProperties(editStateOf(c).selectionProperties)?.text.equation !== undefined;

/** Mount the Equation dialog into `host` — once, seeded from the selection each
 *  open. Its OK is one edit. */
export function mountEquations(host: EditHost, i18n: I18n): Equations {
    const modal = createEquationModal(i18n);
    modal.mount(host.root);
    let presses = 0;
    const open = (latex: string): void =>
        modal.open({
            latex,
            read: (source, size) => host.edit.readEquation(source, size),
            insert: (content) =>
                host.commit(() => host.client.executeOnSelection({ family: "text", kind: "insertMath", content })),
            onClose: () => host.focusClipboardSink(),
        });
    return {
        open() {
            open(drawingProperties(editState(host.store.getState()).selectionProperties)?.text.equation ?? "");
        },
        async openSelected() {
            const asked = presses;
            const latex = await host.edit.selectedEquation();
            if (latex !== null && presses === asked) open(latex);
        },
        pressed() {
            presses += 1;
        },
        destroy: () => modal.destroy(),
    };
}

/** The Equation command, which `open`s the dialog. */
export function equationCommand(open: () => void): CommandDef<MessageKey> {
    return {
        id: "insertEquation",
        label: "command.insertEquation",
        icon: ICON_EQUATION,
        group: "insert",
        run: { kind: "action", press: open },
        enabledWhen: whenEquation,
    };
}
