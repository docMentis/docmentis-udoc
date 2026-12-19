// `$x^2$` typed or pasted at a text caret becomes an equation once its second
// `$` is in, as a Markdown editor makes one. The engine reads which `$`s stand
// around an equation and which a price's (`$5 to $10`), and makes the
// equations in an edit of its own after the typing, so an undo right after
// gives back what was typed.

import type { SelectionCapabilities } from "../geometry.js";
import type { SelectionEdit } from "../worker/protocol.js";

/**
 * The edit that makes equations of the `$`s `text` closed, sent after the edit
 * that typed or pasted it — or `null` where there is none to send: `text` holds
 * no `$`, or the text it goes into, as `caps` say, takes no equation.
 */
export function typedMathEdit(text: string, caps: SelectionCapabilities): SelectionEdit | null {
    if (!text.includes("$") || !caps.allowed.includes("text.convertTypedMath")) return null;
    return { family: "text", kind: "convertTypedMath", typed: text };
}
