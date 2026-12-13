// The right panel's Details tab: the row a schedule's selection ends on, the
// one Shift moves — what MS Project's Task Information and P6's Activity
// Details show. Its ID and name head it, then its cell in every other column
// the table can show, hidden ones too, each under the column's title, in the
// columns' order: a custom field's is its name, which the cell carries. An
// empty cell is left out. It follows the selection.

import type { ProjectCell } from "@docmentis/udoc-wasm";
import type { Store } from "../../framework/index.js";
import { subscribeSelector } from "../../framework/index.js";
import type { Action } from "../actions.js";
import type { UIState } from "../state.js";
import type { I18n } from "../i18n/index.js";
import { scheduleText } from "./GuideBands.js";

export function createDetailsPanel(i18n: I18n) {
    const el = document.createElement("div");
    el.className = "udoc-details-panel";
    el.setAttribute("aria-label", i18n.t("rightPanel.details"));
    const { columnTitle } = scheduleText(i18n);
    let unsubscribe: (() => void) | null = null;

    function render(cells: readonly ProjectCell[]): void {
        el.replaceChildren();
        if (cells.length === 0) {
            const none = document.createElement("div");
            none.className = "udoc-details-panel__none";
            none.textContent = i18n.t("schedule.detailsNone");
            el.append(none);
            return;
        }
        const text = (field: string) => cells.find((cell) => cell.field === field)?.text ?? "";
        const header = document.createElement("div");
        header.className = "udoc-details-panel__header";
        const id = document.createElement("span");
        id.className = "udoc-details-panel__id";
        id.textContent = text("id");
        const name = document.createElement("span");
        name.className = "udoc-details-panel__name";
        name.textContent = text("name");
        header.append(id, name);
        const list = document.createElement("dl");
        list.className = "udoc-details-panel__grid";
        for (const cell of cells) {
            if (cell.field === "id" || cell.field === "name" || cell.text === "") continue;
            const term = document.createElement("dt");
            term.textContent = columnTitle(cell);
            const definition = document.createElement("dd");
            definition.textContent = cell.text;
            list.append(term, definition);
        }
        el.append(header, list);
    }

    function mount(container: HTMLElement, store: Store<UIState, Action>): void {
        container.appendChild(el);
        render(store.getState().focusRowCells);
        unsubscribe = subscribeSelector(store, (state) => state.focusRowCells, render);
    }

    function destroy(): void {
        unsubscribe?.();
        unsubscribe = null;
        el.remove();
    }

    return { el, mount, destroy };
}

export type DetailsPanelComponent = ReturnType<typeof createDetailsPanel>;
