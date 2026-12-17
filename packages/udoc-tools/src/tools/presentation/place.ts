import type { WasmSession } from "@docmentis/udoc-wasm";

import type { Paged } from "../../render.ts";
import { VIEWER } from "../../search.ts";

/** The plane of a presentation's slides: a page per slide, in slide order. */
export const SLIDES = 0;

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

/** A presentation's slides, on the pages `plane` has for them. */
const slidesOn = (plane: Paged["plane"]): Paged => ({
    plane,
    layOut(session, first, last) {
        const count = session.presentation.model.root.slideIds().length;
        const pages = session.presentation.layout.plane(plane(session));
        for (let page = first; page <= Math.min(last, count - 1); page++) {
            pages.update({ pages: { start: page, limit: page } });
        }
        return count;
    },
});

/** A presentation's slides, each laid out on its own, all of them known from the open. */
export const presentationSlides = slidesOn(() => SLIDES);

/**
 * A presentation's slides as the view it shows in shows them: in Notes Page
 * view, the page each one's notes print on. Slide Master view shows none, so
 * there they're as Normal shows them.
 */
export const presentationShown = slidesOn((session) => {
    const plane = session.currentPlane(VIEWER);
    return session.planeKind(plane) === "notesPages" ? plane : SLIDES;
});
