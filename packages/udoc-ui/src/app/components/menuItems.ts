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
import type { CommandContext, MenuAction, MenuField, MenuItem, RibbonControlEnv } from "../commands.js";
import type { Message } from "../i18n/index.js";
import type { I18n } from "../i18n/index.js";
import { ICON_CHEVRON_RIGHT } from "../icons.js";
import { checkSegment, createButton, setLabel } from "./controls.js";
import { createFlyouts } from "./flyouts.js";
import { createStepper } from "./Stepper.js";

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
 * Handles six row kinds: a submenu row (a fly-out of nested items — Arrange ▸
 * Order / Align / Rotate), a panel row (a fly-out its item fills — Effect
 * Options ▸ Color), a row of segments (the View menu's Pages and Pageless), a
 * field row (a number typed — Effect Options' Custom), a checkable toggle row,
 * and a plain action row. A row whose `shownWhen` is false is left out, as is a
 * row of segments none of which shows.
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
    const flyouts = createFlyouts(panel);
    // The icon column is the menu's, not the row's: kept on every row where any
    // row has a glyph, so a row without one lines its label up with the rest,
    // and left out where none has — a list of values — so the labels sit flush.
    const iconColumn = shown.some(({ item }) => item.icon !== undefined);
    const icon = (item: MenuItem<string>): string =>
        iconColumn ? `<span class="udoc-toolbar__menu-icon">${item.icon ?? ""}</span>` : "";

    // A row's label — a message of the shell's, whose words speak an
    // extension's keys too.
    const label = (item: MenuItem<string>): string => host.i18n.t(item.label as Message);

    /** Fill `row` with `item`'s icon and label, and `after` them what else it has. */
    const face = (row: HTMLElement, item: MenuItem<string>, after = ""): void => {
        row.innerHTML = `${icon(item)}<span class="udoc-toolbar__menu-label"></span>${after}`;
        setLabel(row, "udoc-toolbar__menu-label", label(item));
    };

    /** Rebuild the panel after `pressed` ran its row, in place, the focus kept
     *  where it was: a row that keeps the menu open shows what it did. */
    const rebuild = (pressed: HTMLButtonElement): void => {
        const at = document.activeElement === pressed ? [...panel.querySelectorAll("button")].indexOf(pressed) : -1;
        buildMenuInto(panel, items, host);
        if (at >= 0) panel.querySelectorAll("button")[at]?.focus();
    };

    // What has each field show what it is now.
    const fields: (() => void)[] = [];

    for (const { item, divider } of shown) {
        const enabled = item.enabledWhen(ctx);

        // --- Submenu or panel row: a labeled parent that opens a fly-out. ---
        if (item.submenu || item.panel) {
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
            face(row, item, `<span class="udoc-toolbar__menu-caret">${ICON_CHEVRON_RIGHT}</span>`);

            const sub = document.createElement("div");
            sub.className = "udoc-menu udoc-submenu";
            sub.setAttribute("role", "menu");
            if (item.submenu) buildMenuInto(sub, item.submenu, host);

            const { panel: fill } = item;
            // A panel stays until another row is pointed at: a color being mixed
            // in it outlasts a pointer that strays off, as does a number being
            // typed in a submenu's field.
            const stays = fill !== undefined || item.submenu!.some(({ field }) => field);
            panel.appendChild(flyouts.add(row, sub, { stays, ...(fill && { fill: () => fill(sub, host) }) }));
            continue;
        }

        // --- Field row: its label, then the number typed. ---
        if (item.field) {
            const { row, sync } = fieldRow(item.field, label(item), host, () => {
                for (const other of fields) if (other !== sync) other();
            });
            fields.push(sync);
            row.insertAdjacentHTML("afterbegin", icon(item));
            if (divider) row.classList.add("udoc-toolbar__menu-item--divider");
            row.classList.toggle("udoc-toolbar__menu-row--disabled", !enabled);
            row.querySelector("input")!.disabled = !enabled;
            row.addEventListener("mouseenter", flyouts.close);
            panel.appendChild(row);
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
            face(row, item);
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
                btn.addEventListener("mouseenter", flyouts.close);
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
        face(btn, item, toggle);
        // Hovering a plain row collapses any open sibling fly-out.
        btn.addEventListener("mouseenter", flyouts.close);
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

/** The most decimals a field's number shows. */
const FIELD_DECIMALS = 2;

/** The row of `field`, called `text`, its number set through `host`, `changed` told
 *  of it; and what has it show the number it is now. */
function fieldRow(
    field: MenuField,
    text: string,
    host: MenuHost,
    changed: () => void,
): { row: HTMLElement; sync: () => void } {
    const row = document.createElement("div");
    row.className = "udoc-toolbar__menu-row";
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", text);
    const label = document.createElement("span");
    label.className = "udoc-toolbar__menu-label";
    label.textContent = text;
    const box = document.createElement("label");
    box.className = "udoc-toolbar__menu-field";
    const input = document.createElement("input");
    input.type = "number";
    input.min = String(field.min);
    input.max = String(field.max);
    input.step = "any";
    input.setAttribute("aria-label", text);
    box.append(input);
    if (field.unit) {
        const unit = document.createElement("span");
        unit.textContent = field.unit;
        unit.setAttribute("aria-hidden", "true");
        box.append(unit);
    }
    box.append(createStepper(input, () => ({ step: field.step ?? 1, min: field.min, max: field.max })));
    row.append(label, box);

    let held: number | null = null;
    const show = (): void => {
        input.value = held === null ? "" : String(held);
    };
    const sync = (): void => {
        const value = field.value(host.context());
        held = value === null ? null : Number(value.toFixed(FIELD_DECIMALS));
        show();
    };
    sync();
    const commit = (): void => {
        const typed = input.value.trim() === "" ? NaN : Number(input.value);
        const value = Math.min(field.max, Math.max(field.min, Number(typed.toFixed(FIELD_DECIMALS))));
        const same = Number.isNaN(value) || value === held;
        if (!same) held = value;
        show();
        if (same) return;
        host.action(field.set(value));
        changed();
    };
    input.addEventListener("change", commit);
    input.addEventListener("cancel", show);
    input.addEventListener("focus", () => input.select());
    row.addEventListener("keydown", (e) => {
        // A key pressed here is its own: an arrow steps the number, not the
        // slide. (Escape still closes the menu, which takes it before it gets
        // here.)
        e.stopPropagation();
        if (e.key !== "Enter") return;
        e.preventDefault();
        commit();
        host.close();
    });
    return { row, sync };
}
