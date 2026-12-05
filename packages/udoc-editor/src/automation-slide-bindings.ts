// A template's or an instance's slide binding places — runs of whole slides a
// repeat, a condition or a choice is set on — as the thumbnails bracket them:
// read from the engine on each open and change of the deck while its binding
// markup shows, and handed the shell as runs, each labelled as a binding bar
// is, a choice's options and its otherwise as runs of their own, steps of its
// choice's bracket. A press on a run's label opens its popover; finding the
// binding place a bind of slides just made opens it too. None of it is the
// document's: a deck whose binding markup is hidden brackets nothing.
import { subscribeSelector } from "@docmentis/udoc-ui/internal";
import type { Binding, SlideBindingRange } from "@docmentis/udoc-wasm";
import { bindingPlacesShown } from "./automation-binding-places.js";
import { bindingPlaceLabel } from "./binding-place-label.js";
import { slideBindingRuns } from "./slide-binding-runs.js";
import type { EditHost } from "./edit-client.js";
import type { I18n } from "./i18n/index.js";

/** A slide binding place, or an option or the otherwise of a choice of
 *  slides, as a run of the thumbnails names it. */
export interface SlideBindingTarget {
    readonly id: string;
    /** What it binds, or what an option or otherwise is kept for. */
    readonly binding: Binding;
    /** Whether it is a choice's option or otherwise, which no unbind takes
     *  out. */
    readonly part: boolean;
}

export interface SlideBindings {
    /** What run `id` names, as last read; null for one no longer read. */
    target(id: string): SlideBindingTarget | null;
    /** The label of run `id` in the thumbnails, once drawn, or null. */
    label(id: string): HTMLElement | null;
    /** The slide binding places, as last read. */
    ranges(): readonly SlideBindingRange[];
    /** Read them again, and resolve once the thumbnails have the runs. */
    refresh(): Promise<void>;
    destroy(): void;
}

/** What run `id` of `ranges` names: a slide binding place, or a choice's option
 *  or otherwise. */
function targetOf(ranges: readonly SlideBindingRange[], id: string): SlideBindingTarget | null {
    for (const range of ranges) {
        if (range.id === id) return { id, binding: range.binding, part: false };
        const option = range.options.find((option) => option.id === id);
        if (option) return { id, binding: { option: option.binding }, part: true };
        if (range.otherwise?.id === id) return { id, binding: { otherwise: {} }, part: true };
    }
    return null;
}

/** Bracket the open deck's slide binding places in the thumbnails while edit
 *  mode is mounted. */
export function mountSlideBindings(host: EditHost, i18n: I18n): SlideBindings {
    const { client, store } = host;
    let ranges: readonly SlideBindingRange[] = [];
    // The latest read wins.
    let generation = 0;

    async function refresh(): Promise<void> {
        const asked = ++generation;
        const read =
            bindingPlacesShown(host) && host.store.getState().docType === "presentation"
                ? await client.presentation.slideBindingRanges().catch(() => [])
                : [];
        if (asked !== generation) return;
        ranges = read;
        store.dispatch({
            type: "SET_SLIDE_BINDING_RUNS",
            runs: slideBindingRuns(read, (binding) => bindingPlaceLabel(binding, i18n)),
        });
    }

    const unsubs = [
        client.onDocumentChanged(() => void refresh()),
        subscribeSelector(
            store,
            (state) => `${state.status === "ready" ? state.docGeneration : -1}:${bindingPlacesShown(host)}`,
            () => void refresh(),
        ),
    ];
    void refresh();
    return {
        target: (id) => targetOf(ranges, id),
        label: (id) => host.root.querySelector<HTMLElement>(`.udoc-thumbnail-binding-label[data-run="${id}"]`),
        ranges: () => ranges,
        refresh,
        destroy() {
            for (const unsub of unsubs) unsub();
            generation += 1;
            store.dispatch({ type: "SET_SLIDE_BINDING_RUNS", runs: [] });
        },
    };
}
