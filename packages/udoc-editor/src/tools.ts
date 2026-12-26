// What edit mode builds on the shell's host once mounted: the edits the ribbon's
// controls and the menus make, the clipboard, crop mode, and the write-side
// memory they share.
import { drawnAnimation } from "./animation.js";
import { createArrangeEdits } from "./arrange.js";
import { createCellFill } from "./cell-fill.js";
import type { CellFill } from "./cell-fill.js";
import type { ArrangeEdits } from "./arrange.js";
import { createClipboard } from "./clipboard.js";
import type { Clipboard } from "./clipboard.js";
import { createLastListStyle, FONT_SPECIMEN_EM } from "./components/TextControls.js";
import { createCrop } from "./crop.js";
import type { Crop } from "./crop.js";
import type { EditHost } from "./edit-client.js";
import { createFontPreviewLoader } from "./fonts/preview.js";
import type { FontPreviewLoader } from "./fonts/preview.js";
import type { I18n } from "./i18n/index.js";
import { createPaintEdits, createPaintMemory } from "./paint.js";
import type { PaintEdits, PaintMemory } from "./paint.js";
import { createPathDrawing } from "./path-drawing.js";
import type { PathDrawing } from "./path-drawing.js";
import { createShapeEffects } from "./shape-effects.js";
import type { ShapeEffects } from "./shape-effects.js";
import { createShapeFill } from "./shape-fill.js";
import type { ShapeFill } from "./shape-fill.js";
import { updateEditState } from "./state.js";
import { createTextEdits } from "./text-format.js";
import type { ListKind, ListStyle, TextEdits } from "./text-format.js";

export interface EditTools {
    readonly host: EditHost;
    readonly i18n: I18n;
    readonly paint: PaintEdits;
    readonly text: TextEdits;
    readonly arrange: ArrangeEdits;
    readonly clipboard: Clipboard;
    /** Crop mode on an image's page. */
    readonly crop: Crop;
    /** Drawing a motion path on its slide. */
    readonly pathDrawing: PathDrawing;
    /** The Fill dialog over the selected shapes, or a slide table's cells: More
     *  Fill Options…, and More Line Options…. */
    readonly shapeFill: ShapeFill;
    /** The Effects dialog over the selected shapes. */
    readonly shapeEffects: ShapeEffects;
    /** The Fill dialog over the selected cells: More Fill Options…. */
    readonly cellFill: CellFill;
    readonly paintMemory: PaintMemory;
    /** The style each list button's main region applies. */
    readonly lastListStyle: Record<ListKind, ListStyle>;
    /** The font picker's specimens. One loader for edit mode's life — a face
     *  loaded into the browser stays loaded across documents. */
    readonly fontPreviews: FontPreviewLoader;
    /** Call `listener` on each batch of specimens landing; returns the unlisten. */
    onSpecimens(listener: () => void): () => void;
    /**
     * Pull the loaded font families — the picker's first section.
     *
     * Unlike the full list this is *not* cached on open: fonts materialize
     * lazily, so the set grows all through a session as compose-ahead walks the
     * document and as fonts are picked. The picker re-pulls on every open, which
     * is a cheap read and the only moment the answer is looked at.
     */
    refreshLoadedFontFamilies(): Promise<void>;
}

/** The {@link EditTools} over `host`. */
export function createEditTools(host: EditHost, i18n: I18n): EditTools {
    const specimenListeners = new Set<() => void>();
    const paintMemory = createPaintMemory();
    return {
        host,
        i18n,
        paint: createPaintEdits(host),
        text: createTextEdits(host, i18n),
        arrange: createArrangeEdits(host),
        clipboard: createClipboard(host),
        crop: createCrop(host, i18n),
        pathDrawing: createPathDrawing(host, (menu, path) => drawnAnimation(host, menu, path)),
        shapeFill: createShapeFill(host, i18n, paintMemory),
        shapeEffects: createShapeEffects(host, i18n),
        cellFill: createCellFill(host, i18n),
        paintMemory,
        lastListStyle: createLastListStyle(),
        fontPreviews: createFontPreviewLoader({
            render: (family, size) => host.edit.renderFontPreview(family, false, false, family, size).catch(() => null),
            size: FONT_SPECIMEN_EM,
            urls: host.client.hostFontUrls,
            googleFontEndpoint: host.client.googleFontEndpoint,
            onSpecimens: () => {
                for (const listener of specimenListeners) listener();
            },
        }),
        onSpecimens(listener) {
            specimenListeners.add(listener);
            return () => specimenListeners.delete(listener);
        },
        async refreshLoadedFontFamilies() {
            updateEditState(host.store, { loadedFontFamilyNames: await host.edit.loadedFontFamilyNames() });
        },
    };
}
