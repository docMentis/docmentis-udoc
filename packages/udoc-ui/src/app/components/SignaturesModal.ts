// What the toolbar's Download asks before it leaves a PDF without its
// signatures: that they go, whose they are and when each was made, and whether
// to download the file all the same.
//
// It covers the whole component, as the other dialogs do, on a layer of its own
// (see `modal-layer.ts`). Cancel, or Escape, downloads nothing. The keyboard
// starts on Cancel, so that no signature goes by an Enter meant for the button
// pressed before.
//
// Storeless and imperative, like the other dialogs: the shell asks it and
// downloads by what it hands back.

import type { SaveSignature } from "@docmentis/udoc-wasm";

import { on } from "../../framework/index.js";
import { parseDateTime } from "../annotations.js";
import type { I18n } from "../i18n/index.js";
import { createModalLayer } from "../modal-layer.js";
import { uniqueId } from "../unique-id.js";

/**
 * Build the signatures dialog. The returned handle is mounted once by the shell
 * and asked per download that would leave a PDF without its signatures.
 */
export function createSignaturesModal(i18n: I18n) {
    const el = document.createElement("div");
    el.className = "udoc-signatures-modal";

    const backdrop = document.createElement("div");
    backdrop.className = "udoc-signatures-modal__backdrop";

    const dialog = document.createElement("div");
    dialog.className = "udoc-signatures-modal__dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");

    const heading = document.createElement("h2");
    heading.className = "udoc-signatures-modal__heading";
    heading.id = uniqueId("signatures-modal-heading");
    heading.textContent = i18n.t("signatures.title");
    dialog.setAttribute("aria-labelledby", heading.id);

    const body = document.createElement("div");
    body.className = "udoc-signatures-modal__body";
    body.id = uniqueId("signatures-modal-body");
    dialog.setAttribute("aria-describedby", body.id);
    const message = document.createElement("p");
    message.className = "udoc-signatures-modal__message";
    message.textContent = i18n.t("signatures.message");
    const list = document.createElement("ul");
    list.className = "udoc-signatures-modal__list";
    body.append(message, list);

    const footer = document.createElement("div");
    footer.className = "udoc-signatures-modal__footer";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "udoc-signatures-modal__cancel";
    cancel.textContent = i18n.t("common.cancel");
    const download = document.createElement("button");
    download.type = "button";
    download.className = "udoc-signatures-modal__download";
    download.textContent = i18n.t("signatures.download");
    footer.append(cancel, download);

    dialog.append(heading, body, footer);
    el.append(backdrop, dialog);

    /** Hands the reader's choice to the shell; null while nothing is asked. */
    let answer: ((download: boolean) => void) | null = null;
    const layer = createModalLayer(el, { escape: () => finish(false) });

    /** One signature: who signed — the field, where the file doesn't say — and when. */
    function signatureRow({ field, signer, signed }: SaveSignature): HTMLLIElement {
        const row = document.createElement("li");
        row.className = "udoc-signatures-modal__signature";
        const who = document.createElement("span");
        who.className = "udoc-signatures-modal__signer";
        who.dir = "auto";
        who.textContent = signer || i18n.t("signatures.unnamed", { field });
        row.append(who);
        const when = parseDateTime(signed ?? "");
        if (when) {
            const date = document.createElement("span");
            date.className = "udoc-signatures-modal__date";
            date.dir = "auto";
            const format = new Intl.DateTimeFormat(i18n.locale, { dateStyle: "medium", timeStyle: "short" });
            date.textContent = format.format(when);
            row.append(date);
        }
        return row;
    }

    /** Take the dialog down, handing `given` to the one asking. */
    function finish(given: boolean): void {
        const give = answer;
        answer = null;
        layer.hide();
        list.replaceChildren();
        give?.(given);
    }

    on(cancel, "click", () => finish(false));
    on(download, "click", () => finish(true));

    /**
     * Ask whether to download the PDF without `signatures`. Resolves with
     * whether to, which is not once the dialog is {@link dismiss dismissed}.
     */
    function ask(signatures: readonly SaveSignature[]): Promise<boolean> {
        // An outstanding ask is abandoned rather than stacked.
        answer?.(false);
        list.replaceChildren(...signatures.map(signatureRow));
        layer.show(cancel);
        // A list too long for its box scrolls, which a keyboard has to reach.
        list.tabIndex = list.scrollHeight > list.clientHeight ? 0 : -1;
        return new Promise((resolve) => {
            answer = resolve;
        });
    }

    /** Take the dialog down, answering an outstanding {@link ask} with no. */
    function dismiss(): void {
        finish(false);
    }

    function mount(parent: HTMLElement): void {
        parent.appendChild(el);
    }

    function destroy(): void {
        dismiss();
        el.remove();
    }

    return { el, mount, ask, dismiss, destroy };
}

export type SignaturesModal = ReturnType<typeof createSignaturesModal>;
