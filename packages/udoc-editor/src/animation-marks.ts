// The marks on a slide's animated shapes, while the Animation tab or the Animation
// Pane is open: at the top-left corner of each, the clicks its animations play at,
// and a bolt for those a shape's click plays; and those of a text's paragraphs
// beside each. Pressing one picks its animations.
import type { AnimationId } from "@docmentis/udoc-wasm";
import { subscribeSelector } from "@docmentis/udoc-ui/internal";
import type { OverlayFrame, OverlayItem } from "@docmentis/udoc-ui";
import { actedAnimations, animationMarks } from "./animation-edits.js";
import type { AnimationMark } from "./animation-edits.js";
import { animationLabel } from "./animation-gallery.js";
import { animationTarget } from "./animation-labels.js";
import type { EditHost } from "./edit-client.js";
import type { I18n } from "./i18n/index.js";
import { ICON_ANIMATION_TRIGGER } from "./icons.js";
import type { SlideAnimations } from "./slide-animations.js";
import { editState } from "./state.js";

const OVERLAY_ID = "udoc:animation-marks";

/** A mark's height, and that with the gap under it, in CSS px:
 *  `.udoc-animation-mark`'s. */
const MARK_HEIGHT = 18;
const MARK_STEP = 20;

/** How far left of its shape's corner a mark ends, clear of the selection's
 *  handle there, and the room one takes across, which it keeps from the window's
 *  edge. */
const MARK_GAP = 8;
const MARK_ROOM = 26;

/** Keep the marks drawn over the slide. Returns the teardown. */
export function mountAnimationMarks(host: EditHost, i18n: I18n, animations: SlideAnimations): () => void {
    const { store } = host;

    function items(frame: OverlayFrame): OverlayItem[] {
        const { slideAnimations: shown, pickedAnimations } = editState(store.getState());
        const view = frame.views.find(({ index }) => index === shown?.index);
        if (!shown || !view) return [];
        const acted = new Set(actedAnimations(shown, pickedAnimations).map(({ id }) => id));
        const names = new Map(shown.list.map((animation) => [animation.id, animation]));
        // Below the marks that stand as good as there already.
        const stood: { x: number; top: number; bottom: number }[] = [];
        const placed = (x: number, y: number, height: number): number => {
            let top = Math.max(0, y);
            const under = (): (typeof stood)[number] | undefined =>
                stood.find(
                    (other) => Math.abs(other.x - x) < MARK_ROOM && top < other.bottom && top + height > other.top,
                );
            for (let other = under(); other; other = under()) top = other.bottom;
            stood.push({ x, top, bottom: top + height });
            return top;
        };
        return [...animationMarks(shown.list, shown.paragraphs)].flatMap(([shape, marks]) => {
            const outline = shown.outlines[shape];
            if (!outline) return [];
            // The corner of the box around it, turned or not.
            const [left, above] = [Math.min(...outline.map(({ x }) => x)), Math.min(...outline.map(({ y }) => y))];
            const x = view.x + left * frame.scale - MARK_GAP;
            const whole = marks.filter(({ paragraph }) => paragraph === null);
            const own = new Map<number, AnimationMark[]>();
            for (const mark of marks) {
                if (mark.paragraph === null) continue;
                own.set(mark.paragraph, [...(own.get(mark.paragraph) ?? []), mark]);
            }
            // The shape's own in a column, and those of a paragraph in a row, level
            // with its first line, clear of that column.
            const beside = Math.max(0, ...[...own.values()].map((row) => row.length)) * MARK_ROOM;
            const items: OverlayItem[] = [];
            const add = (key: string, right: number, y: number, height: number, of: readonly AnimationMark[]): void => {
                const at = Math.max(MARK_ROOM, right);
                items.push(item(key, at, placed(at, y, height), of));
            };
            if (whole.length > 0) add(shape, x - beside, view.y + above * frame.scale, whole.length * MARK_STEP, whole);
            for (const [paragraph, row] of [...own].sort(([a], [b]) => a - b)) {
                const { y } = shown.paragraphs[shape]![paragraph]!.at!;
                add(`${shape}:${paragraph}`, x, view.y + y * frame.scale - MARK_HEIGHT / 2, MARK_STEP, row);
            }
            return items;
        });

        /** The overlay's item `key`, holding `marks`, ending at `x`. */
        function item(key: string, x: number, y: number, marks: readonly AnimationMark[]): OverlayItem {
            // Built again only for other marks, and marked as those acted on are.
            const said = JSON.stringify(marks);
            return {
                key,
                x,
                y,
                create: () => {
                    const el = document.createElement("div");
                    el.className = "udoc-animation-marks";
                    el.classList.toggle("udoc-animation-marks--row", marks[0]!.paragraph !== null);
                    return el;
                },
                update: (el: HTMLElement) => {
                    if (el.dataset.marks !== said) {
                        el.dataset.marks = said;
                        el.replaceChildren(...marks.map(({ click, ids }) => mark(click, ids)));
                    }
                    marks.forEach(({ ids }, index) => {
                        const chip = el.children[index] as HTMLElement;
                        const on = ids.some((id) => acted.has(id));
                        chip.classList.toggle("udoc-animation-mark--selected", on);
                        chip.setAttribute("aria-pressed", String(on));
                        chip.title = ids
                            .flatMap((id) => names.get(id) ?? [])
                            .map(
                                (animation) =>
                                    `${animationTarget(shown!, animation, i18n)}, ${animationLabel(animation, i18n)}`,
                            )
                            .join("\n");
                    });
                },
            };
        }
    }

    /** The mark of the animations `ids`, playing at `click`. */
    function mark(click: number | null, ids: readonly AnimationId[]): HTMLElement {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "udoc-animation-mark";
        // The pane has the same by the keyboard.
        chip.tabIndex = -1;
        if (click === null) chip.innerHTML = ICON_ANIMATION_TRIGGER;
        else chip.textContent = String(click);
        // Down on a mark is no press on the slide under it.
        chip.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            e.stopPropagation();
        });
        chip.addEventListener("click", (e) => {
            e.stopPropagation();
            animations.pick(ids);
        });
        return chip;
    }

    const draw = (): void => {
        const shown = editState(store.getState()).slideAnimations;
        if (shown && shown.list.length > 0) host.setOverlay(OVERLAY_ID, items, { aboveSelection: true });
        else host.removeOverlay(OVERLAY_ID);
    };
    const unsubs = [
        subscribeSelector(store, (s) => editState(s).slideAnimations, draw),
        subscribeSelector(store, (s) => editState(s).pickedAnimations, draw),
    ];
    draw();
    return () => {
        for (const unsub of unsubs) unsub();
        host.removeOverlay(OVERLAY_ID);
    };
}
