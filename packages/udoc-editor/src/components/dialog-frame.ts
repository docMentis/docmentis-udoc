// The frame of the Fill and Effects dialogs: a modal on the page-settings
// dialog's styles, mounted once and shown per target.

import { ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n } from "../i18n/index.js";

/** A footer button in the page-settings dialog's secondary style. */
export function secondaryButton(label: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "udoc-page-modal__secondary";
    button.textContent = label;
    return button;
}

/**
 * A modal, not shown yet: its heading and ✕, its body, and its footer's Cancel
 * and Apply. ✕, Cancel, Escape and a click outside call `close`.
 */
export function createDialogFrame(i18n: I18n, close: () => void) {
    const el = document.createElement("div");
    el.className = "udoc-page-modal udoc-fill-dialog";
    el.style.display = "none";

    const backdrop = document.createElement("div");
    backdrop.className = "udoc-page-modal__backdrop";

    const dialog = document.createElement("div");
    dialog.className = "udoc-page-modal__dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    // Focusable, to take the focus a redrawn control leaves behind.
    dialog.tabIndex = -1;

    const header = document.createElement("div");
    header.className = "udoc-page-modal__header";
    const heading = document.createElement("h2");
    heading.className = "udoc-page-modal__heading";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "udoc-page-modal__close";
    closeBtn.setAttribute("aria-label", i18n.t("common.close"));
    closeBtn.title = i18n.t("common.close");
    closeBtn.innerHTML = ICON_CLEAR;
    header.append(heading, closeBtn);

    const body = document.createElement("div");
    body.className = "udoc-page-modal__body";

    const footer = document.createElement("div");
    footer.className = "udoc-page-modal__footer";
    const cancelBtn = secondaryButton(i18n.t("common.cancel"));
    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.className = "udoc-page-modal__apply";
    applyBtn.textContent = i18n.t("fill.apply");
    footer.append(cancelBtn, applyBtn);

    dialog.append(header, body, footer);
    el.append(backdrop, dialog);

    for (const each of [closeBtn, cancelBtn, backdrop]) on(each, "click", close);
    // A key pressed in the dialog is its own, once its controls and their color
    // menus have had it: the shell's, past it, would delete the selection behind
    // it on Backspace. Escape closes it, as Cancel does.
    on(el, "keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") close();
    });

    return { el, dialog, heading, body, footer, applyBtn };
}
