// The Equation dialog, opened from the Text tab, an equation's context menu or a
// double-click on one: the equation's LaTeX, a picture of what it draws that
// follows the typing, and what is wrong with it where it doesn't read. A modal —
// backdrop + centered dialog — on the page-settings dialog's styles.
//
// Storeless and imperative: mounted once and reused. `open(ctx)` seeds it with
// the source and the callbacks that read one and put one in the document.

import { ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { MathContent } from "@docmentis/udoc-wasm";
import { equationProblem } from "../equation-problem.js";
import type { I18n } from "../i18n/index.js";
import type { EquationReading, PreviewImage } from "../worker/protocol.js";

/** The size the picture is drawn at, in CSS px to the em. */
const PREVIEW_EM = 22;

/** How long the typing rests before what is wrong is said, in ms: a command half
 *  typed is always wrong. */
const PROBLEM_DELAY_MS = 600;

/** What `open` needs: the source to start from, and what reads and inserts it. */
export interface EquationContext {
    /** The LaTeX the box starts with: the selected equation's, or none. */
    latex: string;
    /** Read `latex`, drawing it at `size` CSS px to the em. */
    read(latex: string, size: number): Promise<EquationReading>;
    /** Put `content` in the document. */
    insert(content: MathContent): Promise<void>;
    /** The dialog closed, however it did. */
    onClose(): void;
}

/** Build the Equation dialog, mounted once and re-seeded by `open`. */
export function createEquationModal(i18n: I18n) {
    const title = i18n.t("command.insertEquation");

    const el = document.createElement("div");
    el.className = "udoc-page-modal";
    el.style.display = "none";

    const backdrop = document.createElement("div");
    backdrop.className = "udoc-page-modal__backdrop";

    const dialog = document.createElement("div");
    dialog.className = "udoc-page-modal__dialog udoc-page-modal__dialog--wide";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", title);

    // --- header ---
    const header = document.createElement("div");
    header.className = "udoc-page-modal__header";
    const heading = document.createElement("h2");
    heading.className = "udoc-page-modal__heading";
    heading.textContent = title;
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
    const preview = document.createElement("div");
    preview.className = "udoc-equation__preview";
    preview.setAttribute("role", "img");
    preview.setAttribute("aria-label", i18n.t("command.preview"));
    const picture = document.createElement("span");
    picture.className = "udoc-equation__picture";
    preview.append(picture);
    const hint = document.createElement("div");
    hint.className = "udoc-page-modal__hint";
    hint.textContent = i18n.t("equation.hint", { example: "\\frac{a}{b}" });
    const text = document.createElement("textarea");
    text.className = "udoc-page-modal__json udoc-equation__source";
    text.spellcheck = false;
    text.setAttribute("autocapitalize", "off");
    text.setAttribute("autocorrect", "off");
    text.dir = "ltr";
    text.rows = 4;
    text.setAttribute("aria-label", hint.textContent);
    const error = document.createElement("div");
    error.className = "udoc-page-modal__error";
    error.setAttribute("role", "alert");
    body.append(preview, hint, text, error);

    // --- footer ---
    const footer = document.createElement("div");
    footer.className = "udoc-page-modal__footer";
    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = "udoc-page-modal__apply";
    okBtn.textContent = i18n.t("common.ok");
    footer.append(okBtn);

    dialog.append(header, body, footer);
    el.append(backdrop, dialog);

    // --- state ---
    let ctx: EquationContext | null = null;
    let reading = false;
    let pictureUrl: string | null = null;
    let problemTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubEvents: Array<() => void> = [];

    function showPicture(image: PreviewImage | null): void {
        if (pictureUrl !== null) URL.revokeObjectURL(pictureUrl);
        pictureUrl = image ? URL.createObjectURL(new Blob([image.png], { type: "image/png" })) : null;
        picture.style.setProperty("--udoc-equation", pictureUrl === null ? "none" : `url("${pictureUrl}")`);
        picture.style.width = `${image?.width ?? 0}px`;
        picture.style.height = `${image?.height ?? 0}px`;
        preview.classList.remove("udoc-equation__preview--stale");
    }

    function showProblem(message: string, delay: number): void {
        if (problemTimer !== null) clearTimeout(problemTimer);
        problemTimer = null;
        if (message === "" || delay === 0) {
            error.textContent = message;
            return;
        }
        problemTimer = setTimeout(() => {
            problemTimer = null;
            error.textContent = message;
        }, delay);
    }

    /** Show `read`, what the source now is. One that doesn't read keeps the last
     *  picture, faded, as a source being typed passes through many. */
    function show(read: EquationReading): void {
        okBtn.disabled = text.value.trim() === "";
        if ("content" in read) {
            showProblem("", 0);
            showPicture(read.image);
            return;
        }
        showProblem(equationProblem(i18n, read.problem), PROBLEM_DELAY_MS);
        preview.classList.add("udoc-equation__preview--stale");
    }

    /** Read the source, and again while it has changed since: one in flight. */
    async function refresh(): Promise<void> {
        if (reading) return;
        reading = true;
        try {
            for (let read: string | null = null; ctx && read !== text.value; ) {
                read = text.value;
                const from = ctx;
                const result = await from.read(read, PREVIEW_EM);
                if (ctx === from && read === text.value) show(result);
            }
        } catch (failure) {
            console.error("udoc: reading an equation failed", failure);
        } finally {
            reading = false;
        }
    }
    on(text, "input", () => {
        okBtn.disabled = text.value.trim() === "";
        showProblem("", 0);
        void refresh();
    });

    async function apply(): Promise<void> {
        const from = ctx;
        const latex = text.value;
        if (!from || latex.trim() === "") return;
        // The equation as it was opened, to leave as it is: read back from LaTeX
        // it could lose what LaTeX has no word for.
        if (latex === seed) {
            close();
            return;
        }
        const read = await from.read(latex, PREVIEW_EM);
        if (ctx !== from) return;
        if (!("content" in read)) {
            showProblem(equationProblem(i18n, read.problem), 0);
            const at = [...latex].slice(0, read.at).join("").length;
            text.focus();
            text.setSelectionRange(at, at);
            return;
        }
        close();
        await from.insert(read.content);
    }
    on(okBtn, "click", () => void apply());
    // Enter inserts, as it does in the other dialogs; with Shift it breaks the
    // line, for a source laid out over several.
    on(text, "keydown", (event) => {
        const e = event as KeyboardEvent;
        if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
        e.preventDefault();
        void apply();
    });

    on(closeBtn, "click", () => close());
    on(backdrop, "click", () => close());

    let seed = "";
    function open(context: EquationContext): void {
        ctx = context;
        seed = context.latex;
        text.value = seed;
        okBtn.disabled = seed === "";
        showProblem("", 0);
        showPicture(null);
        el.style.display = "";
        text.focus();
        text.select();
        void refresh();
    }

    function close(): void {
        const from = ctx;
        if (!from) return;
        ctx = null;
        el.style.display = "none";
        // The canvas takes the keys back from anything but a field being typed in.
        text.blur();
        showProblem("", 0);
        showPicture(null);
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

export type EquationModal = ReturnType<typeof createEquationModal>;
