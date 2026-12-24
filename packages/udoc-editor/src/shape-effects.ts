// Effects, on the Shape tab: the Effects dialog over the shapes selected, opening
// on the effects they share.

import type { PaintColor } from "@docmentis/udoc-wasm";
import { drawingProperties } from "@docmentis/udoc-ui/internal";
import { createEffectsDialog } from "./components/EffectsDialog.js";
import type { EditHost } from "./edit-client.js";
import { NO_EFFECTS } from "./effects-edit.js";
import type { I18n } from "./i18n/index.js";
import { themeIn } from "./shape-fill.js";
import { editState } from "./state.js";

/** The Effects dialog over the selected shapes. */
export interface ShapeEffects {
    open(): Promise<void>;
    destroy(): void;
}

/** The Effects dialog over what `host` has selected, its words in `i18n`. */
export function createShapeEffects(host: EditHost, i18n: I18n): ShapeEffects {
    const dialog = createEffectsDialog(host, i18n);
    host.root.appendChild(dialog.el);

    return {
        async open() {
            const state = host.store.getState();
            const { selectionProperties, selectionPaint } = editState(state);
            const shown = drawingProperties(selectionProperties)?.shape.effects;
            const effects = typeof shown === "object" ? shown.value : NO_EFFECTS;
            const hexOf = async (color: PaintColor | undefined) =>
                color ? ((await host.edit.shownFill({ solid: color }, state.pageIndex)).colors[0] ?? null) : null;
            const [shadow, glow] = await Promise.all([
                hexOf((effects.outerShadow ?? effects.innerShadow)?.color),
                hexOf(effects.glow?.color),
            ]);
            const { fill } = selectionPaint;
            dialog.open({
                theme: themeIn(state),
                effects,
                colors: { fill: "hex" in fill ? fill.hex : null, shadow, glow },
                apply: (chosen) =>
                    host.commit(() =>
                        host.client.executeOnSelection({ family: "shape", kind: "setShapeEffects", effects: chosen }),
                    ),
            });
        },
        destroy: () => dialog.destroy(),
    };
}
