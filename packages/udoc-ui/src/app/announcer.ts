import { shallowEqual, subscribeSelector } from "../framework/index.js";
import type { Store } from "../framework/index.js";
import type { Action } from "./actions.js";
import { createLiveRegion } from "./a11y.js";
import { planeLabel } from "./components/SheetTabs.js";
import { masterPageName, masterPages } from "./components/ThumbnailPanel.js";
import { formatZoomPercent } from "./components/ViewControls.js";
import type { I18n } from "./i18n/index.js";
import { pageAnnouncement } from "./page-announcement.js";
import { profileFor } from "./profiles.js";
import { currentSheetOf, firstPageNumber, renderZoom, viewOfPlane } from "./state.js";
import type { UIState } from "./state.js";
import { viewChanges } from "./view-changes.js";
import type { ViewChange, ViewSnapshot } from "./view-changes.js";

/** How long the view rests before its changes are announced, ms: past the pages a scroll
 *  goes by, and the presses on a button between the first and the last. */
const REST_MS = 500;

export interface AnnouncerOptions {
    /** Whether the open document has pages to go to. */
    hasPages(state: UIState): boolean;
    /** Whether what has the focus reads `change` out itself, as a list whose current item
     *  follows the page does. */
    focusReadsOut(change: ViewChange): boolean;
}

/** Tells a screen reader what changes away from the focus: the view, which it follows on
 *  its own, and what it is given to announce. */
export function createAnnouncer(i18n: I18n, options: AnnouncerOptions) {
    const region = createLiveRegion();
    let unsubscribe: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const snapshotOf = (state: UIState): ViewSnapshot => ({
        docGeneration: state.status === "ready" && state.viewSettled ? state.docGeneration : null,
        sheet: state.docType === "spreadsheet" ? planeLabel(state.planeNames, currentSheetOf(state), i18n) : null,
        page: options.hasPages(state) ? state.pageIndex : null,
        shownPercent: Math.round(renderZoom(state) * 1000) / 10,
        zoom: state.zoom,
        fit: state.fit,
    });

    /** What the page in view is called, with how many there are. */
    function pageWords(state: UIState): string | null {
        if (viewOfPlane(state.planeKinds, state.currentPlane) === "slideMaster") {
            const page = masterPages(state.slideMasters).get(state.pageIndex);
            return page ? masterPageName(i18n, page) : null;
        }
        const { pageNoun } = profileFor(state.docType);
        const count = state.pageCountKnown ? state.pageCount : null;
        return pageAnnouncement(i18n, pageNoun, state.pageIndex, count, firstPageNumber(state));
    }

    function words(change: ViewChange, state: UIState, now: ViewSnapshot): string | null {
        switch (change) {
            case "sheet":
                return now.sheet;
            case "page":
                return pageWords(state);
            case "zoom":
                return i18n.t("announcement.zoom", { percent: formatZoomPercent(renderZoom(state), i18n) });
        }
    }

    return {
        el: region.el,
        announce: region.announce,
        mount(store: Store<UIState, Action>): void {
            let before = snapshotOf(store.getState());
            const rest = (): void => {
                timer = null;
                const state = store.getState();
                const now = snapshotOf(state);
                const changes = viewChanges(before, now);
                before = now;
                for (const change of changes) {
                    const message = options.focusReadsOut(change) ? null : words(change, state, now);
                    if (message) region.announce(message);
                }
            };
            unsubscribe = subscribeSelector(
                store,
                // Where it is scrolled to, as it isn't at rest while that changes.
                (state) => ({ ...snapshotOf(state), x: state.scrollX, y: state.scrollY }),
                () => {
                    if (timer !== null) clearTimeout(timer);
                    timer = setTimeout(rest, REST_MS);
                },
                { equality: shallowEqual },
            );
        },
        destroy(): void {
            unsubscribe?.();
            if (timer !== null) clearTimeout(timer);
            region.el.remove();
        },
    };
}
