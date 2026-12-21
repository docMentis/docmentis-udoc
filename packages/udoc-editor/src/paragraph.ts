// The Paragraph dialog, mounted into edit mode: seeded from the paragraphs the
// selection touches on each open, its OK sending one paragraph edit of what
// changed.
import { drawingProperties } from "@docmentis/udoc-ui/internal";
import { createParagraphModal } from "./components/ParagraphModal.js";
import type { EditHost } from "./edit-client.js";
import type { I18n } from "./i18n/index.js";
import { paragraphPatch, paragraphSeed } from "./paragraph-edits.js";
import { editState } from "./state.js";

/** The Paragraph dialog, mounted into a shell. */
export interface Paragraph {
    /** Open the dialog on the paragraphs the selection touches. */
    open(): void;
    destroy(): void;
}

/** Mount the Paragraph dialog into `host` — once, seeded from the selection
 *  each open. Its OK sends one edit, of what changed. */
export function mountParagraph(host: EditHost, i18n: I18n): Paragraph {
    const modal = createParagraphModal(i18n);
    modal.mount(host.root);
    return {
        open() {
            const state = host.store.getState();
            const text = drawingProperties(editState(state).selectionProperties)?.text;
            if (!text) return;
            const seed = paragraphSeed(text, state.docType === "wordprocessing");
            modal.open(seed, (values) => {
                const props = paragraphPatch(seed, values);
                if (props.length === 0) return;
                void host.commit(() =>
                    host.client.executeOnSelection({
                        family: "text",
                        kind: "patchParagraphProperties",
                        properties: { props },
                    }),
                );
            });
        },
        destroy: () => modal.destroy(),
    };
}
