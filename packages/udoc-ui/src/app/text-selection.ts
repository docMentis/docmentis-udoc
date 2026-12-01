// Which selections are text, for the host's `enableTextSelection`: turning it
// off drops a text selection the user made, and leaves any other.

import type { UDocSelection } from "@docmentis/udoc-wasm";

/**
 * Whether `selection` is text — a caret or a range: a PDF's, in one object or
 * across several; any of a word document's; or one in a deck's or an image's
 * shape. A workbook's cells, and objects, annotations, shapes, slides and pages
 * picked whole, aren't.
 */
export function isTextSelection(selection: UDocSelection | null): boolean {
    if (selection === null) return false;
    if ("portable" in selection) {
        const portable = selection.portable;
        return portable !== "none" && ("objectText" in portable || "documentText" in portable);
    }
    if ("wordprocessing" in selection) return selection.wordprocessing !== "none";
    if ("presentation" in selection) {
        const presentation = selection.presentation;
        return presentation !== "none" && "shapes" in presentation && "shapeText" in presentation.shapes.selection;
    }
    if ("image" in selection) {
        const image = selection.image;
        return image !== "none" && "shapes" in image && "shapeText" in image.shapes.selection;
    }
    return false;
}
