// Replace: text typed over search matches — the Search panel's Replace and
// Replace All, and `UDocEditor.replaceMatches`.

import type { SearchMatch, UDocType } from "@docmentis/udoc-wasm";
import type { EditHost } from "./edit-client.js";

/** Whether a document of `docType` takes replacements: a Word document's text
 *  and a deck's. A PDF's matches are text it draws, which it edits as objects
 *  rather than as text, and a workbook's are in its cells' values. */
export function replacesIn(docType: UDocType | null): boolean {
    return docType === "wordprocessing" || docType === "presentation";
}

/** Type `text` over each of `matches` as one undo step — in its first
 *  character's format, an empty `text` deleting it — and resolve with how many
 *  it typed over. A match the document no longer holds is passed over, and so is
 *  one of part of an equation: an equation is replaced whole, which would take
 *  what the match doesn't name. */
export async function replaceMatches(host: EditHost, matches: readonly SearchMatch[], text: string): Promise<number> {
    const whole = matches.filter((match) => !match.partial);
    if (whole.length === 0) return 0;
    let replaced = 0;
    await host.commit(async () => {
        const reply = await host.edit.replaceMatches(
            whole.map((match) => match.location),
            text,
        );
        replaced = reply.replaced;
        return reply.layout;
    });
    return replaced;
}
