import type { WasmSession } from "@docmentis/udoc-wasm";

import type { Paged } from "../../render.ts";
import { VIEWER } from "../../search.ts";

/** How many pages the image has: one, or a frame each for a multi-page TIFF. From the root alone. */
export function imagePageCount(session: WasmSession): number {
    let count = 0;
    while (session.image.model.root.pageInfoByIndex(count)) count++;
    return count;
}

/**
 * An image's pages, each laid out on its own with the shapes marked up on
 * it, each with pixels of its own.
 */
export const imagePages: Paged = {
    plane: () => 0,
    layOut(session, first, last) {
        const count = imagePageCount(session);
        if (first < count) session.updateLayout(VIEWER, { pages: { start: first, limit: Math.min(last, count - 1) } });
        return count;
    },
    pixels(session, index) {
        const info = session.image.model.root.pageInfoByIndex(index);
        return info ? Math.max(info.width, info.height) : Infinity;
    },
};
