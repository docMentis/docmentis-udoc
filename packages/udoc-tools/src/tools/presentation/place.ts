import type { WasmSession } from "@docmentis/udoc-wasm";

import { type Box, boxOf } from "../../box.ts";
import type { Paged } from "../../render.ts";

/** The plane of a presentation's slides: a page per slide, in slide order. */
export const SLIDES = 0;

/** Where a shape stands, by its id: undefined for one with nowhere to stand. */
export type Place = (id: string) => Box | undefined;

/** A slide's page as laid out: what the layout says of the slide. */
export type SlidePage = ReturnType<ReturnType<WasmSession["presentation"]["layout"]["plane"]>["page"]>;

/**
 * Slide `n`'s page, the slide laid out where it isn't current: undefined for
 * a slide that fails to lay out, which still reads.
 */
export function laidOut(session: WasmSession, n: number): SlidePage | undefined {
    const plane = session.presentation.layout.plane(SLIDES);
    try {
        plane.update({ pages: { start: n - 1, limit: n - 1 } });
    } catch {
        return undefined;
    }
    return plane.page(n - 1);
}

/**
 * Where each shape on slide `n` stands, the slide laid out where it isn't
 * current. Nowhere on a slide that fails to lay out, which still reads.
 */
export function placer(session: WasmSession, n: number): Place {
    const page = laidOut(session, n);
    return (id) => {
        const placement = page?.nodePlacement(id);
        return placement && boxOf(...placement);
    };
}

/** A presentation's slides, each laid out on its own, all of them known from the open. */
export const presentationSlides: Paged = {
    plane: SLIDES,
    layOut(session, first, last) {
        const count = session.presentation.model.root.slideIds().length;
        const { layout } = session.presentation;
        for (let page = first; page <= Math.min(last, count - 1); page++) {
            layout.plane(SLIDES).update({ pages: { start: page, limit: page } });
        }
        return count;
    },
};
