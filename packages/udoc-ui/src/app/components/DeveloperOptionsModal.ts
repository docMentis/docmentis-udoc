import { on, subscribeSelector } from "../../framework/index.js";
import type { Store } from "../../framework/index.js";
import type { Action } from "../actions.js";
import type { DeveloperOptions, UIState } from "../state.js";
import { ICON_CLEAR } from "../icons.js";
import { createModalLayer } from "../modal-layer.js";
import type { I18n, MessageKey } from "../i18n/index.js";

interface OptionRow {
    key: keyof DeveloperOptions;
    label: MessageKey;
    description: MessageKey;
}

/** The toggles shown in the dialog, in display order. */
const OPTION_ROWS: OptionRow[] = [
    {
        key: "performanceCounter",
        label: "developer.performanceCounter",
        description: "developer.performanceCounterDescription",
    },
    {
        key: "repaintArea",
        label: "developer.repaintArea",
        description: "developer.repaintAreaDescription",
    },
];

/**
 * The "Developer" modal, opened from the toolbar's More menu. A small
 * dialog of diagnostic toggles, each bound to {@link UIState.developerOptions}
 * — flipping one dispatches `SET_DEVELOPER_OPTION`, and whichever component owns
 * that diagnostic acts on the change: the shell shows the performance HUD, the
 * canvas draws the repaint-area box.
 *
 * Session-only: nothing here is persisted. Owns no document state, so it can be
 * mounted once and opened/closed freely.
 */
export function createDeveloperOptionsModal(i18n: I18n) {
    const el = document.createElement("div");
    el.className = "udoc-dev-modal";

    const backdrop = document.createElement("div");
    backdrop.className = "udoc-dev-modal__backdrop";

    const dialog = document.createElement("div");
    dialog.className = "udoc-dev-modal__dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", i18n.t("toolbar.developer"));

    const header = document.createElement("div");
    header.className = "udoc-dev-modal__header";
    const heading = document.createElement("h2");
    heading.className = "udoc-dev-modal__heading";
    heading.textContent = i18n.t("toolbar.developer");
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "udoc-dev-modal__close";
    closeBtn.setAttribute("aria-label", i18n.t("common.close"));
    closeBtn.title = i18n.t("common.close");
    closeBtn.innerHTML = ICON_CLEAR;
    header.append(heading, closeBtn);

    const body = document.createElement("div");
    body.className = "udoc-dev-modal__body";

    dialog.append(header, body);
    el.append(backdrop, dialog);

    let storeRef: Store<UIState, Action> | null = null;
    let unsub: (() => void) | null = null;
    const unsubEvents: Array<() => void> = [];
    const checkboxes = new Map<keyof DeveloperOptions, HTMLInputElement>();
    const layer = createModalLayer(el, { escape: () => close() });

    // Build the (static) toggle rows once.
    for (const row of OPTION_ROWS) {
        const item = document.createElement("label");
        item.className = "udoc-dev-modal__option";

        const text = document.createElement("div");
        text.className = "udoc-dev-modal__option-text";
        const label = document.createElement("div");
        label.className = "udoc-dev-modal__option-label";
        label.textContent = i18n.t(row.label);
        const desc = document.createElement("div");
        desc.className = "udoc-dev-modal__option-desc";
        desc.textContent = i18n.t(row.description);
        text.append(label, desc);

        const input = document.createElement("input");
        input.type = "checkbox";
        input.className = "udoc-switch";
        input.addEventListener("change", () => {
            storeRef?.dispatch({ type: "SET_DEVELOPER_OPTION", key: row.key, value: input.checked });
        });
        checkboxes.set(row.key, input);

        item.append(text, input);
        body.appendChild(item);
    }

    function syncFrom(options: DeveloperOptions): void {
        for (const [key, input] of checkboxes) input.checked = options[key];
    }

    function open(): void {
        if (layer.shown) return;
        if (storeRef) syncFrom(storeRef.getState().developerOptions);
        layer.show(closeBtn);
    }

    function close(): void {
        layer.hide();
    }

    function mount(store: Store<UIState, Action>): void {
        storeRef = store;
        syncFrom(store.getState().developerOptions);

        unsubEvents.push(on(closeBtn, "click", close));
        unsubEvents.push(on(backdrop, "click", close));

        // Keep the switches in sync if the options change elsewhere.
        unsub = subscribeSelector(
            store,
            (s) => s.developerOptions,
            (options) => syncFrom(options),
        );
    }

    function destroy(): void {
        close();
        if (unsub) unsub();
        for (const off of unsubEvents) off();
        el.remove();
    }

    return { el, mount, open, close, destroy };
}

export type DeveloperOptionsModal = ReturnType<typeof createDeveloperOptionsModal>;
