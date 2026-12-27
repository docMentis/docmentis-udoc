// Effects, on the Shape tab: the Effects dialog over the shapes selected, opening
// on the effects they share. Each of them is given what was changed, and keeps
// what it has of the rest.

import type { PaintColor } from "@docmentis/udoc-wasm";
import { createEffectsDialog } from "./components/EffectsDialog.js";
import type { EditHost } from "./edit-client.js";
import { sharedEffects } from "./effects-edit.js";
import type { I18n } from "./i18n/index.js";
import { changedParts, changeShapes } from "./shape-edits.js";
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
            const { selectionPaint } = editState(state);
            const shapes = await host.edit.selectedShapes();
            const effects = sharedEffects(shapes.flatMap((shape) => shape.effects ?? []));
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
                apply: async (chosen) => {
                    const changed = changedParts(effects, chosen);
                    if (Object.keys(changed).length === 0) return;
                    await changeShapes(host, (shape) =>
                        shape.effects ? { effects: { ...shape.effects, ...changed } } : {},
                    );
                },
            });
        },
        destroy: () => dialog.destroy(),
    };
}
