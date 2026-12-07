import type * as z from "zod";

import { clearCharacterProperties } from "./clear-character-properties.ts";
import { clearParagraphProperties } from "./clear-paragraph-properties.ts";
import { deleteText } from "./delete-text.ts";
import { indentParagraphs } from "./indent-paragraphs.ts";
import { insertText } from "./insert-text.ts";
import type { OfficeText } from "./office.ts";
import { patchCharacterProperties } from "./patch-character-properties.ts";
import { patchParagraphProperties } from "./patch-paragraph-properties.ts";
import { replaceText } from "./replace-text.ts";

export { setParagraphStyle } from "./set-paragraph-style.ts";

/**
 * The text tools of an Office document of `office`'s doc type, one for each
 * of the engine's text commands an agent edits text with, each defined once
 * for every doc type: `replaceText` as `insert_text`, `delete_text` and
 * `replace_text`, then the character and paragraph properties patched and
 * cleared, and the paragraphs indented. `set_paragraph_style`, the
 * `applyParagraphStyle` of a document with styles, is its own.
 */
export function textTools<Address extends z.ZodRawShape, Paragraph extends { text: z.ZodString }, Code extends string>(
    office: OfficeText<Address, Paragraph, Code>,
) {
    return [
        insertText(office),
        deleteText(office),
        replaceText(office),
        patchCharacterProperties(office),
        clearCharacterProperties(office),
        patchParagraphProperties(office),
        clearParagraphProperties(office),
        indentParagraphs(office),
    ] as const;
}
