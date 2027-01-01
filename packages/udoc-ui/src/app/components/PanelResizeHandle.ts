/** The narrowest and the widest a side panel goes, in pixels. */
const MIN_WIDTH = 200;
const MAX_WIDTH = 500;
/** How far one arrow key moves its edge. */
const STEP = 20;

export interface PanelResizeHandleOptions {
    /** The side of the document `panel` is on. Its handle is on the edge towards it. */
    side: "left" | "right";
    label: string;
    panel: HTMLElement;
    /** How wide the panel's style makes it until it is resized. */
    defaultWidth: number;
    /** Keep `width`, dragged or stepped to. */
    onResize(width: number): void;
}

/**
 * The handle on a side panel's edge, which drags or, with the arrow keys, steps the panel
 * wider and narrower. It tells a screen reader how wide the panel is.
 */
export function createPanelResizeHandle({ side, label, panel, defaultWidth, onResize }: PanelResizeHandleOptions) {
    const el = document.createElement("div");
    el.className = `udoc-${side}-panel__resize-handle`;
    el.setAttribute("role", "separator");
    el.setAttribute("aria-orientation", "vertical");
    el.setAttribute("aria-label", label);
    el.setAttribute("aria-valuemin", String(MIN_WIDTH));
    el.setAttribute("aria-valuemax", String(MAX_WIDTH));
    el.tabIndex = 0;

    let width = defaultWidth;
    /** Which way along the page widens the panel. */
    const outward = side === "left" ? 1 : -1;

    /** Take `next` for the panel's width, or its default for null. */
    function setWidth(next: number | null): void {
        width = next ?? defaultWidth;
        el.setAttribute("aria-valuenow", String(Math.round(width)));
    }
    setWidth(null);

    function resize(next: number): void {
        setWidth(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, next)));
        panel.style.width = `${width}px`;
    }

    let endDrag: (() => void) | null = null;
    el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const from = { x: e.clientX, width };
        const onPointerMove = (move: PointerEvent): void => resize(from.width + outward * (move.clientX - from.x));
        const onPointerUp = (): void => {
            endDrag?.();
            if (width !== from.width) onResize(width);
        };
        endDrag = () => {
            endDrag = null;
            document.removeEventListener("pointermove", onPointerMove);
            document.removeEventListener("pointerup", onPointerUp);
            panel.classList.remove(`udoc-${side}-panel--resizing`);
            document.body.style.cursor = "";
            document.body.style.userSelect = "";
        };
        panel.classList.add(`udoc-${side}-panel--resizing`);
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        document.addEventListener("pointermove", onPointerMove);
        document.addEventListener("pointerup", onPointerUp);
    });
    el.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        resize(width + (e.key === "ArrowRight" ? STEP : -STEP) * outward);
        onResize(width);
    });

    return { el, setWidth, destroy: () => endDrag?.() };
}
