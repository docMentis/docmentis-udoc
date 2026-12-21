// The Page Setup dialog's pure half, which touches neither the DOM nor the
// engine: what it opens on, and the section edit its OK sends for the section
// the caret is in.
import type { SectionPageMargins, SectionPageSize, SectionProperties, SectionStart } from "@docmentis/udoc-wasm";
import type { SelectionEdit } from "@docmentis/udoc-ui/internal";

/** The section's page setup as the dialog shows it, measures in points. */
export interface PageSetupValues {
    pageSize: SectionPageSize;
    /** The text margins, and the header's and footer's distance from the
     *  page's edges. */
    pageMargins: SectionPageMargins;
    start: SectionStart;
    /** Different first page: the first page takes the first-page header and
     *  footer. */
    titlePage: boolean;
}

/** US Letter, portrait: what a section lays out on where it states no paper,
 *  as the engine does. */
const DEFAULT_PAGE_SIZE: SectionPageSize = { width: 612, height: 792 };

/** An inch of text margin, and the header and footer half an inch from the
 *  edges: what a section lays out with where it states no margins. */
const DEFAULT_PAGE_MARGINS: SectionPageMargins = { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36 };

/** The dialog's opening values for `section`, the caret's section as the
 *  selection reads it — its paper and margins those it lays out with. */
export function pageSetupSeed(section: SectionProperties): PageSetupValues {
    return {
        pageSize: { ...(section.pageSize ?? DEFAULT_PAGE_SIZE) },
        pageMargins: { ...(section.pageMargins ?? DEFAULT_PAGE_MARGINS) },
        start: section.start,
        titlePage: section.titlePage,
    };
}

/** Whether two measures differ, by a hundredth of a point either way. */
function differs(a: number, b: number): boolean {
    return Math.abs(a - b) >= 0.005;
}

/** Whether any of `keys` differs between `a` and `b`. */
function anyDiffers<T extends object>(a: T, b: T, keys: readonly (keyof T)[]): boolean {
    return keys.some((key) => differs(a[key] as number, b[key] as number));
}

/**
 * The section edit OK sends for `values` against `seed`, what the dialog
 * opened on: only the facets that changed, so one left as it was stays as the
 * section states it. `null` where nothing did.
 */
export function pageSetupEdit(seed: PageSetupValues, values: PageSetupValues): SelectionEdit | null {
    const edit: Extract<SelectionEdit, { kind: "patchSectionProperties" }> = {
        family: "section",
        kind: "patchSectionProperties",
    };
    if (anyDiffers(seed.pageSize, values.pageSize, ["width", "height"])) edit.pageSize = values.pageSize;
    const margins = ["top", "right", "bottom", "left", "header", "footer"] as const;
    if (anyDiffers(seed.pageMargins, values.pageMargins, margins)) edit.pageMargins = values.pageMargins;
    if (values.start !== seed.start) edit.start = values.start;
    if (values.titlePage !== seed.titlePage) edit.titlePage = values.titlePage;
    return Object.keys(edit).length > 2 ? edit : null;
}
