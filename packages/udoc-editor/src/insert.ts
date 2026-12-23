// What goes on a page or a slide, placed by a pointer gesture the canvas carries
// out: Shapes — a PDF's four as page objects, from its Page and Object tabs, the
// gallery's on a deck's slides, from its Slide and Shape tabs, and over an image's
// pages, from its Image and Shape tabs — and Text Box beside them, on a PDF's page
// a page object; and Image on a slide deck, a PDF's page or at a caret in a word
// document's text, asked for and inserted at once, a deck's Insert Table on its
// slide, a word document's page and column breaks, and its pages' headers and
// footers. A shape paints with what
// was last specified (`PaintMemory`), else its document's default: a deck's
// theme, or docMentis's colors on a PDF or an image.
import {
    ICON_DELETE,
    ICON_SUBTOOL_ARROW,
    ICON_SUBTOOL_ELLIPSE,
    ICON_SUBTOOL_LINE,
    ICON_SUBTOOL_RECTANGLE,
    ICON_SUBTOOL_TEXTBOX,
    SHAPE_STROKE_WIDTH,
    allowsEdit,
    allowsTextEdit,
    applyPoint,
    commandContext,
    pageViewportAffine,
    segmentsFor,
    showsPageless,
    subscribeSelector,
} from "@docmentis/udoc-ui/internal";
import type {
    CommandContext,
    CommandDef,
    EnabledWhen,
    MenuItem,
    PickerOption,
    ShapeKind,
    ShapePoint,
} from "@docmentis/udoc-ui/internal";
import type { OverlayItem, OverlaySource, PageRect, PageView } from "@docmentis/udoc-ui";
import type {
    StagedImage,
    Affine,
    GraphicsObject,
    Rect,
    ShapePreview,
    SectionHeaderFooterKind,
    SectionProperties,
    SectionStart,
    Size,
    TextBreakKind,
    UDocSelection,
    UDocSelectionProperties,
} from "@docmentis/udoc-wasm";
import { DOCMENTIS_FILL, DOCMENTIS_LINE } from "./docmentis-theme.js";
import type { EditHost } from "./edit-client.js";
import { EditCommand } from "./edit-command.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import {
    ICON_BORDER_BOTTOM,
    ICON_BORDER_TOP,
    ICON_INSERT_BREAK,
    ICON_INSERT_IMAGE,
    ICON_LINK,
    ICON_NUMBER_FORMAT,
    ICON_REJECT_REVISIONS,
    ICON_SHAPES,
    ICON_SUPERSCRIPT,
} from "./icons.js";
import { editAction } from "./menu-action.js";
import { markupPreview, placeMarkup, placeMarkupTextBox } from "./image.js";
import { newTableIds, slideTable } from "./markup.js";
import { galleryShape, PREVIEW_NODE_ID, PREVIEW_STORY_ID, SHAPE_GALLERY } from "./shape-gallery.js";
import type { GalleryShape } from "./shape-gallery.js";
import { specifiedPaint, specifiedPortablePaint } from "./paint.js";
import type { PaintMemory } from "./paint.js";
import { slidePicture, slideShape, slideShapeColors, slideTextBox } from "./slide-shape.js";
import type { SlideShapePaint } from "./slide-shape.js";
import { editState, editStateOf } from "./state.js";
import type { EditState } from "./state.js";
import type { TableSize } from "./table-picker.js";

/** A large insert index that clamps to "on top" in the engine. */
const APPEND_INDEX = 0x7fff_ffff;

/** The shapes a PDF's Page tab places, as the shell carries their place tools. */
const PORTABLE_SHAPES: ReadonlySet<string> = new Set<ShapeKind>(["rectangle", "ellipse", "line", "arrow"]);

/** The tool Text Box arms, on a slide, an image or a PDF's page. */
const TEXT_BOX_TOOL = "textBox";

/** The standard font a PDF's text box is set in, and its size in points. */
const TEXT_BOX_FONT = "helvetica";
const TEXT_BOX_SIZE = 12;

/**
 * What a text box holds until it is typed over, selected so the first key
 * replaces it. One left untyped should still show, to be found and deleted: a
 * slide's or an image's has no fill or outline to show by, and the engine sets no
 * caret in a PDF's text object with nothing in it. ASCII, which the standard font's encoding
 * holds byte for byte; the same in every language, as that font has no glyphs for
 * most others.
 */
const TEXT_BOX_PLACEHOLDER = "Text";

/** Shapes offered by a PDF's Page tab's shape picker (`insertShape`). */
const SHAPE_OPTIONS: readonly PickerOption<MessageKey>[] = (
    [
        ["rectangle", ICON_SUBTOOL_RECTANGLE, "shape.rectangle"],
        ["ellipse", ICON_SUBTOOL_ELLIPSE, "shape.ellipse"],
        ["line", ICON_SUBTOOL_LINE, "shape.line"],
        ["arrow", ICON_SUBTOOL_ARROW, "shape.arrow"],
    ] as const satisfies ReadonlyArray<readonly [ShapeKind, string, MessageKey]>
).map(([shape, icon, label]) => ({ tool: { kind: "extension", tool: shape }, icon, label }));

/**
 * The model `GraphicsObject` for `shape` spanning the drag from `p0` to `p1`
 * (page-local document points), ready to drop into an `InsertObjects` command's
 * `objects`. The object carries **no `id`** — the `InsertObjects` command mints
 * one on insert, so the host never allocates ids. Rectangle and ellipse use the
 * box of the two points; line and arrow run `p0 → p1`, so the direction is
 * preserved. Filled shapes (rectangle / ellipse) get a fill and a stroke; open
 * shapes (line / arrow) are stroke only. Each paints with what was last specified
 * for it, else docMentis's colors at full opacity.
 */
function shapeObject(memory: PaintMemory, shape: ShapeKind, p0: ShapePoint, p1: ShapePoint): unknown {
    const filled = shape === "rectangle" || shape === "ellipse";
    const fill = specifiedPortablePaint(memory, "fill", DOCMENTIS_FILL);
    const stroke = specifiedPortablePaint(memory, "stroke", DOCMENTIS_LINE);
    const object = {
        transform: { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 0, translateY: 0 },
        clips: [],
        optionalContent: [],
        content: {
            path: {
                path: { segments: segmentsFor(shape, p0, p1) },
                windingRule: "nonZero",
                nonstrokingStyle: { brush: { solid: fill.color }, alpha: fill.alpha, overprint: false },
                strokingStyle: {
                    brush: { solid: stroke.color },
                    alpha: stroke.alpha,
                    overprint: false,
                    line: {
                        width: SHAPE_STROKE_WIDTH,
                        lineCap: "butt",
                        lineJoin: "miter",
                        miterLimit: 10.0,
                        dashArray: null,
                        dashOffset: 0.0,
                    },
                },
                fill: filled,
                stroke: true,
                renderStyle: {
                    blendMode: "normal",
                    alphaIsShape: false,
                    overprintMode: "default",
                    renderingIntent: "relativeColorimetric",
                },
                softMask: null,
            },
        },
    };
    return object;
}

/** What {@link shapeObject} draws from `p0` to `p1`, as the sketch layer shows it. */
function shapeObjectPreview(memory: PaintMemory, shape: ShapeKind, p0: ShapePoint, p1: ShapePoint): ShapePreview {
    const filled = shape === "rectangle" || shape === "ellipse";
    const fill = specifiedPortablePaint(memory, "fill", DOCMENTIS_FILL);
    const stroke = specifiedPortablePaint(memory, "stroke", DOCMENTIS_LINE);
    return {
        paths: [
            {
                segments: segmentsFor(shape, p0, p1),
                fill: filled ? { color: fill.color, opacity: fill.alpha } : null,
                stroke: {
                    paint: { color: stroke.color, opacity: stroke.alpha },
                    style: {
                        width: SHAPE_STROKE_WIDTH,
                        lineCap: "butt",
                        lineJoin: "miter",
                        miterLimit: 10,
                        dashArray: null,
                        dashOffset: 0,
                    },
                },
            },
        ],
    };
}

/** A quarter turn's cosine and sine, by quarter turns clockwise. */
const QUARTER_TURNS: readonly (readonly [number, number])[] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
];

/**
 * The model `GraphicsObject` for a new text box: one show op of
 * {@link TEXT_BOX_PLACEHOLDER}, its first line's baseline a font size below `at`
 * (page-local document points), its baseline running along `(cos, sin)`. Under
 * its minted `id`, so the placeholder can be selected straight after the insert.
 */
function textBoxObject(id: string, font: string, at: ShapePoint, cos: number, sin: number): unknown {
    return {
        id,
        transform: { scaleX: cos, skewY: sin, skewX: -sin, scaleY: cos, translateX: at.x, translateY: at.y },
        clips: [],
        optionalContent: [],
        content: {
            text: {
                runs: [
                    {
                        regular: {
                            textStyle: {
                                font,
                                fontSize: TEXT_BOX_SIZE,
                                charSpacing: 0,
                                wordSpacing: 0,
                                horizontalScaling: 100,
                                leading: 0,
                                rise: 0,
                                renderMode: "fill",
                                knockout: true,
                            },
                            nonstrokingStyle: {
                                brush: { solid: { components: [0], colorSpace: "deviceGray" } },
                                alpha: 1,
                                overprint: false,
                            },
                            strokingStyle: {
                                brush: { solid: { components: [0], colorSpace: "deviceGray" } },
                                alpha: 1,
                                overprint: false,
                                line: {
                                    width: 1,
                                    lineCap: "butt",
                                    lineJoin: "miter",
                                    miterLimit: 10,
                                    dashArray: null,
                                    dashOffset: 0,
                                },
                            },
                            renderStyle: {
                                blendMode: "normal",
                                alphaIsShape: false,
                                overprintMode: "default",
                                renderingIntent: "relativeColorimetric",
                            },
                            softMask: null,
                            chunks: [{ text: [...TEXT_BOX_PLACEHOLDER].map((char) => char.charCodeAt(0)) }],
                            textMatrix: {
                                scaleX: 1,
                                skewY: 0,
                                skewX: 0,
                                scaleY: 1,
                                translateX: 0,
                                translateY: TEXT_BOX_SIZE,
                            },
                            markedContent: null,
                        },
                    },
                ],
            },
        },
    };
}

/** Each shell's text box font, and the open document it was minted for. */
const textBoxFonts = new WeakMap<EditHost, { generation: number; id: string }>();

/**
 * The font list's id for {@link TEXT_BOX_FONT}, added under an id minted once per
 * document — an undo step of its own the first time, and again after that step is
 * undone. Its own, not a Helvetica the document holds: the engine composes text
 * only in a font it has loaded, and that one may be on a page it hasn't. Null with
 * no ids to mint.
 */
async function textBoxFont(host: EditHost): Promise<string | null> {
    const generation = host.store.getState().docGeneration;
    const known = textBoxFonts.get(host);
    const id = known?.generation === generation ? known.id : await host.client.mintId();
    if (id === null) return null;
    textBoxFonts.set(host, { generation, id });
    await host.commit(() => host.client.execute({ portable: { insertStandardFont: { id, font: TEXT_BOX_FONT } } }));
    return id;
}

/**
 * Put a text box on page `page` — `pageId` — on top of the page, flowing in the
 * box from `p0` to `p1`, with its placeholder selected to be typed over. A page
 * shown turned has the text turned back, so it reads upright on screen, from the
 * box's top left there. Its insert and its frame are two undo steps: the engine
 * takes a frame only on a box already on the page.
 */
async function placeTextBox(
    host: EditHost,
    page: number,
    pageId: string,
    p0: ShapePoint,
    p1: ShapePoint,
): Promise<void> {
    const [font, id] = await Promise.all([textBoxFont(host), host.client.mintId()]);
    if (font === null || id === null) return;
    const [cos, sin] = QUARTER_TURNS[(4 - (host.pageView(page)?.view.rotation ?? 0)) % 4]!;
    // The box in the text's own axes, which a frame is given in: x along its
    // baseline, y down its lines.
    const xs = [p0, p1].map((p) => p.x * cos + p.y * sin);
    const ys = [p0, p1].map((p) => p.y * cos - p.x * sin);
    const frame = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    const at = { x: frame.x0 * cos - frame.y0 * sin, y: frame.x0 * sin + frame.y0 * cos };
    const start = { object: id, run: 0, offset: 0 };
    await host.commit(() =>
        host.client.execute(EditCommand.insertObjects(pageId, [textBoxObject(id, font, at, cos, sin)])),
    );
    await host.commit(() => host.client.execute(EditCommand.resizeTextBox(pageId, start, frame)));
    const end = { ...start, offset: TEXT_BOX_PLACEHOLDER.length };
    host.client.setSelection({ portable: { objectText: { page: pageId, anchor: start, focus: end } } });
}

/** What a place `tool` drags out: a line or a box of a gallery shape, a PDF
 *  shape's own, or a text box's rectangle, which is its sketch too. */
export function placedShape(tool: string): ShapeKind | null {
    if (tool === TEXT_BOX_TOOL) return "rectangle";
    const shape = galleryShape(tool);
    if (shape) return shape.line ? "line" : "rectangle";
    return PORTABLE_SHAPES.has(tool) ? (tool as ShapeKind) : null;
}

/**
 * What placing `tool` from `p0` to `p1` on page `page` would draw, while it is
 * dragged out: a PDF's shape as it is drawn here, or the node a gallery shape
 * places, as the engine would paint it. Null, at once, for a text box, which has
 * nothing to show by, and for a tool not the document's.
 */
export function placePreview(
    host: EditHost,
    memory: PaintMemory,
    tool: string,
    page: number,
    p0: ShapePoint,
    p1: ShapePoint,
): Promise<ShapePreview | null> | null {
    const state = host.store.getState();
    if (state.status !== "ready" || tool === TEXT_BOX_TOOL) return null;
    if (state.docType === "portable") {
        return PORTABLE_SHAPES.has(tool)
            ? Promise.resolve(shapeObjectPreview(memory, tool as ShapeKind, p0, p1))
            : null;
    }
    const shape = galleryShape(tool);
    if (!shape) return null;
    if (state.docType === "image") return markupPreview(host, memory, shape, page, p0, p1);
    if (state.docType !== "presentation") return null;
    const node = slideShape(PREVIEW_NODE_ID, PREVIEW_STORY_ID, shape, p0, p1, slidePaint(memory, shape));
    return host.edit.shapePreview(page, node);
}

/** What was last specified for a new `shape` on a slide, over its style: a scheme
 *  color stays one, as a deck has a theme to resolve it. */
function slidePaint(memory: PaintMemory, shape: GalleryShape): SlideShapePaint {
    const colors = slideShapeColors(shape);
    return {
        fill: specifiedPaint(memory, "fill", true, colors.fill),
        line: specifiedPaint(memory, "stroke", true, colors.line),
    };
}

/** Place `tool` on page `page`, spanning the page-local points `p0 → p1`, on
 *  top of the page: on a PDF, a shape as a page object — the engine mints its
 *  id and selects it — or a text box with its text selected; on a deck, a gallery
 *  shape or a text box on the slide, and on an image, either drawn over it. A no-op
 *  for a page with no id (no document, or none of these), or a tool not the
 *  document's. */
export async function place(
    host: EditHost,
    memory: PaintMemory,
    tool: string,
    page: number,
    p0: ShapePoint,
    p1: ShapePoint,
): Promise<void> {
    const state = host.store.getState();
    if (state.status !== "ready") return;
    if (state.docType === "portable") {
        if (tool !== TEXT_BOX_TOOL && !PORTABLE_SHAPES.has(tool)) return;
        const pageId = await host.client.portable.pageIdByIndex(page);
        if (pageId === undefined) return;
        if (tool === TEXT_BOX_TOOL) return placeTextBox(host, page, pageId, p0, p1);
        const object = shapeObject(memory, tool as ShapeKind, p0, p1);
        // The page selection's edit, on the page drawn on.
        host.client.setSelection({ portable: { pages: { ids: [pageId] } } });
        await host.commit(() =>
            host.client.executeOnSelection({
                family: "page",
                kind: "insertObjects",
                objects: [object as GraphicsObject],
            }),
        );
        return;
    }
    if (tool === TEXT_BOX_TOOL) {
        if (state.docType === "presentation") return placeSlideTextBox(host, page, p0, p1);
        if (state.docType === "image") return placeMarkupTextBox(host, TEXT_BOX_PLACEHOLDER, page, p0, p1);
        return;
    }
    const shape = galleryShape(tool);
    if (!shape) return;
    if (state.docType === "image") return placeMarkup(host, memory, shape, page, p0, p1);
    if (state.docType === "presentation") return placeSlideShape(host, memory, shape, page, p0, p1);
}

/**
 * Put `shape` on the deck's slide `page` from `p0` to `p1` — the slide's own
 * points — on top of the slide, and select it. One committing edit. A no-op
 * past the last slide.
 */
async function placeSlideShape(
    host: EditHost,
    memory: PaintMemory,
    shape: GalleryShape,
    page: number,
    p0: ShapePoint,
    p1: ShapePoint,
): Promise<void> {
    const [slide, id, story] = await Promise.all([host.edit.slideId(page), host.client.mintId(), host.client.mintId()]);
    if (!slide || !id || !story) return;
    const container = { slide };
    const node = slideShape(id, story, shape, p0, p1, slidePaint(memory, shape));
    await host.commit(() =>
        host.client.execute({
            presentation: {
                editShape: {
                    container,
                    command: { insertShapes: { parent: null, index: APPEND_INDEX, nodes: [node] } },
                },
            },
        }),
    );
    host.client.setSelection({ presentation: { shapes: { container, selection: { shapes: [id] } } } });
}

/**
 * Put a text box on the deck's slide `page` from `p0` to `p1` — the slide's own
 * points — on top of the slide, with its text selected to be typed over. One
 * committing edit. A no-op past the last slide.
 */
async function placeSlideTextBox(host: EditHost, page: number, p0: ShapePoint, p1: ShapePoint): Promise<void> {
    const [slide, id, story] = await Promise.all([host.edit.slideId(page), host.client.mintId(), host.client.mintId()]);
    if (!slide || !id || !story) return;
    const container = { slide };
    const node = slideTextBox(id, story, TEXT_BOX_PLACEHOLDER, p0, p1);
    await host.commit(() =>
        host.client.execute({
            presentation: {
                editShape: {
                    container,
                    command: { insertShapes: { parent: null, index: APPEND_INDEX, nodes: [node] } },
                },
            },
        }),
    );
    const range = { story, anchor: { offset: 0 }, focus: { offset: TEXT_BOX_PLACEHOLDER.length } };
    host.client.setSelection({
        presentation: { shapes: { container, selection: { shapeText: [id, { range }] } } },
    });
}

/**
 * Put a `size` table on the deck's current slide, centred, with the caret in its
 * first cell — Insert Table. One committing edit. A no-op past the last slide.
 */
export async function placeSlideTable(host: EditHost, size: TableSize): Promise<void> {
    const page = host.store.getState().pageIndex;
    const [slide, slideSize, ...ids] = await Promise.all([
        host.edit.slideId(page),
        host.client.pageDisplaySize(0, page),
        ...Array.from({ length: newTableIds(size) }, () => host.client.mintId()),
    ]);
    const minted = ids.filter((id) => id !== null);
    if (!slide || minted.length < ids.length) return;
    const { node, caret } = slideTable(() => minted.shift() ?? "", size, slideSize);
    const container = { slide };
    await host.commit(() =>
        host.client.execute({
            presentation: {
                editShape: {
                    container,
                    command: { insertShapes: { parent: null, index: APPEND_INDEX, nodes: [node] } },
                },
            },
        }),
    );
    host.client.setSelection({ presentation: { shapes: { container, selection: caret } } });
}

/**
 * What places an image's unit square — its top row along `y = 0`, in the page's
 * own Y-down points — `size` points large, scaled down to fit `box`, centred on
 * it, reading upright on a page shown turned `turns` quarter turns clockwise: its
 * width runs the way the screen's right is on the page, and its height the way
 * the screen's down is.
 */
function pictureTransform(box: Rect, size: Size, turns: number): Affine {
    const [cos, sin] = QUARTER_TURNS[(4 - turns) % 4]!;
    const width = box.x1 - box.x0;
    const height = box.y1 - box.y0;
    const [roomAcross, roomDown] = turns % 2 === 0 ? [width, height] : [height, width];
    const scale = Math.min(roomAcross / size.width, roomDown / size.height, 1);
    const across = size.width * scale;
    const down = size.height * scale;
    const centerX = box.x0 + width / 2;
    const centerY = box.y0 + height / 2;
    return {
        scaleX: across * cos,
        skewY: across * sin,
        skewX: -down * sin,
        scaleY: down * cos,
        translateX: centerX - (across / 2) * cos + (down / 2) * sin,
        translateY: centerY - (across / 2) * sin - (down / 2) * cos,
    };
}

/** An image object showing the added `image` on a page whose box is `box`, shown
 *  turned `turns` quarter turns clockwise, as {@link pictureTransform} places it. */
function imageObject(image: StagedImage, box: Rect, turns: number): GraphicsObject {
    return {
        transform: pictureTransform(box, image.size, turns),
        clips: [],
        markedContent: null,
        content: {
            image: {
                image: image.id,
                nonstrokingStyle: {
                    brush: { solid: { components: [0], colorSpace: "deviceGray" } },
                    alpha: 1,
                    overprint: false,
                },
                renderStyle: {
                    blendMode: "normal",
                    alphaIsShape: false,
                    overprintMode: "default",
                    renderingIntent: "relativeColorimetric",
                },
                softMask: null,
            },
        },
    };
}

/**
 * Insert the image file `bytes` as a picture on the current slide or page, at its
 * own size, scaled down to fit and centred, then selected: one committing edit,
 * which brings the image in. A page shown turned has the picture turned back, so
 * it reads upright. In a word document it goes in at the caret, in the line,
 * scaled down to fit the text it's in, with the caret after it. A no-op with no
 * deck, PDF or word document open.
 */
export async function insertImage(host: EditHost, bytes: Uint8Array, contentType: string): Promise<void> {
    const state = host.store.getState();
    if (state.status !== "ready") return;
    const page = state.pageIndex;
    if (state.docType === "wordprocessing") {
        await host.commit(async () => {
            const image = await host.edit.stageImage(bytes, contentType);
            return host.client.executeOnSelection({ kind: "insertPicture", image: image.id });
        });
        return;
    }
    if (state.docType === "presentation") {
        const [slide, size, id] = await Promise.all([
            host.edit.slideId(page),
            host.client.pageDisplaySize(0, page),
            host.client.mintId(),
        ]);
        if (!slide || !id) return;
        const container = { slide };
        await host.commit(async () => {
            const image = await host.edit.stageImage(bytes, contentType);
            const nodes = [slidePicture(id, image, size)];
            return host.client.execute({
                presentation: {
                    editShape: { container, command: { insertShapes: { parent: null, index: APPEND_INDEX, nodes } } },
                },
            });
        });
        host.client.setSelection({ presentation: { shapes: { container, selection: { shapes: [id] } } } });
        return;
    }
    if (state.docType !== "portable") return;
    const [pageId, box] = await Promise.all([host.client.portable.pageIdByIndex(page), host.edit.pageBox(page)]);
    if (pageId === undefined || !box) return;
    const turns = host.pageView(page)?.view.rotation ?? 0;
    // The page selection's edit, which selects what it inserts.
    host.client.setSelection({ portable: { pages: { ids: [pageId] } } });
    await host.commit(async () => {
        const image = await host.edit.stageImage(bytes, contentType);
        return host.client.executeOnSelection({
            family: "page",
            kind: "insertObjects",
            objects: [imageObject(image, box, turns)],
        });
    });
}

/** Ask for an image file and {@link insertImage} it. The engine reads the
 *  file's size and format from its bytes; the browser's MIME type rides along,
 *  empty when it has none. */
export function pickImage(host: EditHost): void {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.addEventListener("change", () => {
        const file = input.files?.[0];
        if (!file) return;
        void file
            .arrayBuffer()
            .then((buffer) => insertImage(host, new Uint8Array(buffer), file.type))
            .catch((error: unknown) => console.error("udoc: inserting the image failed", error));
    });
    input.click();
}

/** Whether what goes on a deck's slide has one to go on: a slide shown, so not a
 *  notes page or the Slide Master view, nor a deck with no slides left. */
function onSlide(c: CommandContext): boolean {
    return c.ready && c.docType === "presentation" && c.presentationView === "normal" && c.pageCount > 0;
}

/** Whether what is drawn over an image has a page to go on: the current one, unless
 *  it's animated or a vector, and not while it's cropped. */
export function overImage(c: CommandContext): boolean {
    return c.ready && c.docType === "image" && editStateOf(c).pageTakesMarkup && editStateOf(c).cropping === null;
}

/** Whether a page or column break goes in at the selection: in a word
 *  document's body text, where a table does. */
const whenBreak: EnabledWhen = (c) => allowsEdit(c.selection, "insertBreak");

/** Put a break of `breakKind` at the caret in a word document's body, ending
 *  its paragraph there — Word's Page Break and Column Break. One undo step. */
export function insertBreak(host: EditHost, breakKind: TextBreakKind): Promise<void> {
    return host.commit(() => host.client.executeOnSelection({ kind: "insertBreak", breakKind }));
}

/** The break `e` inserts: Ctrl/Cmd+Enter a page break, and with Shift a column
 *  break, Word's keys. */
function breakKeyKind(e: KeyboardEvent): TextBreakKind | null {
    if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.altKey) return null;
    return e.shiftKey ? "column" : "page";
}

/** A key pressed in the shell: Word's break keys insert their break where one
 *  goes in. */
export function breakKeydown(host: EditHost, e: KeyboardEvent): void {
    const breakKind = breakKeyKind(e);
    if (e.defaultPrevented || breakKind === null) return;
    if (!whenBreak(commandContext(host.store.getState()))) return;
    e.preventDefault();
    void insertBreak(host, breakKind);
}

/** Whether a section break goes in at the selection: where a page break does. */
const whenSectionBreak: EnabledWhen = (c) => allowsEdit(c.selection, "createSectionBreak");

/** Put a section break at the caret in a word document's body, ending its
 *  paragraph there and its section with it, the next starting as `start`
 *  says — Word's Section Breaks. One undo step. */
export function insertSectionBreak(host: EditHost, start: SectionStart): Promise<void> {
    return host.commit(() => host.client.executeOnSelection({ kind: "createSectionBreak", start }));
}

/** A Breaks menu row inserting a section break starting as `start` says. */
function sectionBreakRow(start: SectionStart, label: MessageKey, separatorBefore = false): MenuItem<MessageKey> {
    return {
        action: editAction({ kind: "insertSectionBreak", start }),
        label,
        enabledWhen: whenSectionBreak,
        separatorBefore,
    };
}

/** The Breaks menu's rows, Word's: Page and Column, then its four section
 *  breaks. */
const BREAK_MENU: readonly MenuItem<MessageKey>[] = [
    {
        action: editAction({ kind: "insertBreak", breakKind: "page" }),
        label: "command.pageBreak",
        enabledWhen: whenBreak,
    },
    {
        action: editAction({ kind: "insertBreak", breakKind: "column" }),
        label: "command.columnBreak",
        enabledWhen: whenBreak,
    },
    sectionBreakRow("nextPage", "command.sectionBreakNextPage", true),
    sectionBreakRow("continuous", "command.sectionBreakContinuous"),
    sectionBreakRow("evenPage", "command.sectionBreakEvenPage"),
    sectionBreakRow("oddPage", "command.sectionBreakOddPage"),
];

/** The commands that put things on a page or a slide. Image asks for its file
 *  with `pickImage` — live on a deck's slides, which it inserts onto: not on
 *  its notes pages, where its Text Box and Shapes are grey too — and at a caret
 *  in a word document's text, where it goes in the line. A PDF's Text Box and
 *  Shapes place page objects, and its Image puts one on the current page.
 *  Breaks offers a word document's page, column and section breaks. */
export function insertCommands(pickImage: () => void): Readonly<Record<string, CommandDef<MessageKey>>> {
    return {
        insertImage: {
            id: "insertImage",
            label: "command.insertImage",
            icon: ICON_INSERT_IMAGE,
            group: "insert",
            run: { kind: "action", press: pickImage },
            enabledWhen: (c) => onSlide(c) || allowsEdit(c.selection, "insertPicture"),
        },
        insertBreak: {
            id: "insertBreak",
            label: "command.insertBreak",
            icon: ICON_INSERT_BREAK,
            group: "insert",
            run: { kind: "menu", menu: BREAK_MENU },
            enabledWhen: whenBreak,
        },
        insertPageImage: {
            id: "insertPageImage",
            label: "command.insertImage",
            icon: ICON_INSERT_IMAGE,
            group: "insert",
            run: { kind: "action", press: pickImage },
            enabledWhen: (c) => c.ready && c.docType === "portable",
        },
        insertTextBox: {
            id: "insertTextBox",
            label: "command.annotateTextBox",
            icon: ICON_SUBTOOL_TEXTBOX,
            group: "insert",
            run: { kind: "arm", tool: { kind: "extension", tool: TEXT_BOX_TOOL } },
            enabledWhen: (c) => (c.ready && c.docType === "portable") || onSlide(c) || overImage(c),
        },
        insertShape: {
            id: "insertShape",
            label: "command.insertShape",
            icon: ICON_SHAPES,
            group: "insert",
            run: { kind: "armPicker", options: SHAPE_OPTIONS },
            enabledWhen: (c) => c.ready && c.docType === "portable",
        },
        insertGalleryShape: {
            id: "insertGalleryShape",
            label: "command.insertShape",
            icon: ICON_SHAPES,
            group: "insert",
            run: { kind: "armGallery", sections: SHAPE_GALLERY },
            enabledWhen: (c) => onSlide(c) || overImage(c),
        },
    };
}

/** How far inside a page's top or bottom edge Header and Footer press, in
 *  points: in the margin whatever its size, as a double-click there is. */
const BAND_EDGE = 2;

/** Whether a word document shows a page whose header and footer can be edited:
 *  open, in edit mode's tabs. Its pageless view shows neither, which Header and
 *  Footer find when pressed. */
const whenPageBands: EnabledWhen = (c) => c.ready && c.docType === "wordprocessing";

/** Whether a word document's caret is in a header or a footer. */
const whenInHeaderFooter: EnabledWhen = (c) => c.ready && editStateOf(c).headerFooter !== null;

/** Whether a word document's caret is in a header, or in a footer, `band`. */
const whenIn =
    (band: "header" | "footer"): EnabledWhen =>
    (c) =>
        c.ready && editStateOf(c).headerFooter?.band === band;

/** Whether a page number goes in at the selection: wherever text is typed. */
const whenPageNumber: EnabledWhen = (c) => allowsTextEdit(c.selection, "insertSimpleField");

/** Edit the current page's header or footer, `band`, as a double-click in its
 *  top or bottom margin does — the one it shows, or one made where it shows
 *  none, which is an undo step — and type there. Word's Header and Footer. */
export function editPageBand(host: EditHost, band: "header" | "footer"): void {
    const state = host.store.getState();
    if (showsPageless(state)) return;
    const shown = host.pageView(state.pageIndex);
    if (!shown) return;
    const { view, scale } = shown;
    const turned = view.rotation % 2 === 1;
    const width = (turned ? view.height : view.width) / scale;
    const height = (turned ? view.width : view.height) / scale;
    const y = band === "header" ? BAND_EDGE : height - BAND_EDGE;
    const at = applyPoint(pageViewportAffine(view, scale), width / 2, y);
    host.client.selectText(at, at, { granularity: "word" });
    host.focusClipboardSink();
}

/** Leave the header or footer the caret is in for the body, where the caret
 *  was before it went in — Word's Close Header and Footer, and Escape. */
export function closeHeaderFooter(host: EditHost): void {
    const { bodySelection } = editState(host.store.getState());
    host.client.setSelection(bodySelection ?? { wordprocessing: "none" });
    host.focusClipboardSink();
}

/** The overlay a word document's body is dimmed under, and its header and
 *  footer marked on, while the caret is in a header or footer. */
const HEADER_FOOTER_OVERLAY = "udoc:header-footer";

/** The boxes the engine reads a page's body, header and footer in, page-local
 *  — null where the page paints none; the section whose header and footer it
 *  paints and the slot it takes there; how many sections the document has;
 *  and that section's properties, which name the bands it has of its own. */
interface PageBands {
    body: PageRect | null;
    header: PageRect | null;
    footer: PageRect | null;
    slot: [number, SectionHeaderFooterKind] | null;
    sections: number;
    section: SectionProperties | null;
}

/** What a page's `band` is tagged, as Word tags it: by the slot it fills of
 *  its section — First Page, Even Page, and Odd Page where the document has
 *  `evenAndOdd` headers, plain Header or Footer otherwise — with the section's
 *  number where the document has more than one. */
function bandTag(
    i18n: I18n,
    band: "header" | "footer",
    [section, kind]: [number, SectionHeaderFooterKind],
    evenAndOdd: boolean,
    sections: number,
): string {
    const header = band === "header";
    const name =
        kind === "first"
            ? i18n.t(header ? "bandTag.firstPageHeader" : "bandTag.firstPageFooter")
            : kind === "even"
              ? i18n.t(header ? "bandTag.evenPageHeader" : "bandTag.evenPageFooter")
              : evenAndOdd
                ? i18n.t(header ? "bandTag.oddPageHeader" : "bandTag.oddPageFooter")
                : i18n.t(header ? "command.insertHeader" : "command.insertFooter");
    return sections > 1 ? i18n.t("bandTag.section", { band: name, section: String(section + 1) }) : name;
}

/** Whether a page's `band` is the section above's, Word's Same as Previous:
 *  its section, past the first, names none of its own in the slot it fills. */
function sameAsPrevious(
    band: "header" | "footer",
    [section, kind]: [number, SectionHeaderFooterKind],
    properties: SectionProperties | null,
): boolean {
    if (section === 0 || properties === null) return false;
    return !(band === "header" ? properties.headers : properties.footers).some((held) => held.kind === kind);
}

/** Show each shown page as Word does while `host`'s caret is in a header or
 *  footer: its body dimmed, a white wash over the box the engine reads it in,
 *  so the header and footer stand out at full strength, and a solid line
 *  across the page at the body's top where it paints a header and at its
 *  bottom where it paints a footer, each tagged in the middle of the page,
 *  the header's under its line and the footer's over it, by the slot
 *  it fills ({@link bandTag}), and in the middle of the right margin Same as
 *  Previous where it is the section above's.
 *  Under the selection, taking no press. Read for each shown page while the
 *  caret is in one, kept by plane and page, and read again when the document
 *  or its fonts change, as a header growing pushes the body down. None on the
 *  pageless view, which shows no header or footer. Returns the teardown. */
export function mountHeaderFooterView(host: EditHost, i18n: I18n): () => void {
    const { client, store } = host;
    let views: readonly PageView[] = [];
    let read = new Map<string, PageBands | null>();
    let generation = 0;

    const shown = (): boolean => {
        const state = store.getState();
        return editState(state).headerFooter !== null && !showsPageless(state);
    };

    const source: OverlaySource = ({ views, scale }) => {
        if (!shown()) return [];
        const plane = store.getState().currentPlane;
        const out: OverlayItem[] = [];
        for (const view of views) {
            const bands = read.get(`${plane}:${view.index}`);
            if (!bands) continue;
            const at = pageViewportAffine(view, scale);
            const place = (x: number, y: number) => applyPoint(at, x, y);
            if (bands.body) out.push(bodyDim(view.index, place, bands.body));
            // The page's own width, as it's laid out, whatever turn it's shown at.
            const width = (view.rotation % 2 === 1 ? view.height : view.width) / scale;
            const turn = view.rotation * 90;
            // Each line at the body's edge, where the dimmed body begins; on a
            // blank page, which has no body, at the band's own.
            const { body, header, footer, slot } = bands;
            const marks = (band: "header" | "footer", box: PageRect, y: number): OverlayItem[] => {
                const label = slot
                    ? bandTag(i18n, band, slot, evenAndOdd(), bands.sections)
                    : i18n.t(band === "header" ? "command.insertHeader" : "command.insertFooter");
                const tags = [{ key: "", x: width / 2, label }];
                if (slot && sameAsPrevious(band, slot, bands.section)) {
                    tags.push({ key: "-same", x: (box.x1 + width) / 2, label: i18n.t("bandTag.sameAsPrevious") });
                }
                return bandMarks(band, view.index, place, turn, width * scale, y, tags);
            };
            if (header) out.push(...marks("header", header, body?.y0 ?? header.y1));
            if (footer) out.push(...marks("footer", footer, body?.y1 ?? footer.y0));
        }
        return out;
    };

    /** Whether the document has different odd and even headers, as the
     *  caret's properties read it. */
    function evenAndOdd(): boolean {
        const properties = editState(store.getState()).selectionProperties;
        return (properties && "wordprocessing" in properties && properties.wordprocessing.evenAndOddHeaders) || false;
    }

    /** The wash over page `index`'s body `box`, its corners `place`d in the
     *  viewport. */
    function bodyDim(
        index: number,
        place: (x: number, y: number) => { x: number; y: number },
        box: PageRect,
    ): OverlayItem {
        const a = place(box.x0, box.y0);
        const b = place(box.x1, box.y1);
        const [width, height] = [Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
        return {
            key: `dim:${index}`,
            x: Math.min(a.x, b.x),
            y: Math.min(a.y, b.y),
            create: () => {
                const el = document.createElement("div");
                el.className = "udoc-body-dim";
                el.setAttribute("aria-hidden", "true");
                return el;
            },
            update: (el) => {
                el.style.width = `${width}px`;
                el.style.height = `${height}px`;
            },
        };
    }

    /** `band`'s line across page `index` at page-local `y`, `length` px long,
     *  and its `tags` on it, each centered at its page-local `x`, each
     *  `place`d in the viewport and turned `turn` degrees with the page. */
    function bandMarks(
        band: "header" | "footer",
        index: number,
        place: (x: number, y: number) => { x: number; y: number },
        turn: number,
        length: number,
        y: number,
        tags: readonly { key: string; x: number; label: string }[],
    ): OverlayItem[] {
        const start = place(0, y);
        return [
            {
                key: `${band}:${index}`,
                x: start.x,
                y: start.y,
                create: () => {
                    const el = document.createElement("div");
                    el.className = "udoc-band-line";
                    el.setAttribute("aria-hidden", "true");
                    return el;
                },
                update: (el) => {
                    el.style.width = `${length}px`;
                    el.style.transform = `rotate(${turn}deg)`;
                },
            },
            ...tags.map(({ key, x, label }): OverlayItem => {
                const tag = place(x, y);
                return {
                    key: `${band}-tag${key}:${index}`,
                    x: tag.x,
                    y: tag.y,
                    create: () => {
                        const el = document.createElement("div");
                        el.className = `udoc-band-tag udoc-band-tag--${band}`;
                        el.setAttribute("aria-hidden", "true");
                        return el;
                    },
                    update: (el) => {
                        el.textContent = label;
                        // Centered on `x`; the footer's tag stands over its line.
                        el.style.transform = `rotate(${turn}deg) translate(-50%, ${band === "footer" ? "-100%" : "0"})`;
                    },
                };
            }),
        ];
    }

    function draw(): void {
        host.setOverlay(HEADER_FOOTER_OVERLAY, source);
    }

    function ask(): void {
        if (!shown()) return;
        const plane = store.getState().currentPlane;
        const { wordprocessing } = client;
        for (const { index } of views) {
            const key = `${plane}:${index}`;
            if (read.has(key)) continue;
            read.set(key, null);
            const asked = generation;
            void Promise.all([
                wordprocessing.bodyBox(plane, index),
                wordprocessing.headerBox(plane, index),
                wordprocessing.footerBox(plane, index),
                wordprocessing.pageSlot(plane, index),
                wordprocessing.sectionCount(),
            ])
                .then(async ([body, header, footer, slot, sections]) => {
                    const section = slot ? await wordprocessing.sectionProperties(slot[0]) : null;
                    return { body, header, footer, slot, sections, section };
                })
                .then((bands) => {
                    if (asked !== generation) return;
                    read.set(key, bands);
                    draw();
                });
        }
    }

    // A change can move every page's body and bands: the pages shown are read
    // again, keeping what they showed until the new land.
    function readAgain(): void {
        const before = read;
        generation += 1;
        read = new Map();
        ask();
        for (const [key, bands] of before) if (read.has(key) && read.get(key) === null) read.set(key, bands);
    }

    const unsubs = [
        client.onPageViews((frame) => {
            views = frame.views;
            ask();
        }),
        client.onDocumentChanged(readAgain),
        client.onFontsRefreshed(readAgain),
        subscribeSelector(
            store,
            (s) => s.docGeneration,
            () => {
                generation += 1;
                read = new Map();
            },
        ),
        // In or out of a header or footer, or the view made pageless or not.
        subscribeSelector(store, shown, () => {
            ask();
            draw();
        }),
        // Different odd and even pages turned on or off names the odd pages'.
        subscribeSelector(store, evenAndOdd, draw),
    ];
    draw();

    return () => {
        for (const unsub of unsubs) unsub();
        host.removeOverlay(HEADER_FOOTER_OVERLAY);
    };
}

/** What edit mode keeps of `selection`, the engine's, with its `properties`:
 *  the header or footer of a word document it is in, linked to the section
 *  above's where its section, which `properties` read, names it not, and none
 *  for a footnote's or an endnote's; and the body selection to go back to,
 *  which a selection in the body replaces. */
export function headerFooterState(
    selection: UDocSelection | null,
    properties: UDocSelectionProperties | null,
): Pick<EditState, "headerFooter"> & Partial<Pick<EditState, "bodySelection">> {
    if (selection === null || !("wordprocessing" in selection) || selection.wordprocessing === "none") {
        return { headerFooter: null };
    }
    const word = selection.wordprocessing;
    if ("bodyText" in word) return { headerFooter: null, bodySelection: selection };
    if ("footnoteText" in word || "endnoteText" in word) return { headerFooter: null };
    const section = properties && "wordprocessing" in properties ? properties.wordprocessing.section : undefined;
    if ("headerText" in word) {
        const own = section?.headers.some((held) => held.id === word.headerText.header) ?? true;
        return { headerFooter: { band: "header", linked: !own } };
    }
    const own = section?.footers.some((held) => held.id === word.footerText.footer) ?? true;
    return { headerFooter: { band: "footer", linked: !own } };
}

/** Put a page number at the caret: a page field, which each page shows its
 *  own number in — Word's Page Number. One undo step. */
export function insertPageNumber(host: EditHost): Promise<void> {
    return host.commit(() =>
        host.client.executeOnSelection({ family: "text", kind: "insertSimpleField", field: "page" }),
    );
}

/** Empty the header or footer the caret is in — Word's Remove Header and
 *  Remove Footer. One undo step. */
export function removeHeaderFooter(host: EditHost): Promise<void> {
    return host.commit(() => host.client.executeOnSelection({ kind: "removeHeaderFooter" }));
}

/** Link the header or footer the caret is in to the section above's, or
 *  unlink it, a copy of what it showed — Word's Link to Previous. One undo
 *  step. */
export function setLinkToPrevious(host: EditHost, linked: boolean): Promise<void> {
    return host.commit(() => host.client.executeOnSelection({ family: "section", kind: "setLinkToPrevious", linked }));
}

/** Put a footnote or an endnote at the caret in a word document's body, with
 *  the caret in the note, past its number and a space — Word's Insert
 *  Footnote and Insert Endnote. One undo step. */
export function insertNote(host: EditHost, kind: "createFootnote" | "createEndnote"): Promise<void> {
    return host.commit(() => host.client.executeOnSelection({ kind }));
}

/** A word document's Footnote and Endnote, over `host` once edit mode is
 *  mounted: live where a comment goes, the body's text and a table cell's. */
export function noteCommands(host: () => EditHost | null): Readonly<Record<string, CommandDef<MessageKey>>> {
    const command = (
        id: "insertFootnote" | "insertEndnote",
        kind: "createFootnote" | "createEndnote",
    ): CommandDef<MessageKey> => ({
        id,
        label: `command.${id}`,
        icon: ICON_SUPERSCRIPT,
        group: "insert",
        run: {
            kind: "action",
            press: () => {
                const mounted = host();
                if (mounted) void insertNote(mounted, kind);
            },
        },
        enabledWhen: (c) => allowsEdit(c.selection, kind),
    });
    return {
        insertFootnote: command("insertFootnote", "createFootnote"),
        insertEndnote: command("insertEndnote", "createEndnote"),
    };
}

/** A key pressed in the shell: Escape leaves the header or footer the caret is
 *  in for the body, as Word's does. */
export function headerFooterKeydown(host: EditHost, e: KeyboardEvent): void {
    if (e.defaultPrevented || e.key !== "Escape" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (editState(host.store.getState()).headerFooter === null) return;
    e.preventDefault();
    closeHeaderFooter(host);
}

/** A word document's Header, Footer and Page Number, over `host` once edit
 *  mode is mounted; and Remove Header or Remove Footer, Link to Previous and
 *  Close Header and Footer, shown while the caret is in one. */
export function headerFooterCommands(host: () => EditHost | null): Readonly<Record<string, CommandDef<MessageKey>>> {
    const press = (run: (host: EditHost) => void) => () => {
        const mounted = host();
        if (mounted) run(mounted);
    };
    return {
        insertHeader: {
            id: "insertHeader",
            label: "command.insertHeader",
            icon: ICON_BORDER_TOP,
            group: "insert",
            run: { kind: "action", press: press((mounted) => editPageBand(mounted, "header")) },
            enabledWhen: whenPageBands,
        },
        insertFooter: {
            id: "insertFooter",
            label: "command.insertFooter",
            icon: ICON_BORDER_BOTTOM,
            group: "insert",
            run: { kind: "action", press: press((mounted) => editPageBand(mounted, "footer")) },
            enabledWhen: whenPageBands,
        },
        insertPageNumber: {
            id: "insertPageNumber",
            label: "command.insertPageNumber",
            icon: ICON_NUMBER_FORMAT,
            group: "insert",
            run: { kind: "action", press: press((mounted) => void insertPageNumber(mounted)) },
            enabledWhen: whenPageNumber,
        },
        removeHeader: {
            id: "removeHeader",
            label: "command.removeHeader",
            icon: ICON_DELETE,
            group: "insert",
            run: { kind: "action", press: press((mounted) => void removeHeaderFooter(mounted)) },
            shownWhen: whenIn("header"),
            enabledWhen: (c) => allowsEdit(c.selection, "removeHeaderFooter"),
        },
        removeFooter: {
            id: "removeFooter",
            label: "command.removeFooter",
            icon: ICON_DELETE,
            group: "insert",
            run: { kind: "action", press: press((mounted) => void removeHeaderFooter(mounted)) },
            shownWhen: whenIn("footer"),
            enabledWhen: (c) => allowsEdit(c.selection, "removeHeaderFooter"),
        },
        linkToPrevious: {
            id: "linkToPrevious",
            label: "command.linkToPrevious",
            icon: ICON_LINK,
            group: "insert",
            run: {
                kind: "toggle",
                pressed: (state) => editState(state).headerFooter?.linked ?? false,
                press: press((mounted) => {
                    const linked = editState(mounted.store.getState()).headerFooter?.linked ?? false;
                    void setLinkToPrevious(mounted, !linked);
                }),
            },
            shownWhen: whenInHeaderFooter,
            enabledWhen: (c) => allowsEdit(c.selection, "section.setLinkToPrevious"),
        },
        closeHeaderFooter: {
            id: "closeHeaderFooter",
            label: "command.closeHeaderFooter",
            icon: ICON_REJECT_REVISIONS,
            group: "insert",
            run: { kind: "action", press: press(closeHeaderFooter) },
            shownWhen: whenInHeaderFooter,
            enabledWhen: whenInHeaderFooter,
        },
    };
}
