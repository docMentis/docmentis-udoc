import { h } from "../dom.js";

/** Where the AI panel's width is kept, as the visitor last set it. */
const WIDTH_ITEM = "udoc-demo:chat-width";

/** How far an arrow key moves the bar. */
const STEP = 24;

/**
 * The bar between the user's editor and the AI panel, `panel`, in `body`:
 * it fills the gap between them, and dragging it, or an arrow key on it,
 * makes the panel wider or narrower, the document taking the rest. A double
 * click puts the panel back at its width to start with. The width it's left
 * at is kept for the next visit. How narrow either side gets is the
 * stylesheet's (see `.stage-ai .chat-panel`).
 */
export function chatResizer(body: HTMLElement, panel: HTMLElement): HTMLElement {
    const handle = h("div", {
        class: "split-handle",
        role: "separator",
        tabindex: 0,
        "aria-orientation": "vertical",
        "aria-label": "Resize the AI panel",
    });

    /** Set the panel's width to `width`, as near as the stylesheet lets it. */
    function widthTo(width: number): void {
        body.style.setProperty("--chat-width", `${Math.round(width)}px`);
    }

    /** Keep the width the panel ended up at, and set it so, for the next move to start from. */
    function keep(): void {
        const width = Math.round(panel.getBoundingClientRect().width);
        widthTo(width);
        say();
        localStorage.setItem(WIDTH_ITEM, String(width));
    }

    /** Say the panel's width, as a screen reader tells the bar. */
    function say(): void {
        handle.setAttribute("aria-valuenow", String(Math.round(panel.getBoundingClientRect().width)));
    }

    const stored = Number(localStorage.getItem(WIDTH_ITEM));
    if (stored > 0) widthTo(stored);
    // Once the panel is laid out.
    requestAnimationFrame(say);

    handle.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        handle.setPointerCapture(event.pointerId);
        body.classList.add("resizing");
        // The panel's right edge stays put, and its left is the bar's right
        // edge, which keeps as far from the pointer as where it was grabbed.
        const right = panel.getBoundingClientRect().right;
        const grabbed = handle.getBoundingClientRect().right - event.clientX;
        const move = (moved: PointerEvent) => widthTo(right - (moved.clientX + grabbed));
        const end = () => {
            handle.removeEventListener("pointermove", move);
            handle.removeEventListener("pointerup", end);
            handle.removeEventListener("pointercancel", end);
            body.classList.remove("resizing");
            keep();
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", end);
        handle.addEventListener("pointercancel", end);
    });

    handle.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        widthTo(panel.getBoundingClientRect().width + (event.key === "ArrowLeft" ? STEP : -STEP));
        keep();
    });

    handle.addEventListener("dblclick", () => {
        body.style.removeProperty("--chat-width");
        localStorage.removeItem(WIDTH_ITEM);
        say();
    });

    return handle;
}
