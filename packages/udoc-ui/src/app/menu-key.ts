// The Menu key and Shift+F10, which open the context menu of what has the focus.
//
// A browser makes a `contextmenu` event of them, as of a right-click, at the element with
// the focus. On a Mac it makes none of Shift+F10, and only Chrome makes one of the Menu
// key, so there the shell makes it. Whatever has a context menu then listens to that one
// event.

/** Whether `e` is a press of one of the two. */
export function isMenuKey(e: Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "altKey" | "metaKey">): boolean {
    if (e.ctrlKey || e.altKey || e.metaKey) return false;
    return e.shiftKey ? e.key === "F10" : e.key === "ContextMenu";
}

/** Whether a key made the `contextmenu` event `e`, and not a pointer. A right-click is of
 *  button 2. Button 0, which some browsers give a key's, is also a Mac's Ctrl+click and a
 *  finger held down. */
export function madeByKey(e: Pick<MouseEvent, "button" | "ctrlKey"> & { pointerType?: string }): boolean {
    if (e.button !== 0) return e.button < 0;
    return !e.ctrlKey && e.pointerType !== "touch" && e.pointerType !== "pen";
}

/** Ask `target`, which has the focus, for its context menu, as the browser does for the
 *  key: under its box. Answers whether something took it. */
export function askForMenu(target: Element): boolean {
    const { left, bottom } = target.getBoundingClientRect();
    return !target.dispatchEvent(
        new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            composed: true,
            button: -1,
            clientX: left,
            clientY: bottom,
        }),
    );
}
