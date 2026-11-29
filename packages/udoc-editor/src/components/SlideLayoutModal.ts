// The slide layout picker — a modal grid of slide-layout thumbnails, opened from
// the presentation Slide tab's "New Slide" and "Layout" buttons. Picking a
// layout inserts a new slide built on it (its content placeholders seeded), or
// puts the slides changed on it; the thumbnail *is* the layout's identity, since
// layouts carry no name/type in the model.
//
// Storeless and imperative, like the other modals (PageSettingsModal): mounted
// once by the shell and reused. `open(ctx)` seeds it with what it is for, the
// layout roster, the preview renderer, and the pick callback that turns a click
// into a command; it owns no document state of its own.
//
// Layout previews render off a non-current plane (each slide master's own layout
// plane) via the plane-aware paged render path, so opening the picker never
// disturbs the slide plane the user is editing.

import type { Size } from "@docmentis/udoc-ui/internal";
import { ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n } from "../i18n/index.js";

/** Output pixels per document point for a layout preview — a modest raster
 *  (a 960-pt slide → 240 px), downscaled by CSS into its grid cell. */
const PREVIEW_SCALE = 0.25;

/** The slide size a cell is shaped as when the deck's isn't known — a 16:9
 *  slide, PowerPoint's default, in points. */
const DEFAULT_SLIDE_SIZE: Size = { width: 960, height: 540 };

/** One pickable slide layout: the id a slide is created on, plus where its
 *  preview renders — the slide masters' plane, and its page there (after its
 *  slide master's, `1 + its index` on). */
export interface LayoutOption {
    /** The slide-layout id (hex key) — what a slide is created or put on. */
    layout: string;
    /** The slide masters' plane the preview renders on. */
    plane: number;
    /** The page index within that plane: after its slide master's. */
    page: number;
    /** The name the file gives the slide layout ("Title Slide"), or null for
     *  none. */
    name: string | null;
}

/** What `open` needs: what the picker is for, the layouts to choose from, how to
 *  render a preview, and what a pick does. */
export interface SlideLayoutContext {
    /** The heading it shows: the command that opened it. */
    heading: string;
    /** The name a screen reader gives the dialog. */
    label: string;
    /** The slide layout to mark as the one in use, or null for none. */
    current: string | null;
    /** The layouts to offer, in roster order. */
    options: LayoutOption[];
    /** The deck's slide size in points, which every slide layout shares — the
     *  shape of the cells before their previews land; null when unknown, for a
     *  16:9 slide's. */
    slideSize: Size | null;
    /** Render a one-shot preview of a page on a plane, at `scale` output px per
     *  point — resolves with a bitmap the caller owns. */
    renderPreview: (plane: number, page: number, scale: number) => Promise<ImageBitmap>;
    /** Act on `layout`, picked; the picker has closed. */
    onPick: (layout: string) => void;
}

/**
 * Build the layout picker modal. The returned handle is mounted once by the
 * shell; `open` re-seeds it with the current layout roster each time.
 */
export function createSlideLayoutModal(i18n: I18n) {
    const el = document.createElement("div");
    el.className = "udoc-slide-picker";
    el.style.display = "none";

    const backdrop = document.createElement("div");
    backdrop.className = "udoc-slide-picker__backdrop";

    const dialog = document.createElement("div");
    dialog.className = "udoc-slide-picker__dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");

    const header = document.createElement("div");
    header.className = "udoc-slide-picker__header";
    const heading = document.createElement("h2");
    heading.className = "udoc-slide-picker__heading";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "udoc-slide-picker__close";
    closeBtn.setAttribute("aria-label", i18n.t("common.close"));
    closeBtn.title = i18n.t("common.close");
    closeBtn.innerHTML = ICON_CLEAR;
    header.append(heading, closeBtn);

    const grid = document.createElement("div");
    grid.className = "udoc-slide-picker__grid";
    grid.setAttribute("role", "listbox");
    grid.setAttribute("aria-label", i18n.t("newSlide.layouts"));

    dialog.append(header, grid);
    el.append(backdrop, dialog);

    let isOpen = false;
    let returnFocus: HTMLElement | null = null;
    let ctx: SlideLayoutContext | null = null;
    // Bumped on every open/close so a preview that resolves after the picker
    // moved on is discarded (its bitmap closed) instead of drawn stale.
    let epoch = 0;
    const unsubEvents: Array<() => void> = [];

    function pick(layout: string): void {
        const chosen = ctx;
        close();
        chosen?.onPick(layout);
    }

    /** Build one layout cell: a button holding a canvas the preview draws into,
     *  sized as the preview will be, so the cell takes its shape from the start. */
    function buildCell(option: LayoutOption, index: number, slideSize: Size, myEpoch: number): HTMLButtonElement {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "udoc-slide-picker__cell";
        cell.setAttribute("role", "option");
        const name = option.name ?? i18n.t("newSlide.layout", { index: index + 1 });
        cell.title = name;
        cell.setAttribute("aria-label", name);
        const current = option.layout === ctx?.current;
        cell.setAttribute("aria-selected", String(current));
        cell.classList.toggle("udoc-slide-picker__cell--current", current);
        const canvas = document.createElement("canvas");
        canvas.className = "udoc-slide-picker__canvas";
        canvas.width = Math.round(slideSize.width * PREVIEW_SCALE);
        canvas.height = Math.round(slideSize.height * PREVIEW_SCALE);
        cell.appendChild(canvas);
        on(cell, "click", () => pick(option.layout));

        void ctx
            ?.renderPreview(option.plane, option.page, PREVIEW_SCALE)
            .then((bitmap) => {
                // The picker closed / reopened while this rendered — drop it.
                if (myEpoch !== epoch) {
                    bitmap.close();
                    return;
                }
                canvas.width = bitmap.width;
                canvas.height = bitmap.height;
                canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
                bitmap.close();
                cell.classList.add("udoc-slide-picker__cell--ready");
            })
            .catch(() => {
                // A preview that fails to render just stays blank — the cell is
                // still pickable (the layout id is valid regardless).
            });
        return cell;
    }

    function open(context: SlideLayoutContext): void {
        returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        ctx = context;
        epoch++;
        const myEpoch = epoch;
        heading.textContent = context.heading;
        dialog.setAttribute("aria-label", context.label);
        grid.replaceChildren();
        const slideSize = context.slideSize ?? DEFAULT_SLIDE_SIZE;
        context.options.forEach((option, index) => {
            grid.appendChild(buildCell(option, index, slideSize, myEpoch));
        });
        isOpen = true;
        el.style.display = "";
        const current = grid.querySelector<HTMLElement>(".udoc-slide-picker__cell--current");
        (current ?? grid.querySelector<HTMLElement>(".udoc-slide-picker__cell"))?.focus();
    }

    function close(): void {
        if (!isOpen) return;
        isOpen = false;
        ctx = null;
        epoch++;
        grid.replaceChildren();
        el.style.display = "none";
        // Back inside the shell, whose keys — Undo, right after a pick — are
        // heard only from there.
        if (returnFocus?.isConnected) returnFocus.focus();
        returnFocus = null;
    }

    on(closeBtn, "click", () => close());
    on(backdrop, "click", () => close());

    function mount(parent: HTMLElement): void {
        parent.appendChild(el);
        // Ahead of the shell, which holds this modal: while it's open a key is
        // its own, and Escape closes it alone, Backspace deleting nothing behind
        // it. Tab and Enter are default actions, which go on regardless.
        const onKeydown = (e: KeyboardEvent) => {
            if (!isOpen) return;
            e.stopPropagation();
            if (e.key === "Escape") close();
        };
        document.addEventListener("keydown", onKeydown, true);
        unsubEvents.push(() => document.removeEventListener("keydown", onKeydown, true));
    }

    function destroy(): void {
        for (const off of unsubEvents) off();
        el.remove();
    }

    return { el, mount, open, close, destroy };
}

export type SlideLayoutModal = ReturnType<typeof createSlideLayoutModal>;
