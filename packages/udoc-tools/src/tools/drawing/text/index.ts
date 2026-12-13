import type * as z from "zod";

import type { TextRead } from "../../../read.ts";
import type { Tracking } from "../../../track.ts";
import type { OfficeBindings } from "../automation/office.ts";

import { bindText } from "./bind-text.ts";
import { clearCharacterProperties } from "./clear-character-properties.ts";
import { clearParagraphProperties } from "./clear-paragraph-properties.ts";
import { createTextBindingOption } from "./create-text-binding-option.ts";
import { createTextBindingOtherwise } from "./create-text-binding-otherwise.ts";
import { deleteTextBindingOption } from "./delete-text-binding-option.ts";
import { deleteTextBindingOtherwise } from "./delete-text-binding-otherwise.ts";
import { deleteText } from "./delete-text.ts";
import { findAndReplaceText } from "./find-and-replace-text.ts";
import { indentParagraphs } from "./indent-paragraphs.ts";
import { insertField } from "./insert-field.ts";
import { insertText } from "./insert-text.ts";
import type { OfficeText } from "./office.ts";
import { patchCharacterProperties } from "./patch-character-properties.ts";
import { patchParagraphProperties } from "./patch-paragraph-properties.ts";
import { rebindText } from "./rebind-text.ts";
import { reorderTextBindingOption } from "./reorder-text-binding-option.ts";
import { replaceText } from "./replace-text.ts";
import { stepFontSize } from "./step-font-size.ts";
import { unbindText } from "./unbind-text.ts";

export { readTextProperties } from "./read-text-properties.ts";
export { renderText } from "./render-text.ts";

/**
 * The text tools of an Office document of `office`'s doc type, one for each
 * of the engine's text commands an agent edits text with, each defined once
 * for every doc type: `replaceText` as `find_and_replace_text`,
 * `insert_text`, `delete_text` and `replace_text`, then the character
 * properties patched, stepped and cleared, the paragraph properties patched
 * and cleared, and the paragraphs indented.
 * `apply_paragraph_style`, the `applyParagraphStyle` a Word document's text
 * alone has, is Word's own.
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
        insertField(office),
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

/**
 * The text binding tools of a template of `office`'s doc type, one for each
 * of the engine's text commands on binding places in text, each defined once
 * for every doc type with templates: text bound, bound anew, its choices'
 * options and otherwise made, reordered and deleted, and its binding places
 * taken away. `rebind_text` runs SetMarkup, which the engine rebinds text by.
 */
export function textBindingTools<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    return [
        bindText(office),
        rebindText(office),
        createTextBindingOption(office),
        createTextBindingOtherwise(office),
        reorderTextBindingOption(office),
        deleteTextBindingOption(office),
        deleteTextBindingOtherwise(office),
        unbindText(office),
    ] as const;
}
