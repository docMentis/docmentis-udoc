// The keys that undo and redo, pressed in a panel's field. The shell leaves those to the
// browser, for what is being typed: with nothing being, they are the document's.
import type { EditHost } from "../edit-client.js";

/** Which of the two `e` asks for, null for neither. */
export function historyOf(e: KeyboardEvent): "undo" | "redo" | null {
    const key = e.key.toLowerCase();
    if (!(e.ctrlKey || e.metaKey) || (key !== "z" && key !== "y")) return null;
    return e.shiftKey || key === "y" ? "redo" : "undo";
}

/** Undo or redo the last change to the document, if there is one to. */
export function runHistory(host: EditHost, op: "undo" | "redo"): void {
    const { canUndo, canRedo } = host.store.getState();
    if (op === "undo" ? canUndo : canRedo)
        void host.commit(() => host.client[op](), op === "undo" ? "announcement.undone" : "announcement.redone");
}
