// The Animation Pane, the right panel's Animation tab: the animations of the slide
// in hand in the order they play, as PowerPoint lists them. A row says the click
// that starts it, what class of animation it is, by icon and color, the shape it
// plays on and what it is called; those a shape's click plays stand under a
// heading naming it. Picking rows selects their shapes, the rows of the animations
// the Animation tab acts on are marked, dragging one moves it in the order, and
// its menu holds what it starts on and Remove. The list holds the keyboard for all
// its rows, as a list box does: the arrows pick, with Alt they move, and Delete
// removes.
import type { Animation, AnimationId } from "@docmentis/udoc-wasm";
import { clickNumbers, createButton, DRAG_THRESHOLD, ICON_MORE } from "@docmentis/udoc-ui/internal";
import type { ExtensionPanelView, UIState } from "@docmentis/udoc-ui/internal";
import { actedAnimations, sequenceOf } from "../animation-edits.js";
import { galleryPresetOf } from "../animation-gallery.js";
import type { GalleryClass } from "../animation-gallery.js";
import type { I18n } from "../i18n/index.js";
import {
    ICON_ANIMATION_EMPHASIS,
    ICON_ANIMATION_ENTRANCE,
    ICON_ANIMATION_EXIT,
    ICON_ANIMATION_PATH,
    ICON_ANIMATION_TRIGGER,
    ICON_TAB_ANIMATION,
} from "../icons.js";
import { editState } from "../state.js";
import type { ShownAnimations } from "../worker/protocol.js";

/** The icon of each class of animation. */
export const ANIMATION_CLASS_ICONS: Readonly<Record<GalleryClass, string>> = {
    entrance: ICON_ANIMATION_ENTRANCE,
    emphasis: ICON_ANIMATION_EMPHASIS,
    exit: ICON_ANIMATION_EXIT,
    path: ICON_ANIMATION_PATH,
};

/** How near the edge of the list a drag scrolls it, and by how much, in px. */
const SCROLL_EDGE = 24;
const SCROLL_STEP = 8;

export interface AnimationPaneCallbacks {
    /** Pick the animations `ids`, and select the shapes they play on. */
    pick(ids: readonly AnimationId[]): void;
    /** Remove those picked, or all the slide's where they aren't edited one by
     *  one. */
    remove(): void;
    /** Move `ids` before the animation `before` of their sequence, or past its
     *  last for null. */
    reorder(ids: readonly AnimationId[], before: AnimationId | null): void;
    /** Open the menu of those picked at a point of the window. */
    openMenu(x: number, y: number): void;
}

/** The paragraphs of its shape `animation` plays on, in words, or null for the
 *  whole of it. */
function animationParagraphs({ target }: Animation, i18n: I18n): string | null {
    if (!target?.paragraphs) return null;
    const [first, last] = [target.paragraphs.first + 1, target.paragraphs.last + 1];
    return first === last
        ? i18n.t("animationPane.paragraph", { number: first })
        : i18n.t("animationPane.paragraphs", { first, last });
}

/** What `animation` plays on, in words. */
export function animationTarget(animation: Animation, i18n: I18n): string {
    const shape = animation.target?.name ?? i18n.t("animationPane.noShape");
    return [shape, animationParagraphs(animation, i18n)].filter(Boolean).join(", ");
}

/** What `animation` is called: Custom, for one PowerPoint's gallery hasn't. */
export function animationName({ preset }: Animation, i18n: I18n): string {
    return i18n.t((preset && galleryPresetOf(preset)?.label) ?? "animationPane.custom");
}

const isGalleryClass = (of: Animation["class"]): of is GalleryClass => of !== undefined && of in ANIMATION_CLASS_ICONS;

/** Build the pane. */
export function createAnimationPane(i18n: I18n, callbacks: AnimationPaneCallbacks): ExtensionPanelView {
    const el = document.createElement("div");
    el.className = "udoc-animation-pane";
    const notice = document.createElement("div");
    notice.className = "udoc-animation-pane__notice";
    const noticeText = document.createElement("span");
    noticeText.textContent = i18n.t("animationPane.notEditable");
    const removeAll = createButton({
        text: i18n.t("animationPane.removeAll"),
        label: i18n.t("animationPane.removeAll"),
    });
    removeAll.addEventListener("click", () => callbacks.remove());
    notice.append(noticeText, removeAll);
    const empty = document.createElement("div");
    empty.className = "udoc-panel-placeholder";
    empty.textContent = i18n.t("animationPane.none");
    const list = document.createElement("div");
    list.className = "udoc-animation-pane__list";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-multiselectable", "true");
    list.setAttribute("aria-label", i18n.t("command.animationPane"));
    list.tabIndex = 0;

    let shown: ShownAnimations | null = null;
    let picked: readonly AnimationId[] | null = null;
    /** The rows, by the animations they are of, in the order they stand. */
    let rows = new Map<AnimationId, HTMLElement>();
    let marked: readonly AnimationId[] = [];
    /** The row the arrow keys go on from, and the one Shift picks from. */
    let cursor: AnimationId | null = null;
    let anchor: AnimationId | null = null;
    let drag: { id: AnimationId; y: number; before: AnimationId | null | undefined } | null = null;
    /** Whether the press that just ended was a drag, whose click picks nothing. */
    let dragged = false;

    const order = (): AnimationId[] => [...rows.keys()];
    const rowAt = (target: EventTarget | null): AnimationId | null =>
        (target instanceof Element && target.closest<HTMLElement>("[data-animation]")?.dataset.animation) || null;

    /** Pick `id` as a press of its row does: alone, or, with the keys held, added
     *  to those picked or taken from them, or all from the last one pressed. */
    function choose(id: AnimationId, keys: { toggle: boolean; range: boolean }): void {
        cursor = id;
        if (keys.range && anchor !== null && rows.has(anchor)) {
            const ids = order();
            const [from, to] = [ids.indexOf(anchor), ids.indexOf(id)].sort((a, b) => a - b) as [number, number];
            callbacks.pick(ids.slice(from, to + 1));
            return;
        }
        anchor = id;
        if (!keys.toggle) callbacks.pick([id]);
        else callbacks.pick(marked.includes(id) ? marked.filter((other) => other !== id) : [...marked, id]);
    }

    /** Open the menu of `id` at a point, picking it first where it isn't. */
    function openMenu(id: AnimationId, x: number, y: number): void {
        if (!marked.includes(id)) choose(id, { toggle: false, range: false });
        callbacks.openMenu(x, y);
    }

    /** The row of `animation`, saying `click` where it starts that one. */
    function row(animation: Animation, click: number | null): HTMLElement {
        const { id, start } = animation;
        const of = isGalleryClass(animation.class) ? animation.class : null;
        const target = animationTarget(animation, i18n);
        const name = animationName(animation, i18n);
        const startName = i18n.t(`animationStart.${start}`);
        const item = document.createElement("div");
        item.className = "udoc-animation-pane__row";
        item.id = `udoc-animation-${id}`;
        item.dataset.animation = id;
        item.setAttribute("role", "option");
        const number = document.createElement("span");
        number.className = "udoc-animation-pane__click";
        number.textContent = click === null ? "" : String(click);
        const icon = document.createElement("span");
        icon.className = `udoc-animation-pane__icon${of ? ` udoc-animation-pane__icon--${of}` : ""}`;
        icon.innerHTML = of ? ANIMATION_CLASS_ICONS[of] : ICON_TAB_ANIMATION;
        const text = document.createElement("span");
        text.className = "udoc-animation-pane__text";
        const shape = document.createElement("span");
        shape.className = "udoc-animation-pane__shape";
        shape.textContent = animation.target?.name ?? target;
        const preset = document.createElement("span");
        preset.className = "udoc-animation-pane__preset";
        // The paragraphs here, where a long name of the shape can't cut them off.
        preset.textContent = [animationParagraphs(animation, i18n), name, start === "onClick" ? null : startName]
            .filter(Boolean)
            .join(" · ");
        text.append(shape, preset);
        item.title = `${target}\n${name} · ${startName}`;
        item.setAttribute(
            "aria-label",
            [number.textContent, target, of && i18n.t(`animationClass.${of}`), name, startName]
                .filter(Boolean)
                .join(", "),
        );
        item.append(number, icon, text);
        if (shown?.editable) {
            const menu = createButton({
                icon: ICON_MORE,
                label: i18n.t("animationPane.menu", { animation: `${target}, ${name}` }),
            });
            menu.classList.add("udoc-animation-pane__menu");
            // The list keeps the keyboard, and has the menu by its own key.
            menu.tabIndex = -1;
            menu.addEventListener("pointerdown", (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
            menu.addEventListener("click", (e) => {
                e.stopPropagation();
                const box = menu.getBoundingClientRect();
                openMenu(id, box.left, box.bottom);
            });
            item.append(menu);
        }
        return item;
    }

    /** Lay the rows out again: the slide's own sequence, then a heading and the
     *  rows of each shape whose click plays some. */
    function renderRows(): void {
        rows = new Map();
        if (!shown || shown.list.length === 0) {
            el.replaceChildren(...(shown ? [empty] : []));
            return;
        }
        const { list: animations, editable, triggers } = shown;
        const clicks = clickNumbers(animations);
        const parts: HTMLElement[] = [];
        for (const trigger of new Set(animations.map((animation) => animation.trigger))) {
            const group = document.createElement("div");
            if (trigger !== undefined) {
                const name = i18n.t("animationPane.onClickOf", { shape: triggers[trigger] ?? "" });
                group.setAttribute("role", "group");
                group.setAttribute("aria-label", name);
                const heading = document.createElement("div");
                heading.className = "udoc-animation-pane__trigger";
                heading.setAttribute("aria-hidden", "true");
                const icon = document.createElement("span");
                icon.innerHTML = ICON_ANIMATION_TRIGGER;
                const text = document.createElement("span");
                text.textContent = name;
                heading.append(icon, text);
                group.append(heading);
            } else {
                group.setAttribute("role", "presentation");
            }
            // Said once, by the first at it: 0 where none starts it.
            let said: number | null = null;
            for (const animation of animations.filter((one) => one.trigger === trigger)) {
                const click = clicks.get(animation.id)!;
                const item = row(animation, click === said ? null : click);
                said = click;
                rows.set(animation.id, item);
                group.append(item);
            }
            parts.push(group);
        }
        list.replaceChildren(...parts);
        list.classList.toggle("udoc-animation-pane__list--disabled", !editable);
        list.setAttribute("aria-disabled", String(!editable));
        // Left where they are where they stand already, so the list keeps the
        // keyboard through an edit.
        if (list.parentElement !== el || (notice.parentElement === el) === editable) {
            el.replaceChildren(...(editable ? [] : [notice]), list);
        }
        if (cursor !== null && !rows.has(cursor)) cursor = null;
    }

    function mark(): void {
        const before = marked.join();
        marked = actedAnimations(shown, picked ?? []).map(({ id }) => id);
        for (const [id, item] of rows) {
            const on = marked.includes(id);
            item.classList.toggle("udoc-animation-pane__row--selected", on);
            item.setAttribute("aria-selected", String(on));
        }
        if (cursor === null || !marked.includes(cursor)) cursor = marked[0] ?? cursor;
        if (cursor !== null && rows.has(cursor)) list.setAttribute("aria-activedescendant", `udoc-animation-${cursor}`);
        else list.removeAttribute("aria-activedescendant");
        if (marked.join() !== before && cursor !== null) rows.get(cursor)?.scrollIntoView({ block: "nearest" });
    }

    /** Move those picked, or `id` alone where it isn't, before `before`. */
    function move(id: AnimationId, before: AnimationId | null): void {
        const ids = marked.includes(id) ? marked : [id];
        if (!marked.includes(id)) callbacks.pick(ids);
        callbacks.reorder(ids, before);
    }

    list.addEventListener("click", (e) => {
        const id = rowAt(e.target);
        if (dragged || id === null || !shown?.editable) return;
        choose(id, { toggle: e.ctrlKey || e.metaKey, range: e.shiftKey });
    });
    list.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!shown?.editable) return;
        // The keyboard's own opens it on the row it stands at.
        const id = rowAt(e.target);
        if (id !== null) return openMenu(id, e.clientX, e.clientY);
        const at = cursor === null ? undefined : rows.get(cursor)?.getBoundingClientRect();
        if (cursor !== null && at) openMenu(cursor, at.left, at.bottom);
    });

    /** The animations a drag of `id` lands among: its sequence, those moved
     *  left out. */
    const others = (id: AnimationId): AnimationId[] => {
        const moved = marked.includes(id) ? marked : [id];
        return sequenceOf(shown?.list ?? [], id)
            .map((animation) => animation.id)
            .filter((other) => !moved.includes(other));
    };
    function showDrop(before: AnimationId | null | undefined, id: AnimationId): void {
        const stay = others(id);
        for (const [other, item] of rows) {
            item.classList.toggle("udoc-animation-pane__row--drop-before", other === before);
            item.classList.toggle(
                "udoc-animation-pane__row--drop-after",
                before === null && other === stay[stay.length - 1],
            );
        }
    }
    function endDrag(): { id: AnimationId; before: AnimationId | null | undefined } | null {
        const ended = drag;
        drag = null;
        list.classList.remove("udoc-animation-pane__list--dragging");
        if (ended) showDrop(undefined, ended.id);
        return ended;
    }
    list.addEventListener("pointerdown", (e) => {
        dragged = false;
        const id = rowAt(e.target);
        if (e.button !== 0 || id === null || !shown?.editable) return;
        drag = { id, y: e.clientY, before: undefined };
    });
    list.addEventListener("pointermove", (e) => {
        if (!drag) return;
        if (!dragged) {
            if (Math.abs(e.clientY - drag.y) < DRAG_THRESHOLD) return;
            dragged = true;
            list.setPointerCapture(e.pointerId);
            list.classList.add("udoc-animation-pane__list--dragging");
        }
        const scroller = list.closest(".udoc-right-panel__content");
        const view = scroller?.getBoundingClientRect();
        if (scroller && view) {
            if (e.clientY < view.top + SCROLL_EDGE) scroller.scrollTop -= SCROLL_STEP;
            else if (e.clientY > view.bottom - SCROLL_EDGE) scroller.scrollTop += SCROLL_STEP;
        }
        const below = others(drag.id).find((id) => {
            const box = rows.get(id)!.getBoundingClientRect();
            return e.clientY < box.top + box.height / 2;
        });
        drag.before = below ?? null;
        showDrop(drag.before, drag.id);
    });
    list.addEventListener("pointerup", () => {
        const ended = endDrag();
        if (ended && dragged && ended.before !== undefined) move(ended.id, ended.before);
    });
    list.addEventListener("pointercancel", () => endDrag());

    list.addEventListener("keydown", (e) => {
        if (!shown?.editable) return;
        const ids = order();
        const at = cursor === null ? -1 : ids.indexOf(cursor);
        const step = { ArrowUp: -1, ArrowDown: 1, Home: -ids.length, End: ids.length }[e.key];
        if (e.key === "Delete" || e.key === "Backspace") {
            // Never the shapes, which it deletes where the slide has the keyboard.
            callbacks.remove();
        } else if (e.key === "Escape" && drag && dragged) {
            endDrag();
        } else if (e.key.toLowerCase() === "a" && (e.ctrlKey || e.metaKey)) {
            callbacks.pick(ids);
        } else if (step !== undefined && e.altKey && cursor !== null) {
            const sequence = sequenceOf(shown.list, cursor).map(({ id }) => id);
            const moved = sequence.filter((id) => (marked.includes(cursor!) ? marked : [cursor!]).includes(id));
            const next =
                step < 0
                    ? sequence[Math.max(0, sequence.indexOf(moved[0]!) + step)]
                    : sequence[sequence.indexOf(moved[moved.length - 1]!) + step + 1];
            move(cursor, next ?? null);
        } else if (step !== undefined) {
            // From no row, the first or the last.
            const to = at < 0 ? (step > 0 ? 0 : ids.length - 1) : Math.min(ids.length - 1, Math.max(0, at + step));
            const id = ids[to];
            if (id !== undefined) choose(id, { toggle: false, range: e.shiftKey });
        } else {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
    });

    return {
        el,
        sync(state: UIState) {
            const next = editState(state);
            if (next.slideAnimations === shown && next.pickedAnimations === picked) return;
            const relist = next.slideAnimations !== shown || picked === null;
            shown = next.slideAnimations;
            picked = next.pickedAnimations;
            if (relist) {
                endDrag();
                renderRows();
            }
            mark();
        },
        destroy() {
            el.remove();
        },
    };
}
