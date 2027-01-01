// The rows of the thumbnail strip: each page's thumbnail and, in a deck with
// sections, each section's header above its slides.

import type { SlideSectionRun } from "../worker/protocol.js";

/** One row of the strip: page `page`'s thumbnail, or the header of section
 *  `section` — its index in the deck's sections. */
export type ThumbnailRow = { kind: "page"; page: number } | { kind: "section"; section: number };

/**
 * The strip's rows for `pageCount` pages grouped in `sections`, in page order:
 * each section's header above the first of its pages, an empty one's where it
 * sits, and the pages of a section in `collapsed` left out, as are the pages
 * `shows` doesn't — those the host left out of the pages the document shows.
 * A page no section holds is a row of its own.
 */
export function thumbnailRows(
    pageCount: number,
    sections: readonly SlideSectionRun[],
    collapsed: ReadonlySet<string>,
    shows: (page: number) => boolean = () => true,
): ThumbnailRow[] {
    const rows: ThumbnailRow[] = [];
    let next = 0;
    /** The pages from here up to `hiddenEnd` are a collapsed section's. */
    let hiddenEnd = 0;
    for (let page = 0; page <= pageCount; page++) {
        // The headers of the sections starting here, and at the end those of
        // any that start past the last page.
        while (next < sections.length && (sections[next]!.start <= page || page === pageCount)) {
            const section = sections[next]!;
            rows.push({ kind: "section", section: next });
            if (collapsed.has(section.id)) hiddenEnd = Math.max(hiddenEnd, section.start + section.count);
            next++;
        }
        if (page < pageCount && page >= hiddenEnd && shows(page)) rows.push({ kind: "page", page });
    }
    return rows;
}

/** The page `key` goes to from page `page`: the next or the one before, or the
 *  first or the last, of those with a row of their own in `rows`. Null for
 *  none. */
export function pageForKey(
    key: "ArrowDown" | "ArrowUp" | "Home" | "End",
    rows: readonly ThumbnailRow[],
    page: number,
): number | null {
    const pages = rows.flatMap((row) => (row.kind === "page" ? [row.page] : []));
    switch (key) {
        case "ArrowDown":
            return pages.find((other) => other > page) ?? null;
        case "ArrowUp":
            return pages.filter((other) => other < page).pop() ?? null;
        case "Home":
            return pages[0] ?? null;
        case "End":
            return pages[pages.length - 1] ?? null;
    }
}

/** The rows to have in the DOM, by index, in order: those from `start` up to
 *  `end`, and `current` wherever it is, `-1` for none. */
export function rowsToMount(start: number, end: number, current: number): number[] {
    const indices = Array.from({ length: Math.max(0, end - start) }, (_, i) => start + i);
    if (current >= end) return [...indices, current];
    return current >= 0 && current < start ? [current, ...indices] : indices;
}

/**
 * Where each page shows in `rows`: the index of its row, or of the header of
 * the collapsed section that hides it — for each of `pageCount` pages. `-1`
 * for a page no row shows, and for one `shows` doesn't.
 */
export function pageRows(
    pageCount: number,
    rows: readonly ThumbnailRow[],
    sections: readonly SlideSectionRun[],
    shows: (page: number) => boolean = () => true,
): number[] {
    const at = new Array<number>(pageCount).fill(-1);
    rows.forEach((row, index) => {
        if (row.kind === "page") {
            at[row.page] = index;
            return;
        }
        const { start, count } = sections[row.section]!;
        for (let page = start; page < Math.min(start + count, pageCount); page++) {
            if (at[page] === -1 && shows(page)) at[page] = index;
        }
    });
    return at;
}
