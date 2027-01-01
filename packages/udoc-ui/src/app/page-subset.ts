// The pages a host lets the document show (`UIState.pageSubset`): every
// page with no set, else a set of page indices, ascending. A page left out
// stays in the document, its index and the page count unchanged, but nothing
// shows it, goes to it or prints it.

/** Whether page `page` shows under `pages`: every page does with no set. */
export function showsPage(pages: readonly number[] | null, page: number): boolean {
    return pages === null || pages[firstAtOrAfter(pages, page)] === page;
}

/** How many pages show before page `page` under `pages`: every one with no set. */
export function shownPageCountBefore(pages: readonly number[] | null, page: number): number {
    return pages === null ? page : firstAtOrAfter(pages, page);
}

/** The first page shown at or after `page`: `page` itself with no set, null
 *  past the set's last. */
export function nextShownPage(pages: readonly number[] | null, page: number): number | null {
    if (pages === null) return page;
    return pages[firstAtOrAfter(pages, page)] ?? null;
}

/** The last page shown at or before `page`: `page` itself with no set, null
 *  before the set's first. */
export function previousShownPage(pages: readonly number[] | null, page: number): number | null {
    if (pages === null) return page;
    return pages[firstAtOrAfter(pages, page + 1) - 1] ?? null;
}

/** The page shown nearest `page`, looking forward first: the next shown at or
 *  after it, else the one before — as the engine moves a view off a page
 *  left out. */
export function nearestShownPage(pages: readonly number[] | null, page: number): number {
    return nextShownPage(pages, page) ?? previousShownPage(pages, page) ?? page;
}

/**
 * `pages` (0-based indices, in any order) as a set of the `pageCount` pages a
 * document has: sorted, a repeat counted once. Throws, as `call` rejects, for
 * no pages, or one that isn't the index of a page — of any page, with
 * `pageCount` null while the count isn't known, which the engine then checks.
 */
export function pageSubsetOf(call: string, pages: readonly number[], pageCount: number | null): number[] {
    if (!Array.isArray(pages) || pages.length === 0) throw new Error(`${call}: name at least one page to show`);
    const last = pageCount ?? Infinity;
    const missing = pages.find((page) => !Number.isInteger(page) || page < 0 || page >= last);
    if (missing !== undefined) {
        throw new Error(
            `${call}: there is no page at index ${missing}${pageCount === null ? "" : `, of ${pageCount}`}`,
        );
    }
    return [...new Set(pages)].sort((a, b) => a - b);
}

/** The index of the first of `pages` (ascending) at or after `page`. */
function firstAtOrAfter(pages: readonly number[], page: number): number {
    let lo = 0;
    let hi = pages.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (pages[mid]! < page) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}
