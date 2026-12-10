import type { Paged } from "../../render.ts";

/** The plane a Word document's pages are on, as Print Layout shows them. */
export const PAGES = 0;

/** All of a plane's pages, as a layout scope's `limit` reaches the last. */
export const WHOLE = { pages: { start: 0, limit: 0xffff_ffff } };

/**
 * A Word document's pages, as Print Layout shows them: laid out from the
 * first, the text flowing on, and counted once laid out to the last.
 */
export const wordprocessingPages: Paged = {
    plane: PAGES,
    layOut(session, first, last) {
        const plane = session.wordprocessing.layout.plane(PAGES);
        plane.update({ pages: { start: first, limit: last } });
        return plane.pageCount() ?? undefined;
    },
};
