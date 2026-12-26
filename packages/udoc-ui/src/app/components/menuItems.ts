/**
 * The {@link MenuItem} renderer — the shared row-building behind every menu of
 * commands: the ribbon's Arrange dropdown (with its Order / Align / Rotate
 * fly-outs) and the canvas context menu.
 *
 * It sits beside {@link createMenuController} in spirit: the controller owns a
 * panel's open/close, this owns a panel's *contents*. Both menus render the same
 * row kinds from the same declarative item trees in `commands.ts`, so a
 * command's icon, label, divider, enablement, and checked state are written once
 * and read identically wherever the command is offered.
 *
 * DOM construction + wiring only — the caller owns the panel, its placement, and
 * what an activated row does (see {@link MenuHost}).
 */
import type { CommandContext, MenuAction, MenuItem, RibbonControlEnv } from "../commands.js";
import type { Message } from "../i18n/index.js";
import type { I18n } from "../i18n/index.js";
import { ICON_CHEVRON_RIGHT } from "../icons.js";
import { checkSegment, createButton } from "./controls.js";

/** What a built menu needs from its owner. */
export interface MenuHost {
    /** The language the rows' labels are drawn in. */
    readonly i18n: I18n;
    /**
     * The enablement context each row reads. A function, not a value: a rebuild
     * (the Align reference toggle rebuilds its panel in place) must see the
     * state its own action just produced.
     */
    context(): CommandContext;
    /** Run an activated row's intent. */
    action(action: MenuAction): void;
    /** Dismiss the whole menu — called after a plain action row fires. */
    close(): void;
    /** The colors picked lately, where the owner keeps them, for a panel of
     *  colors to offer and add to. */
    readonly recentColors?: Pick<RibbonControlEnv, "recentPaint" | "pushRecent">;
}

/**
 * Build `items` into `panel`, replacing its contents. Call on each open so
 * per-item enablement, the Align toggle's checked state, and submenu contents
 * reflect the current selection.
 *
 * Handles five row kinds: a submenu row (a fly-out of nested items — Arrange ▸
 * Order / Align / Rotate), a panel row (a fly-out its item fills — Effect
 * Options ▸ Color), a row of segments (the View menu's Pages and Pageless), a
 * checkable toggle row, and a plain action row. A row whose
 * `shownWhen` is false is left out, as is a row of segments none of which shows.
 */
export function buildMenuInto(panel: HTMLElement, items: readonly MenuItem<string>[], host: MenuHost): void {
    panel.innerHTML = "";
    const ctx = host.context();
    // The rows shown, each with whether a divider goes above it: a row left
    // out passes its divider on to the next one shown, and the first draws
    // none.
    const shown: { item: MenuItem<string>; divider: boolean }[] = [];
    let divider = false;
    const showing = (item: MenuItem<string>): boolean => item.shownWhen?.(ctx) ?? true;
    for (const item of items) {
        divider ||= item.separatorBefore === true;
        if (!showing(item) || (item.segments && !item.segments.some(showing))) continue;
        shown.push({ item, divider: divider && shown.length > 0 });
        divider = false;
    }
    // The fly-out currently open in this panel, if any — opening another, or
    // hovering a plain row, collapses it, so only one shows at a time.
    let openSub: { panel: HTMLElement; row: HTMLButtonElement } | null = null;
    const closeSub = (): void => {
        if (!openSub) return;
        openSub.panel.classList.remove("udoc-submenu--open", "udoc-submenu--left");
        for (const placed of ["position", "top", "left", "right", "max-height", "overflow-y"]) {
            openSub.panel.style.removeProperty(placed);
        }
        openSub.row.setAttribute("aria-expanded", "false");
        openSub = null;
    };
    // A panel that scrolls slides its rows out from under the fly-out of one.
    panel.onscroll = closeSub;
    // The icon column is the menu's, not the row's: kept on every row where any
    // row has a glyph, so a row without one lines its label up with the rest,
    // and left out where none has — a list of values — so the labels sit flush.
    const iconColumn = shown.some(({ item }) => item.icon !== undefined);
    const icon = (item: MenuItem<string>): string =>
        iconColumn ? `<span class="udoc-toolbar__menu-icon">${item.icon ?? ""}</span>` : "";

    // A row's label — a message of the shell's, whose words speak an
    // extension's keys too.
    const label = (item: MenuItem<string>): string => host.i18n.t(item.label as Message);

    /** Rebuild the panel after `pressed` ran its row, in place, the focus kept
     *  where it was: a row that keeps the menu open shows what it did. */
    const rebuild = (pressed: HTMLButtonElement): void => {
        const at = document.activeElement === pressed ? [...panel.querySelectorAll("button")].indexOf(pressed) : -1;
        buildMenuInto(panel, items, host);
        if (at >= 0) panel.querySelectorAll("button")[at]?.focus();
    };

    for (const { item, divider } of shown) {
        const enabled = item.enabledWhen(ctx);

        // --- Submenu or panel row: a labeled parent that opens a fly-out. ---
        if (item.submenu || item.panel) {
            const wrap = document.createElement("div");
            wrap.className = "udoc-toolbar__submenu-wrap";
            const row = document.createElement("button");
            row.type = "button";
            row.className = "udoc-toolbar__menu-item udoc-toolbar__menu-item--parent";
            row.setAttribute("role", "menuitem");
            row.setAttribute("aria-haspopup", "menu");
            row.setAttribute("aria-expanded", "false");
            row.disabled = !enabled;
            if (divider) row.classList.add("udoc-toolbar__menu-item--divider");
            // A set split over fly-outs marks the one its current value is in.
            if (item.activeWhen?.(ctx)) {
                row.classList.add("udoc-toolbar__menu-item--selected");
                row.setAttribute("aria-current", "true");
            }
            row.innerHTML = `${icon(item)}<span class="udoc-toolbar__menu-label">${label(item)}</span><span class="udoc-toolbar__menu-caret">${ICON_CHEVRON_RIGHT}</span>`;

            const sub = document.createElement("div");
            sub.className = "udoc-menu udoc-submenu";
            sub.setAttribute("role", "menu");
            if (item.submenu) buildMenuInto(sub, item.submenu, host);

            const open = (): void => {
                // A panel left open and come back to is as it was.
                if (!enabled || openSub?.panel === sub) return;
                closeSub();
                item.panel?.(sub, host);
                sub.classList.add("udoc-submenu--open");
                row.setAttribute("aria-expanded", "true");
                openSub = { panel: sub, row };
                // Flip the fly-out left if opening right would overflow the
                // root's bounds (mirrors alignMenuToBounds for the top panel).
                const root = sub.closest(".udoc-ui-root");
                if (!root) return;
                const bounds = root.getBoundingClientRect();
                // A fly-out of a panel that scrolls would be cut off at its edge,
                // so it is fixed over the page where it would have hung.
                const hung = panel.style.overflowY === "auto" ? sub.getBoundingClientRect() : null;
                if (hung) {
                    sub.style.position = "fixed";
                    sub.style.left = "0px";
                    sub.style.top = "0px";
                    // From the viewport's corner, or that of a host's element
                    // that holds what is fixed in it, as a transformed one does.
                    const corner = sub.getBoundingClientRect();
                    sub.style.left = `${hung.left - corner.left}px`;
                    sub.style.top = `${hung.top - corner.top}px`;
                }
                // The toolbar draws over every other slot's menus, so one
                // hanging from another slot rises no higher than its foot.
                const toolbar = root.querySelector(".udoc-toolbar-slot");
                const top = toolbar && !toolbar.contains(sub) ? toolbar.getBoundingClientRect().bottom : bounds.top;
                // One taller than the room left scrolls: a schedule's custom
                // fields can run to hundreds.
                const room = bounds.bottom - top - 16;
                const { height } = sub.getBoundingClientRect();
                if (height > room) {
                    // The cap is on its rows, inside its padding and border.
                    const frame = height - Number.parseFloat(getComputedStyle(sub).height);
                    sub.style.maxHeight = `${room - frame}px`;
                    sub.style.overflowY = "auto";
                }
                const box = sub.getBoundingClientRect();
                const past = box.right - (bounds.right - 8);
                if (past > 0 && hung) {
                    // On the panel's other side, or with no room there either,
                    // over it by as much as it needs.
                    const across = panel.getBoundingClientRect().left - box.width;
                    const left = across >= bounds.left + 8 ? across : box.left - past;
                    sub.style.left = `${Number.parseFloat(sub.style.left) + left - box.left}px`;
                } else if (past > 0) {
                    sub.classList.add("udoc-submenu--left");
                    // With no room on that side either — a phone — it lies over
                    // the menu, from the side that covers less of it.
                    const short = bounds.left + 8 - sub.getBoundingClientRect().left;
                    if (short > past) {
                        sub.classList.remove("udoc-submenu--left");
                        sub.style.left = `calc(100% - ${past}px)`;
                    } else if (short > 0) {
                        sub.style.right = `calc(100% - ${short}px)`;
                    }
                }
                // And up, by as much as it runs past the root's foot — a menu
                // opened near the bottom, as the sheet tabs' is — no higher
                // than that top.
                const below = box.bottom - (bounds.bottom - 8);
                if (below > 0) {
                    const up = Math.min(below, box.top - (top + 8));
                    sub.style.top = `${Number.parseFloat(getComputedStyle(sub).top) - Math.max(0, up)}px`;
                }
            };
            // Hover opens; moving onto the fly-out stays inside the wrap (the
            // panel is its DOM child) so it doesn't close prematurely. Click
            // toggles for touch / keyboard: a finger arriving isn't a hover, or
            // the tap that opened it would close it.
            const hover = (run: () => void) => (e: PointerEvent) => {
                if (e.pointerType === "mouse") run();
            };
            wrap.addEventListener("pointerenter", hover(open));
            // A panel stays until another row is pointed at: a color being mixed
            // in it outlasts a pointer that strays off.
            if (!item.panel) wrap.addEventListener("pointerleave", hover(closeSub));
            row.addEventListener("click", (e) => {
                e.stopPropagation();
                if (openSub?.panel === sub) closeSub();
                else open();
            });
            wrap.append(row, sub);
            panel.appendChild(wrap);
            continue;
        }

        // --- Segment row: its heading, then its items side by side. ---
        if (item.segments) {
            const row = document.createElement("div");
            row.className = "udoc-toolbar__menu-row";
            row.setAttribute("role", "group");
            row.setAttribute("aria-label", label(item));
            if (divider) row.classList.add("udoc-toolbar__menu-item--divider");
            row.classList.toggle("udoc-toolbar__menu-row--disabled", !enabled);
            row.innerHTML = `${icon(item)}<span class="udoc-toolbar__menu-label">${label(item)}</span>`;
            // A setting's choices are one segment button; actions, a group of buttons.
            const set = item.segments.some((segment) => segment.activeWhen);
            const cluster = document.createElement("div");
            cluster.className = set ? "udoc-segment" : "udoc-btn-group";
            for (const segment of item.segments) {
                if (!showing(segment)) continue;
                const text = label(segment);
                const btn = createButton(segment.icon ? { icon: segment.icon, label: text } : { label: text, text });
                btn.setAttribute("role", segment.activeWhen ? "menuitemradio" : "menuitem");
                btn.disabled = !segment.enabledWhen(ctx);
                if (segment.activeWhen) checkSegment(btn, segment.activeWhen(ctx));
                btn.addEventListener("mouseenter", closeSub);
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    if (!segment.action) return;
                    host.action(segment.action);
                    rebuild(btn);
                });
                cluster.appendChild(btn);
            }
            row.appendChild(cluster);
            panel.appendChild(row);
            continue;
        }

        // --- Action / toggle row. ---
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "udoc-toolbar__menu-item";
        btn.setAttribute("role", item.checked ? "menuitemcheckbox" : item.activeWhen ? "menuitemradio" : "menuitem");
        // A disabled button is inert, so the click can't fire for it.
        btn.disabled = !enabled;
        if (divider) btn.classList.add("udoc-toolbar__menu-item--divider");
        // A checkable item (the Align reference toggle) carries a trailing on/off
        // switch — visibly stateful in either position — and reports its state to
        // a11y.
        const isChecked = item.checked?.(ctx) ?? false;
        if (item.checked) {
            btn.classList.add("udoc-toolbar__menu-item--checkable");
            btn.classList.toggle("udoc-toolbar__menu-item--checked", isChecked);
            btn.setAttribute("aria-checked", String(isChecked));
        }
        // A row of a mutually exclusive set (an alignment, a line spacing) marks
        // the value the selection holds with the shared selected fill — no
        // switch: exactly one of the set is current, or none is, which four
        // switches would misread as four independent toggles.
        if (item.activeWhen) {
            const active = item.activeWhen(ctx);
            btn.classList.toggle("udoc-toolbar__menu-item--selected", active);
            btn.setAttribute("aria-checked", String(active));
        }
        const toggle = item.checked ? `<span class="udoc-toolbar__menu-switch" aria-hidden="true"></span>` : "";
        btn.innerHTML = `${icon(item)}<span class="udoc-toolbar__menu-label">${label(item)}</span>${toggle}`;
        // Hovering a plain row collapses any open sibling fly-out.
        btn.addEventListener("mouseenter", closeSub);
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (!item.action) return;
            host.action(item.action);
            // A toggle that keeps its panel open rebuilds it so its check (and
            // what it gates) reflect the new state immediately; a plain action
            // dismisses the whole menu.
            if (item.keepsOpen) rebuild(btn);
            else host.close();
        });
        panel.appendChild(btn);
    }

    // The rows' buttons in one column: each row's as wide as the widest, its
    // buttons sharing the rest, so they line up at both edges. Measured, as
    // their words are as long as the language makes them; a panel not yet
    // shown measures none.
    const clusters = [...panel.querySelectorAll<HTMLElement>(":scope > .udoc-toolbar__menu-row > :last-child")];
    const widest = Math.max(0, ...clusters.map((cluster) => cluster.offsetWidth));
    for (const cluster of clusters) cluster.style.minWidth = `${widest}px`;
}
