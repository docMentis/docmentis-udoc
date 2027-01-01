/**
 * Which changes of the view a screen reader is told of. See
 * `docs/design/ui-controls.md`.
 */
import type { Fit } from "../geometry.js";

/** The view at one moment: what it shows, and how large. */
export interface ViewSnapshot {
    /** The document open, as the store's `docGeneration`, or null until its first frame
     *  is drawn. */
    readonly docGeneration: number | null;
    /** A workbook's sheet, as its tab names it; null in any other document. */
    readonly sheet: string | null;
    /** The page, by its index, or null where none is gone to, as in a sheet's grid. */
    readonly page: number | null;
    /** The zoom it shows at, as a percentage. */
    readonly shownPercent: number;
    /** The zoom last asked for, and the fit that stands in for it. */
    readonly zoom: number;
    readonly fit: Fit;
}

/** What of the view has changed. */
export type ViewChange = "sheet" | "page" | "zoom";

/**
 * What has changed of a view that was `before` and has come to rest as `now`. Nothing
 * where no document is open or one has just opened, nor the zoom where it only follows the
 * window's size.
 */
export function viewChanges(before: ViewSnapshot, now: ViewSnapshot): ViewChange[] {
    if (now.docGeneration === null || before.docGeneration !== now.docGeneration) return [];
    // A sheet has a page and a zoom of its own.
    if (before.sheet !== now.sheet) return ["sheet"];
    const changes: ViewChange[] = [];
    if (now.page !== null && before.page !== now.page) changes.push("page");
    const asked = before.zoom !== now.zoom || before.fit !== now.fit;
    if (asked && before.shownPercent !== now.shownPercent) changes.push("zoom");
    return changes;
}
