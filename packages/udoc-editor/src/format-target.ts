// What the Format panel formats, which follows what is selected: shapes, the cells
// of a slide's table, a workbook's cells, or, with nothing selected on it, a slide's
// background. Each is read into what it is drawn with, and given what of that was
// changed.

import type { PaintFill } from "@docmentis/udoc-wasm";
import { allowsEdit, allowsTableEdit, drawingProperties, tableEdit } from "@docmentis/udoc-ui/internal";
import type { DocumentLayout, UIState } from "@docmentis/udoc-ui/internal";
import { gridFillOf, shownCellFill } from "./cell-fill.js";
import type { EditHost } from "./edit-client.js";
import { setSlideBackground, slideIdsOf, targetSlides } from "./slide-commands.js";
import { editState } from "./state.js";
import type { SelectedShape, ShownFill } from "./worker/protocol.js";

/** The kinds of what is formatted. */
export type FormatKind = "shapes" | "tableCells" | "cells" | "background";

/** One of what is formatted, a shape or a slide, or the cells selected together:
 *  each part absent where it has none to change, and its fill null where that isn't
 *  known, as of cells that differ. */
export interface FormatItem extends Omit<SelectedShape, "fill"> {
    fill?: ShownFill | null;
}

/** The parts of one that are changed apart. */
export type FormatPart = Exclude<keyof FormatItem, "id">;

/** What `state` has to format, or null for nothing. */
export function formatKind(state: UIState): FormatKind | null {
    const { docType, selectionCaps: caps } = state;
    if (docType === "spreadsheet") return allowsEdit(caps, "worksheet.setCellFill") ? "cells" : null;
    const onSlide = docType === "presentation";
    if (onSlide && allowsTableEdit(caps, "patchCellProperties")) return "tableCells";
    if (allowsEdit(caps, "shape.setShapeFill", "shape.setShapeLine", "shape.setShapeEffects")) return "shapes";
    const slides = onSlide && state.presentationView === "normal" && state.pageCount > 0;
    return slides && !allowsEdit(caps, "shape.deleteShapes") ? "background" : null;
}

/** What `state` has of `kind` to format, as it is drawn. */
export async function readFormat(host: EditHost, state: UIState, kind: FormatKind): Promise<FormatItem[]> {
    switch (kind) {
        case "shapes":
            return host.edit.selectedShapes(state.pageIndex);
        case "tableCells": {
            const fill = drawingProperties(editState(state).selectionProperties)?.table?.fill;
            const shown = typeof fill === "object" ? await host.edit.shownFill(fill.value, state.pageIndex) : null;
            return [{ id: "", fill: shown }];
        }
        case "cells": {
            const cell = state.activeCell?.reference;
            if (!cell) return [];
            const fill = shownCellFill(await host.edit.cellFill(state.currentPlane, cell));
            return [{ id: `${state.currentPlane} ${cell}`, fill }];
        }
        case "background": {
            const slides = targetSlides(state);
            const [ids, fills] = await Promise.all([
                slideIdsOf(host, slides),
                Promise.all(slides.map((slide) => host.edit.slideBackground(slide))),
            ]);
            return ids.map((id, index) => ({ id, fill: fills[index] ?? null }));
        }
    }
}

/** Give `items`, of `kind`, their `parts` as they stand: a committing edit, one undo
 *  step, for the shell to commit. */
export async function giveFormat(
    host: EditHost,
    kind: FormatKind,
    items: readonly FormatItem[],
    parts: ReadonlySet<FormatPart>,
): Promise<DocumentLayout> {
    const fill = items[0]?.fill?.fill ?? "none";
    switch (kind) {
        case "shapes":
            return host.edit.editShapes(
                items.map(({ id, fill, line, effects, threeD }) => ({
                    id,
                    ...(parts.has("fill") && fill ? { fill: fill.fill } : {}),
                    ...(parts.has("line") && line?.line ? { line: line.line } : {}),
                    ...(parts.has("effects") && effects ? { effects: effects.value } : {}),
                    ...(parts.has("threeD") && threeD ? { threeD: threeD.value } : {}),
                })),
            );
        case "tableCells":
            return host.client.executeOnSelection(tableEdit({ patchCellProperties: { properties: { fill } } }));
        case "cells":
            return host.client.executeOnSelection({ family: "worksheet", kind: "setCellFill", fill: gridFillOf(fill) });
        case "background":
            return giveBackgrounds(host, items);
    }
}

/** Give the slides `items` are their own backgrounds, those alike together. */
async function giveBackgrounds(host: EditHost, items: readonly FormatItem[]): Promise<DocumentLayout> {
    const alike = new Map<string, { ids: string[]; fill: PaintFill }>();
    for (const { id, fill } of items) {
        if (!fill) continue;
        const said = JSON.stringify(fill.fill);
        const ids = alike.get(said)?.ids ?? [];
        alike.set(said, { ids: [...ids, id], fill: fill.fill });
    }
    host.edit.undoGroup(true);
    try {
        const layouts = [...alike.values()].map(({ ids, fill }) => host.client.execute(setSlideBackground(ids, fill)));
        return (await Promise.all(layouts)).at(-1)!;
    } finally {
        host.edit.undoGroup(false);
    }
}

/** Give every slide of the deck the background `fill`: Apply to All. */
export async function giveEveryBackground(host: EditHost, fill: PaintFill): Promise<void> {
    const slides = Array.from({ length: host.store.getState().pageCount }, (_, slide) => slide);
    const ids = await slideIdsOf(host, slides);
    await host.commit(() => host.client.execute(setSlideBackground(ids, fill)));
}

/** Take the slides' `items` own backgrounds away, so they show their layout's: Reset Background. */
export function resetBackgrounds(host: EditHost, items: readonly FormatItem[]): Promise<void> {
    const ids = items.map(({ id }) => id);
    return host.commit(() => host.client.execute(setSlideBackground(ids, undefined)));
}
