// The animations of the slide in hand, kept in edit mode's state for the
// Animation tab, the Animation Panel and the marks on the slide, with those the
// engine has selected; and selecting some of them.
import type { AnimationId, UDocSelection } from "@docmentis/udoc-wasm";
import { allowsEdit, subscribeSelector } from "@docmentis/udoc-ui/internal";
import type { UIState } from "@docmentis/udoc-ui/internal";
import { slideSelection, withPicked } from "./animation-edits.js";
import type { EditHost } from "./edit-client.js";
import { editsDocument } from "./mode.js";
import { editState, updateEditState } from "./state.js";
import type { SlideSelection } from "./worker/protocol.js";

/** The animations of the slide in hand, mounted into a shell. */
export interface SlideAnimations {
    /** Select the animations `ids` of it, and nothing else. */
    pick(ids: readonly AnimationId[]): void;
    destroy(): void;
}

/** Select the animations `ids` of the slide `slide`, or nothing for none. */
export function selectAnimations(client: EditHost["client"], slide: string, ids: readonly AnimationId[]): void {
    client.setSelection({ presentation: ids.length > 0 ? { animations: { slide, ids: [...ids] } } : "none" });
}

/** Whether `s` edits a deck's own slides. */
function editsSlides(s: UIState): boolean {
    return (
        s.status === "ready" && s.docType === "presentation" && s.presentationView === "normal" && editsDocument(s.mode)
    );
}

/** Whether `s` shows a slide's animations: with the Animation tab or the Animation
 *  Panel open over a deck's own slides, as edit mode edits it. */
function showsAnimations(s: UIState): boolean {
    return editsSlides(s) && (s.activeTab === "animation" || s.activePanel === "animation");
}

/** Keep `EditState.slideAnimations` in step with the slide shown, the selection and
 *  the document. */
export function mountSlideAnimations(host: EditHost): SlideAnimations {
    const { store, client, edit } = host;
    let selected: SlideSelection | null = null;
    /** The pages the last frame showed, 0-based. */
    let visible: readonly number[] = [];
    // Latest-wins: a read overtaken by the next drops its answer.
    let reads = 0;
    /** The picks the engine hasn't answered yet, whose reports of what was selected
     *  before them say nothing. */
    let picking = 0;
    /** Whether {@link leave} has selected something the engine hasn't reported. */
    let leaving = false;

    const read = async (): Promise<void> => {
        const current = ++reads;
        const state = store.getState();
        const next = showsAnimations(state) ? await edit.slideAnimations(state.pageIndex, visible, selected) : null;
        if (current !== reads) return;
        // Most edits leave them as they were, and have nothing to draw again.
        if (JSON.stringify(next) === JSON.stringify(editState(store.getState()).slideAnimations)) return;
        updateEditState(store, { slideAnimations: next });
    };

    const select = (selection: UDocSelection | null): void => {
        const next = slideSelection(selection);
        if (JSON.stringify(next) === JSON.stringify(selected)) return;
        selected = next;
        void read();
    };

    /** Select the shapes the animations selected play on in place of them, or in a
     *  mode or a view that edits none, nothing, once no list of them is on show:
     *  what is selected can be seen to be. */
    const leave = (): void => {
        const state = store.getState();
        if (!selected || selected.animations.length === 0 || state.status !== "ready") return;
        const shown = editState(state).slideAnimations;
        const shapes = editsSlides(state) && shown?.slide === selected.slide ? shown.selected : [];
        leaving = true;
        client.setSelection({
            presentation:
                shapes.length > 0
                    ? { shapes: { container: { slide: selected.slide }, selection: { shapes: [...shapes] } } }
                    : "none",
        });
    };

    const unsubs = [
        // Shapes selected open the Shape tab, but for these: the reader has just
        // opened the tab they want.
        store.subscribeAction((action, before) => {
            if (!leaving || action.type !== "SET_SELECTION_CAPABILITIES") return;
            if (allowsEdit(action.capabilities, "animation.deleteAnimations")) return;
            leaving = false;
            store.dispatch({ type: "SET_TAB", tab: before.activeTab });
        }),
        subscribeSelector(
            store,
            (s) => (showsAnimations(s) ? `${s.docGeneration}:${s.pageIndex}` : null),
            (shows) => {
                if (shows === null) leave();
                void read();
            },
        ),
        client.onDocumentChanged(() => void read()),
        client.onSelection(({ selection }) => {
            if (picking === 0) select(selection);
        }),
        // The slide of what is selected is the one in hand while it shows.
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
            // Shown at once, for the next key or a menu to act on: a read under way
            // is of what was selected before.
            selected = ids.length > 0 ? { slide: shown.slide, shapes: [], animations: [...ids] } : null;
            updateEditState(store, { slideAnimations: withPicked(shown, ids) });
            selectAnimations(client, shown.slide, ids);
            void read();
            picking += 1;
            const answered = (selection: UDocSelection | null): void => {
                picking -= 1;
                if (picking === 0) select(selection);
            };
            client.selection().then(answered, () => answered(null));
        },
        destroy() {
            reads += 1;
            for (const unsub of unsubs) unsub();
        },
    };
}
