import type { Binding, TextBinding } from "@docmentis/udoc-wasm";

import { type OfficeBindings, TEXT_DOMAIN } from "../automation/office.ts";
import { rebind } from "../automation/rebind.ts";

/** `binding`, a binding in text, binding `by` instead: of its kind, by its id, what an instance keeps kept. */
function rebound(binding: TextBinding, by: Binding): TextBinding {
    const [kind, held] = Object.entries(binding)[0] as [string, object];
    return { [kind]: { ...held, binding: Object.values(by)[0] } } as TextBinding;
}

/**
 * Binds a template's binding places in text by new tags: `rebind_text`. The
 * engine has no RebindText: its SetMarkup sets the markup anew, as the
 * editor's Rebind on text does.
 */
export function rebindText(office: OfficeBindings) {
    return rebind(office, TEXT_DOMAIN, {
        by: "the engine's SetMarkup, as the editor's Rebind does",
        edit: (id, binding, finder) => {
            const held = finder.textPlace(id);
            if (!held) throw new Error(`Binding ${id} isn't found in the text.`);
            return { setMarkup: { id, markup: { binding: rebound(held.binding, binding) } } };
        },
    });
}
