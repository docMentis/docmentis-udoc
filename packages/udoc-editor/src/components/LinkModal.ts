// The Link dialog, opened from the Text tab's Link, Ctrl/Cmd+K and the context
// menu: the text a link shows, the address it goes to, and on a link Remove Link. A modal — backdrop + centered dialog — on the page-settings dialog's
// styles.
//
// Storeless and imperative: mounted once and reused. `open(ctx)` seeds it with
// what the selection reads and the callbacks that set the link or take it off.

import { ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n } from "../i18n/index.js";

/** What `open` needs: what the selection reads, and what sets or removes the
 *  link there. */
export interface LinkContext {
    /** The text the link shows: the selection's, or the link's it is in. */
    text: string;
    /** The address the link the selection is in goes to, as the box shows it;
     *  empty where it is in none. */
    address: string;
    /** Whether the selection is in a link: the dialog edits it, and offers
     *  Remove Link. */
    linked: boolean;
    /** Set the link to `address`, showing `text`, both as typed. False where
     *  `address` is no address, which leaves the dialog open. */
    set(address: string, text: string): boolean;
    /** Take the link off. */
    remove(): void;
    /** The dialog closed, however it did. */
    onClose(): void;
}

/** Build the Link dialog, mounted once and re-seeded by `open`. */
export function createLinkModal(i18n: I18n) {
    const el = document.createElement("div");
    el.className = "udoc-page-modal";
    el.style.display = "none";

    const backdrop = document.createElement("div");
    backdrop.className = "udoc-page-modal__backdrop";

    const dialog = document.createElement("div");
    dialog.className = "udoc-page-modal__dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");

    // --- header ---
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

    // --- body ---
    const body = document.createElement("div");
    body.className = "udoc-page-modal__body";
    const field = (label: string, input: HTMLInputElement): HTMLLabelElement => {
        const row = document.createElement("label");
        row.className = "udoc-page-modal__field";
        const caption = document.createElement("span");
        caption.className = "udoc-page-modal__field-label";
        caption.textContent = label;
        input.type = "text";
        input.className = "udoc-page-modal__input";
        row.append(caption, input);
        return row;
    };
    const textInput = document.createElement("input");
    const input = document.createElement("input");
    input.spellcheck = false;
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("autocorrect", "off");
    input.placeholder = "https://";
    input.dir = "ltr";
    const error = document.createElement("div");
    error.className = "udoc-page-modal__error";
    error.setAttribute("role", "alert");
    body.append(field(i18n.t("link.text"), textInput), field(i18n.t("link.address"), input), error);

    // --- footer ---
    const footer = document.createElement("div");
    footer.className = "udoc-page-modal__footer";
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "udoc-page-modal__secondary";
    removeBtn.textContent = i18n.t("contextMenu.removeLink");
    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = "udoc-page-modal__apply";
    okBtn.textContent = i18n.t("common.ok");
    footer.append(removeBtn, okBtn);

    dialog.append(header, body, footer);
    el.append(backdrop, dialog);

    // --- state ---
    let ctx: LinkContext | null = null;
    const unsubEvents: Array<() => void> = [];

    function sync(): void {
        okBtn.disabled = input.value.trim() === "";
    }
    on(input, "input", () => {
        error.textContent = "";
        sync();
    });

    function apply(): void {
        const from = ctx;
        if (!from || input.value.trim() === "") return;
        if (!from.set(input.value, textInput.value)) {
            error.textContent = i18n.t("link.invalidAddress");
            input.focus();
            input.select();
            return;
        }
        close();
    }
    on(okBtn, "click", () => apply());
    for (const typed of [textInput, input]) {
        on(typed, "keydown", (event) => {
            const e = event as KeyboardEvent;
            if (e.key !== "Enter" || e.isComposing) return;
            e.preventDefault();
            apply();
        });
    }
    on(removeBtn, "click", () => {
        const from = ctx;
        if (!from) return;
        close();
        from.remove();
    });

    on(closeBtn, "click", () => close());
    on(backdrop, "click", () => close());

    function open(context: LinkContext): void {
        ctx = context;
        const title = i18n.t(context.linked ? "contextMenu.editLink" : "link.insert");
        heading.textContent = title;
        dialog.setAttribute("aria-label", title);
        textInput.value = context.text;
        input.value = context.address;
        removeBtn.style.display = context.linked ? "" : "none";
        error.textContent = "";
        sync();
        el.style.display = "";
        input.focus();
        input.select();
    }

    function close(): void {
        const from = ctx;
        if (!from) return;
        ctx = null;
        el.style.display = "none";
        // The canvas takes the keys back from anything but a field being typed in.
        textInput.blur();
        input.blur();
        from.onClose();
    }

    function mount(parent: HTMLElement): void {
        parent.appendChild(el);
        const onKeydown = (e: KeyboardEvent) => {
            if (ctx && e.key === "Escape" && !e.isComposing) {
                e.stopPropagation();
                close();
            }
        };
        document.addEventListener("keydown", onKeydown);
        unsubEvents.push(() => document.removeEventListener("keydown", onKeydown));
    }

    function destroy(): void {
        close();
        for (const off of unsubEvents) off();
        el.remove();
    }

    return { el, mount, open, close, destroy };
}

export type LinkModal = ReturnType<typeof createLinkModal>;
