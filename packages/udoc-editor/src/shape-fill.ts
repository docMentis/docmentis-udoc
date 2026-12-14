// More Fill Options…, at the foot of a shape's Fill menu: the Fill dialog over
// the selected shapes, opening on the fill they share. A picture is one only a
// deck's shapes take.

import { drawingProperties } from "@docmentis/udoc-ui/internal";
import { createFillDialog } from "./components/FillDialog.js";
import type { EditHost } from "./edit-client.js";
import type { I18n } from "./i18n/index.js";
import { fillWithOpacity } from "./opacity.js";
import { mapThemeColors, selectionOpacity, THEMED } from "./paint.js";
import { stretchedPicture } from "./slide-shape.js";
import { editState } from "./state.js";

/** The Fill dialog over the selected shapes. */
export interface ShapeFill {
    /** Open it over the shapes selected. */
    open(): Promise<void>;
    destroy(): void;
}

/** The Fill dialog over `host`'s selected shapes, its words in `i18n`. */
export function createShapeFill(host: EditHost, i18n: I18n): ShapeFill {
    const dialog = createFillDialog(i18n);
    dialog.mount(host.root);
    return {
        async open() {
            const state = host.store.getState();
            const { selectionProperties, themePalette } = editState(state);
            // The fill the shapes share, its colors as their page paints them;
            // none where they differ.
            const fill = drawingProperties(selectionProperties)?.shape.fill;
            const shown = typeof fill === "object" ? await host.edit.shownFill(fill.value, state.pageIndex) : null;
            // A color keeps the opacity the shapes have, as the Fill menu's do.
            const opacity = selectionOpacity(selectionProperties, "fill") ?? 1;
            dialog.open({
                title: i18n.t("fill.formatShape"),
                theme: state.docType !== null && THEMED.has(state.docType) ? mapThemeColors(themePalette) : [],
                shown,
                // A picture is a deck's alone: only it brings an image in.
                kinds:
                    state.docType === "presentation"
                        ? ["solid", "gradient", "pattern", "picture"]
                        : ["solid", "gradient", "pattern"],
                apply: async (choice) => {
                    if (choice instanceof File) {
                        // Staged, and brought in with the fill that shows
                        // it.
                        const bytes = new Uint8Array(await choice.arrayBuffer());
                        return host.commit(async () => {
                            const image = await host.edit.stageImage(bytes, choice.type);
                            const fill = { blip: stretchedPicture(image.id) };
                            return host.client.executeOnSelection({ family: "shape", kind: "setShapeFill", fill });
                        });
                    }
                    const edit = {
                        family: "shape",
                        kind: "setShapeFill",
                        fill: fillWithOpacity(choice, opacity),
                    } as const;
                    return host.commit(() => host.client.executeOnSelection(edit));
                },
            });
        },
        destroy: () => dialog.destroy(),
    };
}
