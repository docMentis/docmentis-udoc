import type * as z from "zod";

import type { TextRead } from "../../../read.ts";
import type { Tracking } from "../../../track.ts";

import { clearCharacterProperties } from "./clear-character-properties.ts";
import { clearParagraphProperties } from "./clear-paragraph-properties.ts";
import { deleteText } from "./delete-text.ts";
import { findAndReplaceText } from "./find-and-replace-text.ts";
import { indentParagraphs } from "./indent-paragraphs.ts";
import { insertText } from "./insert-text.ts";
import type { OfficeText } from "./office.ts";
import { patchCharacterProperties } from "./patch-character-properties.ts";
import { patchParagraphProperties } from "./patch-paragraph-properties.ts";
import { replaceText } from "./replace-text.ts";
import { stepFontSize } from "./step-font-size.ts";

export { readTextProperties } from "./read-text-properties.ts";
export { renderText } from "./render-text.ts";
export { applyParagraphStyle } from "./apply-paragraph-style.ts";

/**
 * The text tools of an Office document of `office`'s doc type, one for each
 * of the engine's text commands an agent edits text with, each defined once
 * for every doc type: `replaceText` as `find_and_replace_text`,
 * `insert_text`, `delete_text` and `replace_text`, then the character
 * properties patched, stepped and cleared, the paragraph properties patched
 * and cleared, and the paragraphs indented.
 * `apply_paragraph_style`, the `applyParagraphStyle` of a document with
 * styles, is its own.
 */
export function textTools<
    Address extends z.ZodRawShape,
    Paragraph extends { text: z.ZodString },
    Code extends string,
    Properties extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(
    office: OfficeText<
        Address,
        Paragraph,
        Code,
        Properties,
        Read,
        TextRead<unknown, unknown>,
        Tracking<TrackIn, TrackOut>
    >,
) {
    return [
        findAndReplaceText(office),
        insertText(office),
        deleteText(office),
        replaceText(office),
        patchCharacterProperties(office),
        stepFontSize(office),
        clearCharacterProperties(office),
        patchParagraphProperties(office),
        clearParagraphProperties(office),
        indentParagraphs(office),
    ] as const;
}
