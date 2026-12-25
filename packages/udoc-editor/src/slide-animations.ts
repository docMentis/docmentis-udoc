// The animations of the slide in hand, kept in edit mode's state for the
// Animation tab, the Animation Pane and the marks on the slide, and picking some
// of them.
import type { AnimationId, UDocSelection } from "@docmentis/udoc-wasm";
import { subscribeSelector } from "@docmentis/udoc-ui/internal";
import type { UIState } from "@docmentis/udoc-ui/internal";
import { picksKept, selectedSlideShapes, shapesOf } from "./animation-edits.js";
import type { EditHost } from "./edit-client.js";
import { editsDocument } from "./mode.js";
import { editState, updateEditState } from "./state.js";
import type { SlideShapes } from "./worker/protocol.js";

/** The animations of the slide in hand, mounted into a shell. */
export interface SlideAnimations {
    /** Pick the animations `ids`, and select the shapes they play on. */
    pick(ids: readonly AnimationId[]): void;
    destroy(): void;
}

/** Whether `s` shows a slide's animations: with the Animation tab or the Animation
 *  Pane open over a deck's own slides, as edit mode edits it. */
function showsAnimations(s: UIState): boolean {
    return (
        s.status === "ready" &&
        s.docType === "presentation" &&
        s.presentationView === "normal" &&
        editsDocument(s.mode) &&
        (s.activeTab === "animation" || s.activePanel === "animation")
    );
}

/** Keep `EditState.slideAnimations` and `EditState.pickedAnimations` in step with
 *  the slide shown, the selection and the document. */
export function mountSlideAnimations(host: EditHost): SlideAnimations {
    const { store, client, edit } = host;
    let selected: SlideShapes | null = null;
    /** The pages the last frame showed, 0-based. */
    let visible: readonly number[] = [];
    // Latest-wins: a read overtaken by the next drops its answer.
    let reads = 0;
    /** The picks whose own selection is still on its way. */
    let picking = 0;

    const read = async (): Promise<void> => {
        const current = ++reads;
        const state = store.getState();
        const next = showsAnimations(state) ? await edit.slideAnimations(state.pageIndex, visible, selected) : null;
        if (current !== reads) return;
        const { slideAnimations: before, pickedAnimations: picked } = editState(store.getState());
        const kept = picking > 0 && next ? picked : picksKept(picked, before, next);
        // Most edits leave them as they were, and have nothing to draw again.
        const same = JSON.stringify(next) === JSON.stringify(before);
        if (same && kept === picked) return;
        updateEditState(store, { slideAnimations: same ? before : next, pickedAnimations: kept });
    };

    const unsubs = [
        subscribeSelector(
            store,
            (s) => (showsAnimations(s) ? `${s.docGeneration}:${s.pageIndex}` : null),
            () => void read(),
        ),
        client.onDocumentChanged(() => void read()),
        client.onSelection(({ selection }) => {
            const next = selectedSlideShapes(selection);
            if (JSON.stringify(next) === JSON.stringify(selected)) return;
            selected = next;
            void read();
        }),
        // The slide of the shapes selected is the one in hand while it shows.
        client.onPageViews(({ views }) => {
            const next = views.map(({ index }) => index);
            if (next.join() === visible.join()) return;
            visible = next;
            if (selected) void read();
        }),
    ];
    void read();

    return {
        pick(ids) {
            const shown = editState(store.getState()).slideAnimations;
            if (!shown) return;
            updateEditState(store, { pickedAnimations: [...ids] });
            const shapes = shapesOf(shown.list.filter(({ id }) => ids.includes(id)));
            const selection: UDocSelection = {
                presentation:
                    shapes.length > 0
                        ? { shapes: { container: { slide: shown.slide }, selection: { shapes } } }
                        : "none",
            };
            picking += 1;
            client.setSelection(selection);
            // Answered once the selection just made has been reported.
            void client.selection().finally(() => {
                picking -= 1;
            });
        },
        destroy() {
            reads += 1;
            for (const unsub of unsubs) unsub();
        },
    };
}
