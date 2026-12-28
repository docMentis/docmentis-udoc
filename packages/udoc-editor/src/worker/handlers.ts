// Edit mode's requests, answered on the render worker beside the engine's own.
import { mathFromLatex } from "@docmentis/udoc-wasm";
import type { WorkerHandler } from "@docmentis/udoc-ui/worker";
import {
    PLACEHOLDER_FRAME_DASH,
    PLACEHOLDER_FRAME_WIDTH,
    Transferring,
    allowsTextEdit,
    anyShape,
    blocksOf,
    bodyStory,
    drawingProperties,
    oneLine,
    paragraphText,
    readText,
    taggedSelectionEdit,
} from "@docmentis/udoc-ui/worker";
import type { DocumentLayout, SelectionEdit, SlideShowLoop, ThemePalette } from "@docmentis/udoc-ui/internal";
import type {
    Affine,
    AnimationCommand,
    AnimationPresetInfo,
    StagedImage,
    PaintColor,
    PaintFill,
    Point,
    PreviewImage as EnginePreviewImage,
    Rect,
    ResolvedGridFill,
    ShapeNode,
    ShapeNodeId,
    Transition,
    UDocOutcome,
    UDocSelection,
    WasmSession,
} from "@docmentis/udoc-wasm";
import { playedAnimations } from "../edited-animations.js";
import { threeDOf } from "../three-d-edit.js";
import type {
    EditedAnimations,
    EditRequest,
    EquationReading,
    ParagraphLabel,
    PreviewImage,
    ReplacedMatches,
    SelectedShape,
    ShapeEdit,
    ShapeNodeKind,
    ShownAnimations,
    ShownFill,
} from "./protocol.js";

/** A preview as it crosses to the main thread: its PNG moved out of the engine's
 *  image, which is freed, into a buffer of its own to transfer. */
function takePreview(image: EnginePreviewImage): PreviewImage {
    const { width, height, bleed } = image;
    const png = image.takePng().slice().buffer;
    image.free();
    return { png, width, height, bleed };
}

/** The most of a text its label says, in characters. */
const LABEL_LENGTH = 100;

/** The start of `text`, on a line, saying where it is cut. */
function startOf(text: string): string {
    const line = [...oneLine(text)];
    return line.length > LABEL_LENGTH ? `${line.slice(0, LABEL_LENGTH).join("").trimEnd()}…` : line.join("");
}

/** Which kind `node` is of. */
function nodeKind(node: ShapeNode): ShapeNodeKind {
    if ("shape" in node) return "shape";
    if ("group" in node) return "group";
    if ("picture" in node) return "picture";
    return "connector" in node ? "connector" : "graphicFrame";
}

/** The start of the text `node` holds, or, for a group, the first of its shapes
 *  that has some. */
function nodeText(node: ShapeNode): string {
    if ("group" in node) {
        for (const child of node.group.children) {
            const text = nodeText(child);
            if (text) return text;
        }
        return "";
    }
    const story = bodyStory(anyShape(node).textBody);
    return story ? startOf(readText(story)) : "";
}

/** The shapes on the slide `slide`, by id: those in a group too, each beside the
 *  shape standing on the slide itself that it is in, or is. */
function slideShapes(
    session: WasmSession,
    slide: string,
): Map<string, { readonly node: ShapeNode; readonly outermost: string }> {
    const root = session.presentation.model.shapeTree({ slide }).dump()?.root;
    const shapes = new Map<string, { node: ShapeNode; outermost: string }>();
    const add = (node: ShapeNode, within: string | null): void => {
        const { id } = anyShape(node);
        const outermost = within ?? id;
        shapes.set(id, { node, outermost });
        if ("group" in node) for (const child of node.group.children) add(child, outermost);
    };
    for (const node of root && "group" in root ? root.group.children : []) add(node, null);
    return shapes;
}

/** Where `t` takes a point. */
const lifted = (t: Affine, x: number, y: number): Point => ({
    x: t.scaleX * x + t.skewX * y + t.translateX,
    y: t.skewY * x + t.scaleY * y + t.translateY,
});

/** The corners of the box of shape `id` as the deck's slide at `index` lays it out,
 *  round from its own top left. */
function shapeOutline(session: WasmSession, index: number, id: string): Point[] | null {
    try {
        const placed = session.presentation.layout.plane(0).page(index).nodePlacement(id);
        if (!placed) return null;
        const [{ x0, y0, x1, y1 }, t] = placed;
        const corners = [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1],
        ] as const;
        return corners.map(([x, y]) => lifted(t, x, y));
    } catch {
        return null;
    }
}

/** The keys a selection names its shapes under: several, or the one whose text or table it is in. */
const SHAPE_KEYS: ReadonlySet<string> = new Set(["shapes", "shapeText", "shapeTable"]);

/** The shapes `selection` picks, however deep its doc type holds them: on a slide,
 *  say, or in a story. One whose text it is in is picked itself. */
function pickedShapes(selection: UDocSelection | undefined): ShapeNodeId[] {
    let ids: ShapeNodeId[] = [];
    JSON.stringify(selection ?? null, (key, value) => {
        if (SHAPE_KEYS.has(key) && Array.isArray(value)) ids = key === "shapes" ? value : [value[0]];
        return value;
    });
    return ids;
}

/** Run `run` over each of the shapes `viewer` has selected, by its id, with it
 *  alone selected, and then select them all again. */
function eachSelectedShape(session: WasmSession, viewer: number, run: (id: ShapeNodeId) => void): void {
    const selection = session.selection();
    const ids = pickedShapes(selection);
    if (ids.length < 2) return ids.forEach(run);
    try {
        for (const id of ids) {
            const alone = JSON.stringify(selection, (key, value) =>
                key === "shapes" && Array.isArray(value) ? [id] : value,
            );
            session.setSelection(viewer, JSON.parse(alone) as UDocSelection);
            run(id);
        }
    } finally {
        session.setSelection(viewer, selection!);
    }
}

/** What reads the `#rrggbb` a color paints as on the page at `index`: a deck's on
 *  the slide, a document's in it. Null where it can't be. */
function colorsOn(session: WasmSession | null, index: number): (color: PaintColor) => string | null {
    return (color) => {
        try {
            if (session?.docType() === "presentation") {
                const id = session.presentation.model.root.slideIds()[index];
                return (id && session.presentation.model.slide(id).resolveColor(color)) ?? null;
            }
            if (session?.docType() === "wordprocessing") return session.wordprocessing.model.resolveColor(color);
        } catch {
            return null;
        }
        // An image's shapes have no theme: their colors are their own.
        return "sRgb" in color.base
            ? `#${[color.base.sRgb.r, color.base.sRgb.g, color.base.sRgb.b].map((c) => c.toString(16).padStart(2, "0")).join("")}`
            : null;
    };
}

/** The paragraphs of the text of the shape `node` on the deck's slide at `index`. */
function shapeParagraphs(session: WasmSession, index: number, node: ShapeNode): ParagraphLabel[] {
    const { id, textBody } = anyShape(node);
    const story = bodyStory(textBody);
    if (!story) return [];
    const page = session.presentation.layout.plane(0).page(index);
    const frame = page.textBody(id).frame;
    const [onShape, onPage] = [frame.transform(), page.nodePlacement(id)?.[1]];
    return blocksOf(story).flatMap(({ block, start, end }) => {
        if (!("paragraph" in block)) return [];
        const line = frame.selectionRectsOnLines(start.offset, end.offset)[0]?.[1];
        const inShape = line && onShape && lifted(onShape, line.x0, (line.y0 + line.y1) / 2);
        return {
            text: startOf(paragraphText(block.paragraph)),
            at: inShape && onPage ? lifted(onPage, inShape.x, inShape.y) : null,
        };
    });
}

/** The engine's animation presets, the same for every deck. */
let animationPresets: AnimationPresetInfo[] | null = null;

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
        handle(request, { session }) {
            const image = session?.renderFontPreview(
                request.family,
                request.bold,
                request.italic,
                request.text,
                request.size,
            );
            if (!image) return null;
            const taken = takePreview(image);
            return new Transferring(taken, [taken.png]);
        },
    },
    readEquation: {
        // Both halves are pure reads, small enough to run inline as a font's
        // specimen does: the reading needs no session, the picture the
        // document's fonts.
        handle(request, { session }) {
            const reading = mathFromLatex(request.latex);
            if ("error" in reading) {
                const { problem, at } = reading.error;
                return { problem, at } satisfies EquationReading;
            }
            const { content } = reading;
            const image = session?.renderMathPreview(content, request.size);
            if (!image) return { content, image: null } satisfies EquationReading;
            const taken = takePreview(image);
            return new Transferring({ content, image: taken } satisfies EquationReading, [taken.png]);
        },
    },
    selectedEquation: {
        handle(_request, { session, viewer }): string | null {
            if (!session || !allowsTextEdit(session.selectionCapabilities(), "insertMath")) return null;
            return drawingProperties(session.selectionProperties(viewer) ?? null)?.text.equation ?? null;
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
                return { fill, colors: fillColors(fill).map((color) => slide.resolveColor(color) ?? null) };
            } catch {
                return null;
            }
        },
    },
    slideTransition: {
        // A pure read, lenient as `slideId` is.
        handle(request, { session }): Transition | null {
            try {
                const id = session?.presentation.model.root.slideIds()[request.index];
                if (!session || !id) return null;
                return session.presentation.model.slide(id).transition() ?? null;
            } catch {
                return null;
            }
        },
    },
    slideShowLoop: {
        // A pure read, lenient as `slideId` is.
        handle(_request, { session }): SlideShowLoop | null {
            try {
                if (!session) return null;
                const show = session.presentation.model.presentationProperties.slideShow();
                const kiosk = typeof show?.showType === "object" && "kiosk" in show.showType;
                return { loops: kiosk || show?.loop === true, fixed: kiosk };
            } catch {
                return null;
            }
        },
    },
    slideAnimations: {
        // A pure read, lenient as `slideId` is.
        handle({ index, visible, selected }, { session }): ShownAnimations | null {
            try {
                if (!session) return null;
                const slides = session.presentation.model.root.slideIds();
                const own = selected ? slides.indexOf(selected.slide) : -1;
                const at = own >= 0 && visible.includes(own) ? own : index;
                const id = slides[at];
                if (!id) return null;
                const slide = session.presentation.model.slide(id);
                const { list, editable } = slide.animations();
                const on = at === own ? selected : null;
                const picked = list.filter((animation) => on?.animations.includes(animation.id));
                const chosen = [...(on?.shapes ?? []), ...picked.flatMap(({ target }) => target?.shape ?? [])];
                // The slide's shapes are asked for only where they say more: of
                // a shape selected, the group it is in, and of an animation, what
                // it plays on and what can play it.
                const tree = chosen.length > 0 || list.length > 0 ? slideShapes(session, id) : null;
                const shown = [...new Set(chosen.flatMap((shape) => tree?.get(shape)?.outermost ?? []))];
                const parts = shown.length > 0 ? slide.animationParts(shown) : [];
                animationPresets ??= session.presentation.animationPresets();
                const presets = animationPresets;
                const named = (are: (preset: AnimationPresetInfo) => boolean) =>
                    presets.filter(are).map((preset) => `${preset.class}.${preset.key}`);
                const outlines: ShownAnimations["outlines"] = {};
                for (const shape of new Set([...shown, ...list.flatMap(({ target }) => target?.shape ?? [])])) {
                    const outline = shapeOutline(session, at, shape);
                    if (outline) outlines[shape] = outline;
                }
                const colors: ShownAnimations["colors"] = {};
                const dims: ShownAnimations["dims"] = {};
                for (const { id, color, afterEffect } of list) {
                    const hex = color && slide.resolveColor(color);
                    if (hex) colors[id] = hex;
                    const dim = typeof afterEffect === "object" && slide.resolveColor(afterEffect.dim);
                    if (dim) dims[id] = dim;
                }
                const clickable =
                    list.length > 0
                        ? [...(tree ?? [])].flatMap(([shape, { outermost }]) => (shape === outermost ? shape : []))
                        : [];
                const shapes: ShownAnimations["shapes"] = {};
                const paragraphs: ShownAnimations["paragraphs"] = {};
                const animated = list.flatMap(({ trigger, target }) => [trigger, target?.shape]);
                for (const shape of new Set([...clickable, ...animated])) {
                    const node = shape && tree?.get(shape)?.node;
                    if (!node) continue;
                    shapes[shape] = {
                        text: nodeText(node),
                        name: anyShape(node).nonVisual.name.trim(),
                        kind: nodeKind(node),
                    };
                }
                for (const { target } of list) {
                    if (!target?.paragraphs || paragraphs[target.shape]) continue;
                    const node = tree?.get(target.shape)?.node;
                    if (node) paragraphs[target.shape] = shapeParagraphs(session, at, node);
                }
                return {
                    slide: id,
                    index: at,
                    list,
                    editable,
                    picked: picked.map((animation) => animation.id),
                    selected: shown,
                    unplayable: named(({ part }) => !parts.includes(part)),
                    recoloring: named(({ part }) => part === "fill" || part === "line"),
                    outlines,
                    colors,
                    dims,
                    clickable,
                    shapes,
                    paragraphs,
                };
            } catch {
                return null;
            }
        },
    },
    editAnimations: {
        handle({ slide, commands, path }, worker): EditedAnimations {
            const { session } = worker;
            if (!session) throw new Error("engine worker: editAnimations before open");
            const outcomes: UDocOutcome[] = [];
            const run = (command: AnimationCommand): void => {
                const outcome = session.execute({ presentation: { editAnimation: { slide, command } } });
                if (outcome) outcomes.push(outcome);
            };
            let refused: unknown = null;
            session.beginUndoGroup();
            try {
                for (const command of commands) run(command);
                const ids = path ? playedAnimations(commands, outcomes) : [];
                if (path && ids.length > 0) run({ patchAnimations: { ids, patch: { path } } });
            } catch (error) {
                refused = error;
            } finally {
                session.endUndoGroup();
            }
            const layout = worker.committed(session);
            if (refused !== null) throw refused;
            return { outcomes, layout };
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
        // A pure read.
        handle({ fill, index }, { session }): ShownFill {
            return { fill, colors: fillColors(fill).map(colorsOn(session, index)) };
        },
    },
    selectedShapes: {
        // A pure read, lenient as `slideBackground` is.
        handle({ index }, { session, viewer }): SelectedShape[] {
            const shapes: SelectedShape[] = [];
            const hexOf = colorsOn(session, index);
            try {
                if (session)
                    eachSelectedShape(session, viewer, (id) => {
                        const shape = drawingProperties(session.selectionProperties(viewer) ?? null)?.shape;
                        if (!shape) return;
                        const [fill, line, effects, scene3d, shape3d] = [
                            valueOf(shape.fill),
                            valueOf(shape.line),
                            valueOf(shape.effects),
                            valueOf(shape.scene3d),
                            valueOf(shape.shape3d),
                        ];
                        const shadow = effects?.outerShadow ?? effects?.innerShadow;
                        const [face = null] = fillColors(fill ?? "none");
                        const depth = shape3d?.extrusionColor ?? face;
                        shapes.push({
                            id,
                            ...(fill === undefined ? {} : { fill: { fill, colors: fillColors(fill).map(hexOf) } }),
                            ...(line === undefined
                                ? {}
                                : { line: { line, colors: fillColors(line?.fill ?? "none").map(hexOf) } }),
                            ...(effects === undefined
                                ? {}
                                : {
                                      effects: {
                                          value: effects,
                                          hexes: {
                                              shadow: shadow ? hexOf(shadow.color) : null,
                                              glow: effects.glow ? hexOf(effects.glow.color) : null,
                                          },
                                      },
                                  }),
                            ...(scene3d === undefined || shape3d === undefined
                                ? {}
                                : {
                                      threeD: {
                                          value: threeDOf(scene3d, shape3d),
                                          // What the engine paints one with no color of its own in: its
                                          // depth in its face's, and its contour in a gray.
                                          hexes: {
                                              depth: depth && hexOf(depth),
                                              contour: shape3d?.contourColor ? hexOf(shape3d.contourColor) : "#4d4d4d",
                                          },
                                      },
                                  }),
                        });
                    });
            } catch {
                return [];
            }
            return shapes;
        },
    },
    editShapes: {
        handle({ edits }, worker): DocumentLayout {
            const { session, viewer } = worker;
            if (!session) throw new Error("engine worker: editShapes before open");
            const run = (edit: SelectionEdit) =>
                session.executeOnSelection(viewer, taggedSelectionEdit(edit, session.docType()));
            const give = ({ fill, line, effects, threeD }: Omit<ShapeEdit, "id">) => {
                if (fill) run({ family: "shape", kind: "setShapeFill", fill });
                if (line) run({ family: "shape", kind: "setShapeLine", line });
                if (effects) run({ family: "shape", kind: "setShapeEffects", effects });
                if (threeD) run({ family: "shape", kind: "setShape3d", ...threeD });
            };
            const given = new Map(edits.map(({ id, ...parts }) => [id, parts]));
            const picked = pickedShapes(session.selection());
            // The same for all is one edit of the selection.
            const alike =
                picked.every((id) => given.has(id)) &&
                new Set([...given.values()].map((p) => JSON.stringify(p))).size === 1;
            session.beginUndoGroup();
            try {
                if (alike) give(edits[0]!);
                else eachSelectedShape(session, viewer, (id) => give(given.get(id) ?? {}));
            } finally {
                session.endUndoGroup();
            }
            return worker.committed(session);
        },
    },
    undoGroup: {
        // Not an edit: those made while it is open undo as one.
        handle({ open }, { session }): void {
            if (open) session?.beginUndoGroup();
            else session?.endUndoGroup();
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
    stageImage: {
        // Not an edit yet: the engine holds the image for the next one, which
        // the host sends naming it.
        handle(request, { session }): StagedImage {
            if (!session) throw new Error("engine worker: stageImage before open");
            return session.stageImage(new Uint8Array(request.bytes), request.contentType);
        },
    },
    pageBox: {
        // A pure read, lenient as `slideId` is.
        handle(request, { session }): Rect | null {
            try {
                const id = session?.portable.model.root.pageIdByIndex(request.index);
                const page = id === undefined ? undefined : session?.portable.model.page(id).dump();
                return page ? (page.cropBox ?? page.mediaBox) : null;
            } catch {
                return null;
            }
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

/** What the selection's shapes agree on, or undefined where they have none of it. */
function valueOf<T>(consensus: "absent" | "mixed" | { value: T }): T | undefined {
    return typeof consensus === "object" ? consensus.value : undefined;
}

/** The colors of `fill`, in the order {@link ShownFill}'s `colors` resolves them. */
function fillColors(fill: PaintFill): PaintColor[] {
    if (typeof fill !== "object") return [];
    if ("solid" in fill) return [fill.solid];
    if ("gradient" in fill) return fill.gradient.stops.map((stop) => stop.color);
    if ("pattern" in fill) return [fill.pattern.foreground, fill.pattern.background];
    return [];
}
