// Why a paste was refused, said in a line over the page. It takes no press and
// no focus, and has no time to run out: it stays until the user does something
// else.
import { UDocError } from "@docmentis/udoc-ui";
import type { UDocFragment } from "@docmentis/udoc-wasm";
import type { I18n } from "../i18n/index.js";

/**
 * Whether `error`, which the paste of `fragment` failed with, is a PDF refusing
 * what uses fonts, images or the like that it doesn't have — all a PDF refuses
 * a paste for.
 */
export function pasteRefused(fragment: UDocFragment, error: unknown): boolean {
    return "portable" in fragment && error instanceof UDocError && error.code === "refused";
}

/** The line that says why a paste was refused. */
export interface PasteRefusal {
    show(): void;
    hide(): void;
    destroy(): void;
}

/** The line over the page of the UI under `root`, hidden. */
export function createPasteRefusal(root: HTMLElement, i18n: I18n): PasteRefusal {
    const el = document.createElement("div");
    el.className = "udoc-paste-refusal";
    el.setAttribute("role", "alert");
    el.hidden = true;
    (root.querySelector<HTMLElement>(".udoc-viewport-slot") ?? root).append(el);

    function hide(): void {
        el.hidden = true;
        el.textContent = "";
    }

    // On the way down, as what is pressed may keep the event to itself.
    const PRESSES = ["pointerdown", "keydown"] as const;
    for (const type of PRESSES) root.addEventListener(type, hide, true);

    return {
        show() {
            el.textContent = i18n.t("paste.refused");
            el.hidden = false;
        },
        hide,
        destroy() {
            for (const type of PRESSES) root.removeEventListener(type, hide, true);
            el.remove();
        },
    };
}
