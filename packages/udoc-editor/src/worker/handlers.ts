// Edit mode's requests, answered on the render worker beside the engine's own.
import type { WorkerHandler } from "@docmentis/udoc-ui/worker";
import {
    PLACEHOLDER_FRAME_DASH,
    PLACEHOLDER_FRAME_WIDTH,
    Transferring,
    taggedSelectionEdit,
} from "@docmentis/udoc-ui/worker";
import type { ThemePalette } from "@docmentis/udoc-ui/internal";
import type { PaintColor, PaintFill, ResolvedGridFill, WasmSession } from "@docmentis/udoc-wasm";
import type { EditRequest, ReplacedMatches, ShownFill } from "./protocol.js";

/** A handler for each of edit mode's requests, by type. */
type EditHandlers = { readonly [T in EditRequest["type"]]: WorkerHandler<Extract<EditRequest, { type: T }>> };

export const EDIT_HANDLERS: EditHandlers = {
    setOverflowVisible: {
        sticky: true,
        handle(request, worker) {
            // Sticky in Rust, like the scroll mode. Only the clip changes, so
            // a full repaint paints off-page content in (or clips it out).
            worker.session?.setOverflowVisible(worker.viewer, request.visible);
            worker.scheduleFrame();
        },
    },
    setPlaceholderPrompts: {
        sticky: true,
        handle(request, worker) {
            // Sticky in Rust, like the backdrop. Only presentations draw
            // prompts — on every viewer, so empty notes prompt in their pane
            // as an empty placeholder does on the slide; a full repaint
            // shows/clears them on the next frame. The frame draws in the
            // dash of the boxes that trace it, so they cover it.
            const session = worker.session;
            if (session) {
                for (let v = 0; v < session.viewerCount(); v++) {
                    session.setPlaceholderFrameLine(v, PLACEHOLDER_FRAME_WIDTH, PLACEHOLDER_FRAME_DASH);
                    session.setPlaceholderPrompts(v, request.on);
                }
            }
            worker.scheduleFrame();
        },
    },
    setTrackRevisions: {
        handle(request, worker) {
            // The session's own editor records, so each document opens with it
            // off and is sent it once open. What the selection may do changes
            // with it: an edit that can't be recorded isn't offered.
            const session = worker.session;
            if (!session || session.docType() !== "wordprocessing" || session.needsPassword()) return;
            session.wordprocessing.setTrackRevisions(request.on);
            worker.selectionChanged();
        },
    },
    themePalette: {
        // The document's resolved theme palette — a slide's for a deck, the
        // single document theme for a word doc — a pure read. `null` when no
        // document is open or the doc type carries no theme (PDF / image); the
        // host then keeps its stand-in.
        handle(_request, { session, viewer }) {
            const json = session?.themePalette(viewer);
            return json !== undefined ? (JSON.parse(json) as ThemePalette) : null;
        },
    },
    fontFamilySummaries: {
        // The whole picker list: a name and a vendor per family, without the
        // faces. `[]` with no document or a doc type with no text font registry
        // (PDF/image).
        handle: (_request, { session }) => (session ? session.fontFamilySummaries() : []),
    },
    paragraphStyleSummaries: {
        // The style picker's list — a word document's, `[]` with no document
        // or for any other doc type.
        handle: (_request, { session }) => (session ? session.paragraphStyleSummaries() : []),
    },
    loadedFontFamilyNames: {
        // The subset needing no download — read fresh each time, since
        // binaries land throughout the session.
        handle: (_request, { session }) => (session ? session.loadedFontFamilyNames() : []),
    },
    fontFamilies: {
        // The same list carrying each family's faces — for a picker that greys
        // out bold and italic per family. Ours reads the summaries above
        // instead.
        handle: (_request, { session }) => (session ? session.fontFamilies() : []),
    },
    renderFontPreview: {
        // A specimen the browser can't draw itself — an embedded or bundled
        // face, rasterized here as a PNG alpha mask. Small (one short line of
        // text), so it runs inline like the reads above rather than queueing
        // as background work, as the thumbnail strip's renders do.
        //
        // Like `renderThumbnail`, the bytes are moved out of the wasm handle
        // and `slice()`d into a standalone transferable buffer before the
        // handle is freed.
        handle(request, { session }) {
            const image = session?.renderFontPreview(
                request.family,
                request.bold,
                request.italic,
                request.text,
                request.size,
            );
            if (!image) return null;
            const width = image.width;
            const height = image.height;
            const bleed = image.bleed;
            const png = image.takePng().slice().buffer;
            image.free();
            return new Transferring({ png, width, height, bleed }, [png]);
        },
    },
    selectionHandlePreview: {
        // Where a dragged geometry handle actually lands — the engine solves its
        // guide, so the host can draw the grip on its own track instead of under
        // the raw cursor. A pure read, no edit, no repaint; `null` when the
        // selection offers no such handle.
        handle: (request, { session, viewer }) =>
            session
                ? (session.selectionHandlePreview(viewer, request.textWarp, request.index, request.x, request.y) ??
                  null)
                : null,
    },
    shapePreview: {
        // What a shape being dragged out would paint — the engine lowers its
        // preset at this size and resolves its paint against the page's theme. A
        // pure read, no edit, no repaint.
        handle: (request, { session, viewer }) =>
            session ? (session.shapePreview(viewer, request.page, request.node) ?? null) : null,
    },
    slideId: {
        // A pure read, lenient like the engine's own: a throw — no
        // presentation open — reads as none.
        handle(request, { session }): string | null {
            try {
                return session?.presentation.model.root.slideIds()[request.index] ?? null;
            } catch {
                return null;
            }
        },
    },
    slideBackground: {
        // A pure read, lenient as `slideId` is.
        handle(request, { session }): ShownFill | null {
            try {
                const id = session?.presentation.model.root.slideIds()[request.index];
                if (!session || !id) return null;
                const slide = session.presentation.model.slide(id);
                const fill = slide.background();
                if (!fill) return null;
                return {
                    fill,
                    colors: fillColors(fill).map((color) => slide.resolveColor(color) ?? null),
                    ...pictureOf(session, fill),
                };
            } catch {
                return null;
            }
        },
    },
    cellFill: {
        // A pure read, lenient as `slideBackground` is.
        handle({ plane, address }, { session }): ResolvedGridFill | null {
            try {
                if (session?.docType() !== "spreadsheet") return null;
                return session.spreadsheet.layout.plane(plane).grid.resolvedCellProperties(address)?.fill ?? null;
            } catch {
                return null;
            }
        },
    },
    shownFill: {
        // A pure read: a deck's colors resolve on the slide, a document's in it.
        handle({ fill, index }, { session }): ShownFill {
            const resolve = (color: PaintColor): string | null => {
                try {
                    if (session?.docType() === "presentation") {
                        const id = session.presentation.model.root.slideIds()[index];
                        return (id && session.presentation.model.slide(id).resolveColor(color)) ?? null;
                    }
                    if (session?.docType() === "wordprocessing")
                        return session.wordprocessing.model.resolveColor(color);
                } catch {
                    return null;
                }
                // An image's shapes have no theme: their colors are their own.
                return "sRgb" in color.base
                    ? `#${[color.base.sRgb.r, color.base.sRgb.g, color.base.sRgb.b].map((c) => c.toString(16).padStart(2, "0")).join("")}`
                    : null;
            };
            return { fill, colors: fillColors(fill).map(resolve), ...(session && pictureOf(session, fill)) };
        },
    },
    paste: {
        handle(request, worker) {
            const { session } = worker;
            if (!session) throw new Error("engine worker: paste before open");
            // Re-insert the fragment's objects with fresh ids — an
            // `InsertObjects` under the hood, so it commits as one undo step
            // and the pasted objects become the selection. The fragment is
            // already doc-type-tagged (from `copy`), so it crosses as-is. A
            // committing edit like `execute`: the layout rides back, the
            // selection re-posts, history updates, repaint.
            session.paste(worker.viewer, request.fragment);
            return worker.committed(session);
        },
    },
    insertImage: {
        handle(request, worker) {
            const { session } = worker;
            if (!session) throw new Error("engine worker: insertImage before open");
            // A committing edit like `execute`: the picture lands on the
            // current page and is selected, so the layout rides back, the
            // selection re-posts, history updates, and a repaint redraws.
            session.insertImage(worker.viewer, new Uint8Array(request.bytes), request.contentType);
            return worker.committed(session);
        },
    },
    setSlideBackgroundImage: {
        handle(request, worker) {
            const { session } = worker;
            if (!session) throw new Error("engine worker: setSlideBackgroundImage before open");
            // A committing edit like `insertImage`.
            session.setSlideBackgroundImage(request.ids, new Uint8Array(request.bytes), request.contentType);
            return worker.committed(session);
        },
    },
    setShapeFillImage: {
        handle(request, worker) {
            const { session } = worker;
            if (!session) throw new Error("engine worker: setShapeFillImage before open");
            // A committing edit like `insertImage`.
            session.setShapeFillImage(new Uint8Array(request.bytes), request.contentType);
            return worker.committed(session);
        },
    },
    insertTable: {
        handle(request, worker) {
            const { session } = worker;
            if (!session) throw new Error("engine worker: insertTable before open");
            // A committing edit like `insertImage`: the table lands with the
            // caret in its first cell, which re-posts as the selection.
            session.insertTable(worker.viewer, request.rows, request.columns);
            return worker.committed(session);
        },
    },
    replaceMatches: {
        handle({ locations, text }, worker): ReplacedMatches {
            const { session, viewer } = worker;
            if (!session) throw new Error("engine worker: replaceMatches before open");
            // Typed over as the keyboard types over a selection; typing
            // nothing types nothing, so an empty replacement deletes.
            const edit = taggedSelectionEdit(
                text === ""
                    ? { family: "text", kind: "deleteText", forward: true }
                    : { family: "text", kind: "insertText", text },
                session.docType(),
            );
            // The last first, so each match before it stays where the search
            // found it, all in one undo group. A match the engine won't select
            // or edit is passed over; with none typed over, the first refusal
            // is the reply.
            let replaced = 0;
            let refused: unknown = null;
            session.beginUndoGroup();
            try {
                for (let i = locations.length - 1; i >= 0; i--) {
                    const selection = session.searchMatchSelection(locations[i]!);
                    if (!selection) continue;
                    try {
                        session.setSelection(viewer, selection);
                        session.executeOnSelection(viewer, edit);
                        replaced++;
                    } catch (error) {
                        refused ??= error;
                    }
                }
            } finally {
                session.endUndoGroup();
            }
            const layout = worker.committed(session);
            if (replaced === 0 && refused !== null) throw refused;
            return { replaced, layout };
        },
    },
    moveDrawingPreview: {
        // Where a dragged drawing would land — the caret in its line, or the
        // anchor a floating one takes. A pure read, no edit, no repaint; `null`
        // where there is no drawing to move or nowhere to move it.
        handle: ({ page, from, to }, { session, viewer }) =>
            session ? (session.moveDrawingPreview(viewer, page, from.x, from.y, to.x, to.y) ?? null) : null,
    },
    moveDrawingAnchorPreview: {
        // Where a dragged anchor would land — beside the paragraph the engine
        // picks for the point. A pure read, like `moveDrawingPreview`.
        handle: ({ page, to }, { session, viewer }) =>
            session ? (session.moveDrawingAnchorPreview(viewer, page, to.x, to.y) ?? null) : null,
    },
};

/** The colors of `fill`, in the order {@link ShownFill}'s `colors` resolves them. */
/** The file of a deck's picture fill `fill`, as {@link ShownFill}'s `picture`: none where there is no file to show. */
function pictureOf(session: WasmSession, fill: PaintFill): Pick<ShownFill, "picture"> {
    if (session.docType() !== "presentation" || typeof fill !== "object" || !("blip" in fill)) return {};
    const source = fill.blip.blip.source;
    if (!source || !("embed" in source)) return {};
    try {
        const image = session.presentation.model.image(source.embed);
        const bytes = image.bytes();
        return bytes ? { picture: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: image.contentType() }) } : {};
    } catch {
        return {};
    }
}

function fillColors(fill: PaintFill): PaintColor[] {
    if (typeof fill !== "object") return [];
    if ("solid" in fill) return [fill.solid];
    if ("gradient" in fill) return fill.gradient.stops.map((stop) => stop.color);
    if ("pattern" in fill) return [fill.pattern.foreground, fill.pattern.background];
    return [];
}
