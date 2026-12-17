import type { Paged } from "../../render.ts";
import { VIEWER } from "../../search.ts";

/** All of a plane's pages, as a layout scope's `limit` reaches the last. */
export const WHOLE = { pages: { start: 0, limit: 0xffff_ffff } };

/**
 * A Word document's pages in the view it shows in, as Print Layout shows them,
 * or in Pageless view its body on one: laid out from the first, the text
 * flowing on, and counted once laid out to the last.
 */
export const wordprocessingPages: Paged = {
    plane: (session) => session.currentPlane(VIEWER),
    layOut(session, first, last) {
        const plane = session.wordprocessing.layout.plane(session.currentPlane(VIEWER));
        plane.update({ pages: { start: first, limit: last } });
        return plane.pageCount() ?? undefined;
    },
};
