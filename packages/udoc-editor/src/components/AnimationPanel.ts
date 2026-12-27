// The Animation Panel, the right panel's Animation tab: the animations of the slide
// in hand in the order they play, as PowerPoint lists them. A row says the click
// that starts it, what class of animation it is, by icon and color, what it plays
// on, by its text, and what it is called, over a bar of when it plays after its
// click; those a shape's click plays stand under a heading naming it. Picking rows
// selects those animations, the rows of the ones the Animation tab acts on are
// marked, dragging one moves it in the order, and its menu holds all that is done
// to one. The list holds the keyboard for all its rows, as a list box does: the
// arrows pick, with Alt they move, and Delete removes. The buttons beside the
// panel's title play those picked and move them, Add Animation over the list adds
// to the shapes selected, and the fields under it set when those picked play.
import type { Animation, AnimationId, AnimationPatch } from "@docmentis/udoc-wasm";
import {
    clickNumbers,
    createButton,
    DRAG_THRESHOLD,
    ICON_MORE,
    ICON_PREVIEW_SLIDE,
    ICON_SECTION_DOWN,
    ICON_SECTION_UP,
    ICON_STOP_SLIDE_PREVIEW,
    nameButton,
} from "@docmentis/udoc-ui/internal";
import type { ExtensionPanelView, UIState } from "@docmentis/udoc-ui/internal";
import { actedAnimations, animationSpans, moveCommand, sequenceOf, takesTime } from "../animation-edits.js";
import type { AnimationSpan } from "../animation-edits.js";
import { animationLabel } from "../animation-gallery.js";
import type { GalleryClass } from "../animation-gallery.js";
import { animationPlace, animationTarget, repeatLabel, secondsLabel, triggerLabel } from "../animation-labels.js";
import type { I18n } from "../i18n/index.js";
import {
    ICON_ADD_ANIMATION,
    ICON_ANIMATION_EMPHASIS,
    ICON_ANIMATION_ENTRANCE,
    ICON_ANIMATION_EXIT,
    ICON_ANIMATION_PATH,
    ICON_ANIMATION_TRIGGER,
    ICON_TAB_ANIMATION,
} from "../icons.js";
import { editState } from "../state.js";
import type { ShownAnimations } from "../worker/protocol.js";
import { createAnimationTiming } from "./AnimationTiming.js";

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

export interface AnimationPanelCallbacks {
    /** Select the animations `ids`. */
    pick(ids: readonly AnimationId[]): void;
    /** Remove those picked, or all the slide's where they aren't edited one by
     *  one. */
    remove(): void;
    /** Move `ids` before the animation `before` of their sequence, or past its
     *  last for null. */
    reorder(ids: readonly AnimationId[], before: AnimationId | null): void;
    /** Move those picked `step` places on in their sequence, or back below 0. */
    move(step: number): void;
    /** Write `patch` in those picked. */
    patch(patch: AnimationPatch): void;
    /** Have a click on the shape `trigger` play those picked, or, for null, the
     *  slide show as it moves on. */
    setTrigger(trigger: string | null): void;
    /** Play those picked, or all the slide has where none is, or stop. */
    play(): void;
    /** Whether there are shapes selected in `state` to add an animation to. */
    addable(state: UIState): boolean;
    /** Open the gallery of animations to add under `opener`, or close it. */
    openAddMenu(opener: HTMLElement): void;
    /** Open the menu of those picked at a point of the window. */
    openMenu(x: number, y: number): void;
}

const isGalleryClass = (of: Animation["class"]): of is GalleryClass => of !== undefined && of in ANIMATION_CLASS_ICONS;

/** Build the panel. */
export function createAnimationPanel(i18n: I18n, callbacks: AnimationPanelCallbacks): ExtensionPanelView {
    const el = document.createElement("div");
    el.className = "udoc-animation-panel";
    const notice = document.createElement("div");
    notice.className = "udoc-animation-panel__notice";
    const noticeText = document.createElement("span");
    noticeText.textContent = i18n.t("animationPanel.notEditable");
    const removeAll = createButton({
        text: i18n.t("animationPanel.removeAll"),
        label: i18n.t("animationPanel.removeAll"),
    });
    removeAll.addEventListener("click", () => callbacks.remove());
    notice.append(noticeText, removeAll);
    const add = document.createElement("div");
    add.className = "udoc-animation-panel__add";
    const addButton = createButton({
        icon: ICON_ADD_ANIMATION,
        text: i18n.t("command.addAnimation"),
        label: i18n.t("command.addAnimation"),
        caret: true,
    });
    addButton.setAttribute("aria-haspopup", "menu");
    addButton.setAttribute("aria-expanded", "false");
    addButton.addEventListener("click", (e) => {
        // The menu closes on a press elsewhere, as this would be.
        e.stopPropagation();
        callbacks.openAddMenu(addButton);
    });
    add.append(addButton);
    const empty = document.createElement("div");
    empty.className = "udoc-panel-placeholder";
    empty.textContent = i18n.t("animationPanel.none");
    const list = document.createElement("div");
    list.className = "udoc-animation-panel__list";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-multiselectable", "true");
    list.setAttribute("aria-label", i18n.t("command.animationPanel"));
    list.tabIndex = 0;
    const timing = createAnimationTiming(i18n, callbacks);

    const actions = document.createElement("div");
    actions.className = "udoc-animation-panel__actions";
    const playButton = createButton({ icon: ICON_PREVIEW_SLIDE, label: i18n.t("animationPanel.playAll") });
    playButton.addEventListener("click", () => callbacks.play());
    const earlier = createButton({ icon: ICON_SECTION_UP, label: i18n.t("animationPanel.moveEarlier") });
    earlier.addEventListener("click", () => callbacks.move(-1));
    const later = createButton({ icon: ICON_SECTION_DOWN, label: i18n.t("animationPanel.moveLater") });
    later.addEventListener("click", () => callbacks.move(1));
    actions.append(playButton, earlier, later);

    let shown: ShownAnimations | null = null;
    /** What the rows say, for a pick alone to leave them as they stand. */
    let listed: string | null = null;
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

    /** How long `animation` plays and how often, in words, where it takes time. */
    function lasting(animation: Animation): string {
        const { duration, repeats } = animation;
        const once = typeof repeats === "object" && repeats.times === 1;
        const often = typeof repeats === "string" ? "∞" : `×${i18n.t(repeatLabel(repeats))}`;
        return [
            duration !== undefined && takesTime(animation) ? secondsLabel(duration, i18n.locale) : null,
            once ? null : often,
        ]
            .filter(Boolean)
            .join(" ");
    }

    /** The bar of when an animation of class `kind` plays, drawn to `scale`: fading
     *  out where nothing of its own ends it. */
    function bar({ begin, end }: AnimationSpan, scale: number, kind: GalleryClass | null): HTMLElement {
        const track = document.createElement("span");
        track.className = "udoc-animation-panel__track";
        track.setAttribute("aria-hidden", "true");
        const fill = document.createElement("span");
        fill.className = `udoc-animation-panel__bar${kind ? ` udoc-animation-panel__bar--${kind}` : ""}`;
        fill.classList.toggle("udoc-animation-panel__bar--open", end === null);
        const share = (milliseconds: number): string => `${Math.min(100, (milliseconds / scale) * 100)}%`;
        fill.style.setProperty("--udoc-animation-begin", share(begin));
        fill.style.setProperty("--udoc-animation-length", share((end ?? scale) - begin));
        track.append(fill);
        return track;
    }

    /** The row of `animation` of `of`, saying `click` where it starts that one, and
     *  drawing its `span`, where it says one, to `scale`. */
    function row(
        of: ShownAnimations,
        animation: Animation,
        click: number | null,
        span: AnimationSpan | undefined,
        scale: number,
    ): HTMLElement {
        const { id, start } = animation;
        const kind = isGalleryClass(animation.class) ? animation.class : null;
        const target = animationTarget(of, animation, i18n);
        const place = animationPlace(of, animation, i18n);
        const name = animationLabel(animation, i18n);
        const startName = i18n.t(`animationStart.${start}`);
        const lasts = lasting(animation);
        const delay =
            animation.delay > 0
                ? `${i18n.t("animationTiming.delay")} ${secondsLabel(animation.delay, i18n.locale)}`
                : null;
        const item = document.createElement("div");
        item.className = "udoc-animation-panel__row";
        item.id = `udoc-animation-${id}`;
        item.dataset.animation = id;
        item.setAttribute("role", "option");
        const number = document.createElement("span");
        number.className = "udoc-animation-panel__click";
        number.textContent = click === null ? "" : String(click);
        const icon = document.createElement("span");
        icon.className = `udoc-animation-panel__icon${kind ? ` udoc-animation-panel__icon--${kind}` : ""}`;
        icon.innerHTML = kind ? ANIMATION_CLASS_ICONS[kind] : ICON_TAB_ANIMATION;
        const text = document.createElement("span");
        text.className = "udoc-animation-panel__text";
        const title = document.createElement("span");
        title.className = "udoc-animation-panel__target";
        title.dir = "auto";
        title.textContent = target;
        const how = document.createElement("span");
        how.className = "udoc-animation-panel__how";
        const preset = document.createElement("span");
        preset.className = "udoc-animation-panel__preset";
        preset.textContent = [name, start === "onClick" ? null : startName].filter(Boolean).join(" · ");
        const time = document.createElement("span");
        time.className = "udoc-animation-panel__time";
        time.textContent = lasts;
        how.append(preset, time);
        text.append(title, how);
        if (span) text.append(bar(span, scale, kind));
        const timed = [name, startName, lasts, delay].filter(Boolean);
        item.title = [target, place, timed.join(" · ")].filter(Boolean).join("\n");
        item.setAttribute(
            "aria-label",
            [number.textContent, target, place, kind && i18n.t(`animationClass.${kind}`), ...timed]
                .filter(Boolean)
                .join(", "),
        );
        item.append(number, icon, text);
        if (of.editable) {
            const menu = createButton({
                icon: ICON_MORE,
                label: i18n.t("animationPanel.menu", { animation: `${target}, ${name}` }),
            });
            menu.classList.add("udoc-animation-panel__menu");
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
            el.replaceChildren(...(shown ? [add, empty] : []));
            return;
        }
        const of = shown;
        const { list: animations, editable } = of;
        const clicks = clickNumbers(animations);
        const { spans, scale } = animationSpans(animations);
        const parts: HTMLElement[] = [];
        for (const trigger of new Set(animations.map((animation) => animation.trigger))) {
            const group = document.createElement("div");
            if (trigger !== undefined) {
                const name = i18n.t(triggerLabel(of, trigger, i18n));
                group.setAttribute("role", "group");
                group.setAttribute("aria-label", name);
                const heading = document.createElement("div");
                heading.className = "udoc-animation-panel__trigger";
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
                const item = row(of, animation, click === said ? null : click, spans.get(animation.id), scale);
                said = click;
                rows.set(animation.id, item);
                group.append(item);
            }
            parts.push(group);
        }
        list.replaceChildren(...parts);
        list.classList.toggle("udoc-animation-panel__list--disabled", !editable);
        list.setAttribute("aria-disabled", String(!editable));
        // Left where they are where they stand already, so the list keeps the
        // keyboard through an edit.
        if (list.parentElement !== el || (notice.parentElement === el) === editable) {
            el.replaceChildren(editable ? add : notice, list, timing.el);
        }
        if (cursor !== null && !rows.has(cursor)) cursor = null;
    }

    function mark(): void {
        const before = marked.join();
        const acted = actedAnimations(shown);
        marked = acted.map(({ id }) => id);
        timing.show(shown, acted);
        earlier.disabled = moveCommand(shown?.list ?? [], marked, -1) === null;
        later.disabled = moveCommand(shown?.list ?? [], marked, 1) === null;
        for (const [id, item] of rows) {
            const on = marked.includes(id);
            item.classList.toggle("udoc-animation-panel__row--selected", on);
            item.setAttribute("aria-selected", String(on));
        }
        if (cursor === null || !marked.includes(cursor)) cursor = marked[0] ?? cursor;
        // Shift goes on from one picked on the slide too.
        if (anchor === null || !marked.includes(anchor)) anchor = cursor;
        if (cursor !== null && rows.has(cursor)) list.setAttribute("aria-activedescendant", `udoc-animation-${cursor}`);
        else list.removeAttribute("aria-activedescendant");
        if (marked.join() !== before && cursor !== null) rows.get(cursor)?.scrollIntoView({ block: "nearest" });
    }

    /** Show what the button beside the title plays in `state`. */
    function showPlay(state: UIState): void {
        const playing = state.slidePreviewing;
        const label = playing
            ? "command.stopSlidePreview"
            : marked.length > 0
              ? "animationPanel.playSelected"
              : "animationPanel.playAll";
        if (playButton.dataset.does !== label) {
            playButton.dataset.does = label;
            playButton.innerHTML = playing ? ICON_STOP_SLIDE_PREVIEW : ICON_PREVIEW_SLIDE;
            nameButton(playButton, i18n.t(label));
        }
        // Played where the slide is the one shown.
        playButton.disabled = !playing && !(shown && shown.list.length > 0 && shown.index === state.pageIndex);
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
            item.classList.toggle("udoc-animation-panel__row--drop-before", other === before);
            item.classList.toggle(
                "udoc-animation-panel__row--drop-after",
                before === null && other === stay[stay.length - 1],
            );
        }
    }
    function endDrag(): { id: AnimationId; before: AnimationId | null | undefined } | null {
        const ended = drag;
        drag = null;
        list.classList.remove("udoc-animation-panel__list--dragging");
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
            list.classList.add("udoc-animation-panel__list--dragging");
        }
        const view = list.getBoundingClientRect();
        if (e.clientY < view.top + SCROLL_EDGE) list.scrollTop -= SCROLL_STEP;
        else if (e.clientY > view.bottom - SCROLL_EDGE) list.scrollTop += SCROLL_STEP;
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
            // Of a shape selected, its animations, where the slide's takes it.
            callbacks.remove();
        } else if (e.key === "Escape" && drag && dragged) {
            endDrag();
        } else if (e.key.toLowerCase() === "a" && (e.ctrlKey || e.metaKey)) {
            callbacks.pick(ids);
        } else if (step !== undefined && e.altKey) {
            callbacks.move(step);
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
        actions,
        sync(state: UIState) {
            const next = editState(state);
            if (next.slideAnimations !== shown || listed === null) {
                shown = next.slideAnimations;
                const { slide, list, editable, shapes, paragraphs } = shown ?? {};
                const says = JSON.stringify([slide, list, editable, shapes, paragraphs]);
                if (says !== listed) {
                    listed = says;
                    endDrag();
                    renderRows();
                }
                mark();
            }
            showPlay(state);
            addButton.disabled = !callbacks.addable(state);
        },
        destroy() {
            el.remove();
        },
    };
}
