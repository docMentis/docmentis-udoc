// More Fill Options… and More Line Options…, at the foot of a shape's Fill and
// Line menus and of a slide table's Shading menu: the Fill dialog over what is
// selected, opening on the fill, or the line, it shares. A picture is one only a
// deck takes, as only it brings an image in.

import type { PaintFill } from "@docmentis/udoc-wasm";
import { drawingProperties, tableEdit } from "@docmentis/udoc-ui/internal";
import type { SelectionEdit, ThemeSwatch, UIState } from "@docmentis/udoc-ui/internal";
import { createFillDialog } from "./components/FillDialog.js";
import type { FillChoice, FillKind } from "./components/FillDialog.js";
import type { EditHost } from "./edit-client.js";
import type { I18n } from "./i18n/index.js";
import { changedDrawingLine } from "./line-edit.js";
import { linesHaveEnds, mapThemeColors, THEMED } from "./paint.js";
import type { PaintMemory } from "./paint.js";
import { editState } from "./state.js";

/** The Fill dialog over the selected shapes, or cells of a slide's table. */
export interface ShapeFill {
    /** Open it over the shapes selected. */
    open(): Promise<void>;
    /** Open it over their lines. */
    openLine(): Promise<void>;
    /** Open it over the table's cells selected. */
    openCells(): Promise<void>;
    destroy(): void;
}

/** The fill `choice` is: a picture's staged in the deck first, to come in with the
 *  edit that gives the fill, in one commit with it. */
export async function stagedFill(host: EditHost, choice: FillChoice): Promise<PaintFill> {
    if (typeof choice !== "object" || !("file" in choice)) return choice;
    const { file, fill } = choice;
    const image = await host.edit.stageImage(new Uint8Array(await file.arrayBuffer()), file.type);
    return { blip: { ...fill, blip: { ...fill.blip, source: { embed: image.id } } } };
}

/** The colors of the theme of the document `state` has open: none for one without. */
export function themeIn(state: UIState): readonly ThemeSwatch[] {
    return state.docType !== null && THEMED.has(state.docType) ? mapThemeColors(editState(state).themePalette) : [];
}

/** The Fill dialog over what `host` has selected, its words in `i18n`. Shapes with
 *  no line to change get one of `memory`'s weight and dash. */
export function createShapeFill(host: EditHost, i18n: I18n, memory: PaintMemory): ShapeFill {
    const dialog = createFillDialog(host, i18n);
    dialog.mount(host.root);

    /** `fill` as its page paints it: none where what is selected differs. */
    const shownOf = async (fill: PaintFill | null, state: UIState) =>
        fill && (await host.edit.shownFill(fill, state.pageIndex));
    /** Run the edit `editOf` makes of the fill chosen, as one undo step. */
    const give = (choice: FillChoice, editOf: (fill: PaintFill) => SelectionEdit) =>
        host.commit(async () => host.client.executeOnSelection(editOf(await stagedFill(host, choice))));
    const kindsIn = (state: UIState): FillKind[] => [
        "none",
        "solid",
        "gradient",
        "pattern",
        ...(state.docType === "presentation" ? (["picture"] as const) : []),
    ];

    return {
        async open() {
            const state = host.store.getState();
            const fill = drawingProperties(editState(state).selectionProperties)?.shape.fill;
            dialog.open({
                title: i18n.t("fill.formatShape"),
                theme: themeIn(state),
                shown: await shownOf(typeof fill === "object" ? fill.value : null, state),
                kinds: kindsIn(state),
                rotates: true,
                apply: (choice) => give(choice, (fill) => ({ family: "shape", kind: "setShapeFill", fill })),
            });
        },
        async openLine() {
            const state = host.store.getState();
            const line = drawingProperties(editState(state).selectionProperties)?.shape.line;
            // A line given no fill draws nothing, as none does.
            const fill = typeof line === "object" ? (line.value?.fill ?? "none") : null;
            const current = changedDrawingLine(
                typeof line === "object" ? line.value : null,
                {},
                { fill: "none", ...memory.lastStroke },
            );
            dialog.open({
                title: i18n.t("line.title"),
                theme: themeIn(state),
                shown: await shownOf(fill, state),
                kinds: ["none", "solid", "gradient", "pattern"],
                rotates: true,
                line: { look: current, hasEnds: linesHaveEnds(state) },
                apply: (choice, look) =>
                    give(choice, (fill) => ({
                        family: "shape",
                        kind: "setShapeLine",
                        line: { ...current, ...look, fill },
                    })),
            });
        },
        async openCells() {
            const state = host.store.getState();
            const fill = drawingProperties(editState(state).selectionProperties)?.table?.fill;
            dialog.open({
                title: i18n.t("fill.formatCells"),
                theme: themeIn(state),
                shown: await shownOf(typeof fill === "object" ? fill.value : null, state),
                kinds: kindsIn(state),
                apply: (choice) => give(choice, (fill) => tableEdit({ patchCellProperties: { properties: { fill } } })),
            });
        },
        destroy: () => dialog.destroy(),
    };
}
