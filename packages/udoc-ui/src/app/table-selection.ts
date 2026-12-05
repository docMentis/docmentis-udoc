// What Delete and Cut take out of a table, as Word and PowerPoint cut it: a
// block of cells loses its text, whatever rows, columns or table it covers.
// Deleting the table itself is the Table tab's, through `deleteTable`. Pure but
// for `deleteTable` and `deleteTableSelection`, which issue the edits.
import type { TextSelection, UDocSelection, UDocType } from "@docmentis/udoc-wasm";
import type { DocumentLayout } from "../geometry.js";
import type { WorkerClient } from "../worker/WorkerClient.js";

/** The one position the innermost table `text` is in takes in its story, as a
 *  range over it — what a delete of that table deletes. `null` outside a table. */
export function tableSlotSelection(text: TextSelection): TextSelection | null {
    if (!("table" in text)) return null;
    const { story, offset, table } = text.table;
    // A table in a cell of this one is the innermost: descend through the cell.
    if ("cellText" in table) {
        const inner = tableSlotSelection(table.cellText.text);
        if (inner) return { table: { story, offset, table: { cellText: { ...table.cellText, text: inner } } } };
    }
    return { range: { story, anchor: { offset }, focus: { offset: offset + 1 } } };
}

/** A word document's selection with the table it is in selected as text — the
 *  body's, a header's or a footer's — or `null` where it isn't in one. */
export function wordTableSelection(selection: UDocSelection): UDocSelection | null {
    if (!("wordprocessing" in selection)) return null;
    const word = selection.wordprocessing;
    if (typeof word !== "object") return null;
    if ("sectionText" in word) {
        const slot = tableSlotSelection(word.sectionText.selection);
        return slot && { wordprocessing: { sectionText: { ...word.sectionText, selection: slot } } };
    }
    if ("headerText" in word) {
        const slot = tableSlotSelection(word.headerText.selection);
        return slot && { wordprocessing: { headerText: { ...word.headerText, selection: slot } } };
    }
    if ("footerText" in word) {
        const slot = tableSlotSelection(word.footerText.selection);
        return slot && { wordprocessing: { footerText: { ...word.footerText, selection: slot } } };
    }
    return null;
}

/** What a delete lends: the worker, the shell's committing wrapper, and the
 *  open document's type. */
export interface TableDeleteHost {
    client: WorkerClient;
    commit(run: () => Promise<DocumentLayout>): Promise<void>;
    docType: UDocType | null;
}

/**
 * Delete the table the selection is in. A deck's table is its frame, a shape
 * like any other, so it goes as the selected shape does. A word document's
 * takes one position in its story, so that position is selected and deleted as
 * text — the paragraphs either side stay apart, as a table's own position is
 * all a delete of it covers.
 */
export async function deleteTable({ client, commit, docType }: TableDeleteHost): Promise<void> {
    if (docType === "wordprocessing") {
        const selection = await client.selection();
        const slot = selection && wordTableSelection(selection);
        if (!slot) return;
        client.setSelection(slot);
        await commit(() => client.executeOnSelection({ family: "text", kind: "deleteText", forward: true }));
        return;
    }
    await commit(() => client.executeOnSelection({ family: "shape", kind: "deleteShapes" }));
}

/**
 * Delete what the innermost block of cells selects, as Delete and Cut take it
 * in Word and PowerPoint: its cells lose their text and the table keeps every
 * row and column, even where the block covers whole rows, whole columns or the
 * table. Removing those is the Table tab's.
 */
export function deleteTableSelection({ client, commit }: TableDeleteHost): Promise<void> {
    return commit(() => client.executeOnSelection({ family: "table", kind: "clearCellText" }));
}
