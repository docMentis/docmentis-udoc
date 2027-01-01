/**
 * Raw model parts for the stand-in sessions, as the engine's `dump` reads give
 * them, with only what the tools read of them.
 */

import type {
    Affine,
    Animation,
    AnimationPresetInfo,
    AutomationRole,
    Comment,
    CommentAt,
    PaintColor,
    PaintFill,
    PaintLine,
    ParagraphStyleSummary,
    Rect,
    RevisionGroup,
    SectionProperties,
    ResolvedCharacterProperties,
    ResolvedParagraphProperties,
    ResolvedShapeProperties,
    ShapeNode,
    ShapePlaceholderType,
    ShapeTree,
    SlideSection,
    SlideShowProperties,
    SlideCommentAnchor,
    Styles,
    Table,
    TableCellRef,
    TextBlock,
    TextBodyProperties,
    TextNumberingLevel,
    TextSpan,
    TextStory,
    Theme,
    ThemeSchemeColorPalette,
    Transition,
    UDocCommand,
    UDocOutcome,
    UDocSelection,
    UDocSelectionEdit,
    WasmSession,
} from "@docmentis/udoc-wasm";

import type * as z from "zod";

import { callTool } from "../src/call.ts";
import { shapeIdOf } from "../src/shapes.ts";
import type { presentationGetStructure } from "../src/tools/presentation/get-structure.ts";
import type { WordTextRead } from "../src/tools/wordprocessing/read-text.ts";
import type { Versioned } from "../src/version.ts";

/** The token of the state of a stand-in session's document, which every answer carries. */
export const VERSION = "7.2a";

/**
 * A text as a read gives it, at `at`: `texts`, its paragraphs, one after
 * another in story `story`, each where it is, its source going on with
 * `where`, such as `&slide=1`.
 */
export function textRead<At>(
    at: At,
    texts: readonly string[],
    where = "",
    story = "story",
): { at: At; blocks: object[] } {
    let offset = 0;
    const blocks = texts.map((text) => {
        const [start, end] = [offset, offset + Array.from(text).length];
        offset = end + 1;
        const source = `udoc:text?story=${story}&start=${start}&end=${end}${where}`;
        return { kind: "paragraph", start: { offset: start }, end: { offset: end }, text, source };
    });
    return { at, blocks };
}

/** What a text, as a read gives it, says: its paragraphs' text, a line each. */
export function said({ blocks }: { blocks: readonly object[] }): string {
    return blocks
        .flatMap((block) => ("text" in block && typeof block.text === "string" ? [block.text] : []))
        .join("\n");
}

/** A story of `paragraphs`, each a list of spans or the text of one. */
export function story(...paragraphs: (string | TextSpan[])[]): TextStory {
    return {
        id: "story",
        blocks: paragraphs.map((paragraph) => ({
            paragraph: {
                properties: { props: [] },
                spans: typeof paragraph === "string" ? [{ regular: { text: paragraph } }] : paragraph,
            },
        })),
    } as unknown as TextStory;
}

/**
 * A shape: its id and name, the placeholder it fills, the paragraphs of its
 * text, or none for no text body, whether it's hidden, and the line it sets
 * of its own, where it's given one.
 */
export function shape(
    id: string,
    name: string,
    {
        placeholder,
        text,
        hidden = false,
        line,
    }: {
        placeholder?: ShapePlaceholderType;
        text?: (string | TextSpan[])[];
        hidden?: boolean;
        line?: PaintLine | null;
    } = {},
): ShapeNode {
    return {
        shape: {
            id,
            nonVisual: { name, placeholder: placeholder ? { kind: placeholder } : null, hidden },
            textBody: text ? { content: { story: story(...text) } } : null,
            ...(line !== undefined ? { properties: { line } } : {}),
        },
    } as unknown as ShapeNode;
}

/** A group of `children`. */
export function group(id: string, name: string, ...children: ShapeNode[]): ShapeNode {
    return { group: { id, nonVisual: { name, placeholder: null }, children } } as unknown as ShapeNode;
}

/** A shape tree of `children`. */
export function shapeTree(...children: ShapeNode[]): ShapeTree {
    return { root: group("root", "", ...children) } as ShapeTree;
}

/** A table of `rows`, each cell's text one paragraph, of no properties: rows `r0`…, columns `c0`…. */
export function table(rows: string[][]): Table {
    const cell = (text: string) => {
        const { id, blocks } = story(text);
        const paragraphs = blocks.map((block) => ({
            paragraph: { ...(block as { paragraph: object }).paragraph, properties: { props: [] } },
        }));
        return { regular: { body: { content: { story: { id, blocks: paragraphs } } } } };
    };
    return {
        id: "table",
        columns: (rows[0] ?? []).map((_, index) => ({ id: `c${index}`, width: 1 })),
        rows: rows.map((cells, index) => ({ regular: { id: `r${index}`, cells: cells.map(cell) } })),
    } as unknown as Table;
}

/** A graphic frame holding `rows` as a table. */
export function tableFrame(id: string, name: string, rows: string[][]): ShapeNode {
    return {
        graphicFrame: { id, nonVisual: { name, placeholder: null }, graphic: { table: table(rows) } },
    } as unknown as ShapeNode;
}

/** A slide as a stand-in presentation holds it. */
export interface StandInSlide {
    id: string;
    /** Its slide layout's id: `content`, named `Title and Content`, by default, or `unnamed`, which has no name. */
    layout?: string;
    hidden?: boolean;
    /** The fill its background shows, where it shows one. */
    background?: PaintFill;
    /** The transition it arrives by, where it names one. */
    transition?: Partial<Transition>;
    /** What it plays, each an animation of `animation`'s, and whether they're `fixed`. */
    animations?: Animation[];
    fixed?: boolean;
    /** Its shapes, back to front. */
    shapes?: ShapeNode[];
    /** Its notes' shapes, where it has notes. */
    notes?: ShapeNode[];
    /** Where its shapes stand when it's laid out, by id: each one's box in its own space, and the transform onto the slide. */
    placements?: Record<string, [Rect, Affine]>;
    /** Its shapes' texts as laid out, by the shape's id. */
    texts?: Record<string, StandInText>;
    /** Its shapes' properties in effect as laid out, by id. */
    resolved?: Record<string, ResolvedShapeProperties>;
    /** What its shapes paint as laid out, by id: each one's ink in its own space, where `placements` gives its box. */
    ink?: Record<string, Rect>;
    /** Its tables' cells' texts as laid out, by the cell's row's and column's ids, `row/column`. */
    cells?: Record<string, StandInText>;
    /** Its tables' cells' boxes in their table's space as laid out, by the cell's row's and column's ids. */
    cellRects?: Record<string, Rect>;
    /** The shapes of its slide layout and master shown beneath its own, bottom up, by id, each placed as `placements` are. */
    beneath?: Record<string, [Rect, Affine]>;
    /** Whether it fails to lay out. */
    unlaid?: boolean;
    /** Its comments, each at its anchor, where it has any. */
    comments?: CommentAt<SlideCommentAnchor>[];
}

/** A shape's text as laid out, as the reads of its text body give it. */
export interface StandInText {
    /** How far its lines stack down, and the height its frame holds, null where it grows. */
    height: number;
    room: number | null;
    fontScale?: number;
    lineSpaceReduction?: number;
    /** The bullet or number each paragraph that shows one shows, by the offset it starts at. */
    labels?: [number, string][];
    /** The lines each paragraph takes, by the offset it starts at: their indices. One line where it isn't given. */
    lines?: Record<number, number[]>;
    /** The list level in effect of each paragraph, counting from 0, by the offset it starts at. */
    levels?: Record<number, number>;
    /** Each paragraph's properties in effect, by the offset it starts at, its level `levels`' where it's given. */
    paragraphs?: Record<number, ResolvedParagraphProperties>;
    /** The runs its text is composed in, each with its character properties in effect, as the layout gives them. */
    runs?: [{ start: number; end: number }, ResolvedCharacterProperties][];
    /** Its text body properties in effect. */
    body?: TextBodyProperties;
    /** Where its frame stands in its shape or cell. Where its holder's space is, by default. */
    frame?: Affine;
    /** The rect each line of each paragraph takes in its frame, by the offset the paragraph starts at. A unit one by default. */
    rects?: Record<number, Rect[]>;
}

/** The reads of a text frame laid out as `text` says: none for no text. */
export function standInFrame(text: StandInText | undefined) {
    return {
        transform: () => text && (text.frame ?? IDENTITY),
        settings: { height: () => (text ? text.room : undefined) },
        paragraphLabels: () => text?.labels ?? [],
        resolvedParagraphs: () => {
            const starts = new Set([...Object.keys(text?.levels ?? {}), ...Object.keys(text?.paragraphs ?? {})]);
            return [...starts].map((at) => {
                const level = text?.levels?.[Number(at)];
                return [Number(at), { ...text?.paragraphs?.[Number(at)], ...(level !== undefined ? { level } : {}) }];
            });
        },
        resolvedCharacterRuns: () => text?.runs ?? [],
        selectionRectsOnLines: (start: number) =>
            (text ? (text.lines?.[start] ?? [0]) : []).map((line, n) => [line, text?.rects?.[start]?.[n] ?? ANY_RECT]),
    };
}

/** The reads of a shape's text body laid out as `text` says: none for no text. */
export function standInTextBody(text: StandInText | undefined) {
    return {
        properties: () => text?.body,
        contentHeight: () => text?.height,
        fontScale: () => text && (text.fontScale ?? 1),
        lineSpaceReduction: () => text && (text.lineSpaceReduction ?? 0),
        frame: standInFrame(text),
    };
}

/** A theme font collection whose Latin typeface is `latin`, naming none for other scripts. */
const typefaces = (latin: string) => ({
    latin: { name: latin },
    eastAsian: { name: "" },
    complexScript: { name: "" },
    scripts: [],
});

/** The theme of the stand-in presentation's slide master, Office's, as far as get_structure reads it. */
export const THEME = {
    name: "Office Theme",
    fonts: { name: "Office", major: typefaces("Calibri Light"), minor: typefaces("Calibri") },
} as unknown as Theme;

/** The stand-in presentation's slides' theme colors, resolved: Office's. */
export const PALETTE: ThemeSchemeColorPalette = {
    name: "Office",
    text1: "#000000",
    background1: "#FFFFFF",
    text2: "#44546A",
    background2: "#E7E6E6",
    accent1: "#4472C4",
    accent2: "#ED7D31",
    accent3: "#A5A5A5",
    accent4: "#FFC000",
    accent5: "#5B9BD5",
    accent6: "#70AD47",
    hyperlink: "#0563C1",
    followedHyperlink: "#954F72",
};

/** A rect where none is read. */
const ANY_RECT: Rect = { x0: 0, y0: 0, x1: 1, y1: 1 };

/** What else a stand-in presentation holds besides its slides. */
export interface StandInPresentation {
    /** Its slides' size in points, where it gives one. */
    size?: { width: number; height: number };
    /** The number of its first slide, where it isn't 1. */
    firstSlideNumber?: number;
    sections?: Omit<SlideSection, "id">[];
    shows?: { name: string; slideIds: string[] }[];
    /** What its automation part says it is, where it has one. */
    role?: AutomationRole;
    /** How its slide show plays, where its file says. */
    show?: SlideShowProperties;
    /** Called as each slide is laid out. */
    onLayout?: () => void;
    /** The fonts it names that aren't here, and what stood in for each. */
    standIns?: ReturnType<WasmSession["fontStandIns"]>;
    /** Where it logs each rect of a slide it renders: the slide's index, the scale and the rect. */
    rendered?: Rendered[];
}

/** A rect of a page a stand-in session rendered: the page's index, the scale, and the rect, in its points. */
export type Rendered = [number, number, Rect];

/**
 * A stand-in session on a presentation of `slides`, in their order, with what
 * the slide reads and their layout give of each, and `more` of the
 * presentation. Its one slide master has {@link THEME}.
 */
export function slidesSession(slides: StandInSlide[], more: StandInPresentation = {}): WasmSession {
    const slide = (id: string) => slides.find((candidate) => candidate.id === id)!;
    const model = {
        root: {
            slideIds: () => slides.map(({ id }) => id),
            slideSize: () => more.size,
            firstSlideNumber: () => more.firstSlideNumber ?? 1,
            slideSectionList: () => ({
                sections: (more.sections ?? []).map((section, index) => ({ id: `section-${index}`, ...section })),
            }),
            customShows: () => (more.shows ?? []).map((show, index) => ({ id: index, ...show })),
        },
        presentationProperties: { slideShow: () => more.show },
        automation: { dump: () => more.role && { id: "automation", role: more.role } },
        // `master`'s placeholders, a title, and a shape of its own, `logo`.
        slideMaster: (id: string) => ({
            shapeTree: {
                dump: () => {
                    if (id !== "master") throw new Error("no such slide master");
                    return shapeTree(
                        shape("mt", "Title Placeholder 1", { placeholder: "title" }),
                        shape("logo", "Logo 2"),
                    );
                },
            },
            theme: {
                dump: () => {
                    if (id !== "master") throw new Error("no such slide master");
                    return THEME;
                },
            },
        }),
        slideMasters: {
            summary: () => [
                {
                    id: "master",
                    slideLayouts: [
                        { id: "content", name: "Title and Content" },
                        { id: "unnamed", name: null },
                    ],
                    plane: 3,
                    page: 0,
                },
            ],
        },
        // `content`'s placeholders: a title and a body, and a date, a footer and a slide number; and a shape of its
        // own, `band`.
        slideLayout: (id: string) => ({
            shapeTree: {
                dump: () =>
                    id === "content"
                        ? shapeTree(
                              shape("lt", "Title 1", { placeholder: "title" }),
                              shape("lb", "Text Placeholder 2", { placeholder: "body" }),
                              shape("ld", "Date Placeholder 3", { placeholder: "dateTime" }),
                              shape("lf", "Footer Placeholder 4", { placeholder: "footer" }),
                              shape("ln", "Slide Number Placeholder 5", { placeholder: "slideNumber" }),
                              shape("band", "Rectangle 6"),
                          )
                        : shapeTree(),
            },
        }),
        slide: (id: string) => ({
            hidden: () => slide(id).hidden ?? false,
            background: () => slide(id).background ?? null,
            transition: () => slide(id).transition ?? null,
            animations: () => ({ list: slide(id).animations ?? [], editable: !slide(id).fixed }),
            // A shape that says something has text to play on, one drawn a fill and a line.
            animationParts: ([shape]: string[]) => {
                const node = slide(id).shapes?.find((candidate) => shapeIdOf(candidate) === shape);
                const says = node && "shape" in node && node.shape.textBody !== null;
                return ["shape", ...(says ? ["text"] : ["fill", "line"])];
            },
            slideLayoutId: () => slide(id).layout ?? "content",
            themePalette: () => PALETTE,
            // A theme's color shaded or tinted paints as this.
            resolveColor: () => "#abcdef",
            comments: {
                dump: () => {
                    const { comments } = slide(id);
                    return comments && { id: `${id}-comments`, comments };
                },
            },
        }),
        shapeTree: (container: { slide: string } | { notes: string }) => ({
            dump: () => {
                if ("slide" in container) return shapeTree(...(slide(container.slide).shapes ?? []));
                const { notes } = slide(container.notes);
                return notes && shapeTree(...notes);
            },
        }),
    };
    // The slides' plane, a page per slide in slide order.
    const layout = {
        plane: (plane: number) => ({
            update: ({ pages }: { pages: { start: number } }) => {
                more.onLayout?.();
                if (slides[pages.start]?.unlaid) throw new Error("the slide fails to lay out");
            },
            page: (index: number) => {
                const laid = plane === 0 ? slides[index] : undefined;
                return {
                    nodePlacement: (id: string) => laid?.placements?.[id],
                    node: (id: string) => ({
                        resolvedProperties: () => laid?.resolved?.[id],
                        inkBounds: () => laid?.ink?.[id],
                    }),
                    underlayNodes: () => Object.keys(laid?.beneath ?? {}),
                    underlayPlacement: (id: string) => laid?.beneath?.[id],
                    textBody: (id: string) => standInTextBody(laid?.texts?.[id]),
                    table: () => ({
                        wax: {
                            cell: ({ row, column }: TableCellRef) => ({
                                content: standInFrame(laid?.cells?.[`${row}/${column}`]),
                            }),
                            cellRect: ({ row, column }: TableCellRef) => laid?.cellRects?.[`${row}/${column}`],
                        },
                    }),
                };
            },
        }),
    };
    // Ids minted in turn: `id1`, `id2`, ….
    let minted = 0;
    return {
        docType: () => "presentation",
        frontier: () => VERSION,
        presentation: { model, layout, animationPresets: () => ANIMATION_PRESETS },
        fontStandIns: () => more.standIns ?? [],
        mintId: () => `id${++minted}`,
        pageDisplaySize: () => more.size ?? { width: 960, height: 540 },
        exportPageRectToBytes: (_plane: number, page: number, format: { png: { scale: number } }, bbox: Rect) => {
            more.rendered?.push([page, format.png.scale, bbox]);
            return new Uint8Array([page]);
        },
    } as unknown as WasmSession;
}

/** The color a preset that brings one turns a shape unless told another. */
const accent2: PaintColor = { base: { scheme: "accent2" }, transforms: [] };

/** Some of the engine's animation presets: of each class, with and without variants, on each part of a shape. */
export const ANIMATION_PRESETS: AnimationPresetInfo[] = [
    { class: "entrance", key: "appear", part: "shape", bounces: false, variants: [] },
    { class: "entrance", key: "fly", part: "shape", bounces: true, variants: ["bottom", "left", "right", "top"] },
    { class: "entrance", key: "fade", part: "shape", bounces: false, variants: [] },
    { class: "entrance", key: "wipe", part: "shape", bounces: false, variants: ["bottom", "left"] },
    { class: "exit", key: "riseUp", part: "shape", bounces: false, variants: [] },
    { class: "exit", key: "fly", part: "shape", bounces: true, variants: ["bottom", "left"] },
    { class: "exit", key: "wipe", part: "shape", bounces: false, variants: ["bottom", "left"] },
    { class: "exit", key: "stretch", part: "shape", bounces: true, variants: ["across", "left"] },
    { class: "emphasis", key: "boldFlash", part: "text", bounces: false, variants: [] },
    { class: "emphasis", key: "fillColor", part: "fill", bounces: false, variants: [], color: accent2 },
    { class: "emphasis", key: "lineColor", part: "line", bounces: false, variants: [], color: accent2 },
    {
        class: "emphasis",
        key: "font",
        part: "text",
        bounces: false,
        variants: [],
        parameter: { font: "Times New Roman" },
    },
    {
        class: "emphasis",
        key: "spin",
        part: "shape",
        bounces: true,
        variants: ["fullClockwise", "halfClockwise"],
        parameter: { rotation: 360 },
    },
    { class: "path", key: "custom", part: "shape", bounces: true, variants: [] },
    { class: "path", key: "line", part: "shape", bounces: true, variants: ["down", "up"] },
];

/** An animation on `shape` as the engine lists it: a fade in at a click unless `said` says otherwise. */
export function animation(id: string, shape: string, said: Partial<Animation> = {}): Animation {
    return {
        id,
        target: { shape, name: `Shape ${shape}` },
        class: "entrance",
        preset: { class: "entrance", key: "fade" },
        start: "onClick",
        delay: 0,
        duration: 500,
        autoReverse: false,
        repeats: { times: 1 },
        rewind: false,
        ...said,
    };
}

/** What get_structure gives of a presentation. */
export type PresentationStructure = z.output<typeof presentationGetStructure.output> & Versioned;

/** The structure of the presentation `session` is on, as get_structure gives it. */
export async function presentationStructure(session: WasmSession): Promise<PresentationStructure> {
    return (await callTool(session, "get_structure", {})) as PresentationStructure;
}

/** The body of the Word document `session` is on, as read_text reads it: its blocks. */
export async function bodyRead(session: WasmSession) {
    const [first] = (await callTool(session, "read_text", {})).texts;
    return { blocks: first!.blocks as AnyBlock[] };
}

/** A block of a Word document's text, as read_text gives it. */
type Block = WordTextRead["blocks"][number];

/** A block of a Word document's text, a paragraph's fields and a table's both there to look at, those it lacks absent. */
export type AnyBlock = Pick<Block, "kind" | "start" | "end"> &
    Partial<Omit<Extract<Block, { kind: "paragraph" }>, "kind">> &
    Partial<Omit<Extract<Block, { kind: "table" }>, "kind">>;

/** A paragraph of `text`, its spans or the text of one, in the paragraph style `style` where it names one. */
export function paragraph(text: string | TextSpan[], style?: string): TextBlock {
    return {
        paragraph: {
            properties: { props: style ? [{ styleRef: style }] : [] },
            spans: typeof text === "string" ? [{ regular: { text } }] : text,
        },
    } as unknown as TextBlock;
}

/** A paragraph of `text` whose mark ends a section, a section break, as the engine holds one. */
export function sectionBreak(text: string): TextBlock {
    return {
        paragraph: {
            properties: { props: [] },
            end: { mark: { properties: { props: [] }, section: {} } },
            spans: [{ regular: { text } }],
        },
    } as unknown as TextBlock;
}

/** What a stand-in Word document holds beside its body: its headers, footers and notes' blocks by id, and its list labels. */
export interface DocumentParts {
    readonly headers?: Record<string, TextBlock[]>;
    readonly footers?: Record<string, TextBlock[]>;
    readonly footnotes?: Record<string, TextBlock[]>;
    readonly endnotes?: Record<string, TextBlock[]>;
    /** The label each body paragraph shows, by its place in reading order, as the engine gives them. */
    readonly labels?: (string | null)[];
    /** Each page's body frames, as Print Layout lays the body out. None by default. */
    readonly pages?: StandInBody[][];
    /** Called each time the body is laid out. */
    readonly onLayout?: () => void;
    /** The fonts the document names that aren't here, and what stood in for each. None by default. */
    readonly standIns?: ReturnType<WasmSession["fontStandIns"]>;
    /** Its styles. None by default. */
    readonly styles?: Styles;
    /** Each section's properties, its page and margins among them. None by default. */
    readonly sectionProperties?: SectionProperties;
    /** Its theme. None by default. */
    readonly theme?: Theme;
    /** Where it logs each rect of a page it renders, its pages Letter's size. */
    readonly rendered?: Rendered[];
    /** The level each list draws its paragraphs at, by the list's instance and the level, `instance/level`. */
    readonly lists?: Record<string, TextNumberingLevel>;
    /** Whether its editor records edits as tracked changes, its Track Changes on. Off by default. */
    readonly trackRevisions?: boolean;
    /** Its tracked changes, as the engine lists them. None by default. */
    readonly revisions?: RevisionGroup[];
}

/** A page's body frame, as the stand-in lays it out: a stretch of the body's text, and what it shows of it. */
export interface StandInBody {
    /** Where its stretch starts, and where the page after takes the text up. */
    readonly start: number;
    readonly end: number;
    /** Where each of its lines starts, the first at `start`. Its one line by default. */
    readonly lines?: number[];
    /** The label each paragraph opening in it shows, by its start, as laid out. */
    readonly labels?: Record<number, string>;
    /** The list level in effect of each paragraph opening in it, counting from 0, by its start. */
    readonly levels?: Record<number, number>;
    /** Where it stands on its page, and each drawing in it as laid out, by its slot. */
    readonly transform?: Affine;
    readonly drawings?: Record<number, StandInDrawing>;
    /** The pieces of each table in it, by its slot: each cell's text as laid out, by its row's and column's ids, `row/column`. */
    readonly tables?: Record<number, Record<string, StandInText>[]>;
}

/** A drawing in a page's body as laid out: where it stands in the frame, and its shapes as a slide's are. */
export interface StandInDrawing {
    readonly transform: Affine;
    /** Where each of its shapes stands in its space, by id: its box, and the transform onto the drawing. */
    readonly placements?: Record<string, [Rect, Affine]>;
    /** Its shapes' texts as laid out, by the shape's id. */
    readonly texts?: Record<string, StandInText>;
    /** What its shapes paint, by id: each one's ink in its own space, where `placements` gives its box. */
    readonly ink?: Record<string, Rect>;
}

/** The stand-in Word layout's reads of `pages`, each page's body frames, calling `onLayout` as it lays them out. */
function wordLayout(pages: readonly StandInBody[][], onLayout?: () => void) {
    const frame = (laid: StandInBody) => {
        const starts = laid.lines ?? [laid.start];
        return {
            startBoundary: { offset: () => laid.start },
            endBoundary: { offset: () => laid.end },
            transform: () => laid.transform ?? { ...IDENTITY },
            paragraphLabels: () => Object.entries(laid.labels ?? {}).map(([at, label]) => [Number(at), label]),
            resolvedParagraphs: (start: number, end: number) =>
                Object.entries(laid.levels ?? {})
                    .filter(([at]) => Number(at) >= start && Number(at) < end)
                    .map(([at, level]) => [Number(at), { level }]),
            // A rect on each of its lines the range reaches.
            selectionRectsOnLines: (start: number, end: number) =>
                starts.flatMap((from, line) => {
                    const to = starts[line + 1] ?? laid.end;
                    return from < end && to > start ? [[line, { x0: 0, y0: line, x1: 1, y1: line + 1 }]] : [];
                }),
            drawingAt: (slot: number) => {
                const drawing = laid.drawings?.[slot];
                return {
                    transform: () => drawing?.transform,
                    tree: {
                        nodePlacement: (id: string) => drawing?.placements?.[id],
                        node: (id: string) => ({ inkBounds: () => drawing?.ink?.[id] }),
                        textBody: (id: string) => standInTextBody(drawing?.texts?.[id]),
                    },
                };
            },
            tablePieces: (slot: number) => {
                const pieces = laid.tables?.[slot] ?? [];
                return {
                    count: () => pieces.length,
                    at: (n: number) => ({
                        // Each piece at its frame's corner, each cell at the piece's.
                        transform: () => IDENTITY,
                        cellRect: () => ({ x0: 0, y0: 0, x1: 0, y1: 0 }),
                        cell: ({ row, column }: TableCellRef) => ({
                            content: standInFrame(pieces[n]?.[`${row}/${column}`]),
                        }),
                    }),
                };
            },
        };
    };
    return {
        plane: () => ({
            update: () => onLayout?.(),
            pageCount: () => pages.length,
            page: (page: number) => ({
                body: (body: number) => {
                    const laid = pages[page]?.[body];
                    return { section: () => (laid ? 0 : undefined), frame: laid && frame(laid) };
                },
            }),
        }),
    };
}

const IDENTITY: Affine = { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 0, translateY: 0 };

/**
 * A stand-in session on a Word document whose body holds `body`'s blocks, a
 * paragraph whose mark holds a section ending one, with `styles` its
 * paragraph styles, `comments` its comments and `parts` its headers, footers,
 * notes and list labels, which mints ids `id1`….
 */
export function documentSession(
    body: TextBlock[],
    styles: ParagraphStyleSummary[] = [],
    comments: Comment[] = [],
    parts: DocumentParts = {},
): WasmSession {
    let minted = 0;
    const part = (stories: Record<string, TextBlock[]> | undefined, kind: string) => (id: string) => ({
        story: () => {
            const blocks = stories?.[id];
            return blocks && { id: `${kind}-${id}-story`, blocks };
        },
    });
    // A section ends at each mark holding one, short of the body's last paragraph, whose own ends the body's.
    const breaks = body
        .slice(0, -1)
        .filter(
            (block) =>
                "paragraph" in block && typeof block.paragraph.end === "object" && block.paragraph.end.mark.section,
        );
    const model = {
        root: {
            body: () => ({ id: "body", blocks: body }),
            sectionCount: () => breaks.length + 1,
            section: (index: number) => ({
                properties: () => (index <= breaks.length ? parts.sectionProperties : undefined),
            }),
        },
        header: part(parts.headers, "header"),
        footer: part(parts.footers, "footer"),
        footnote: part(parts.footnotes, "footnote"),
        endnote: part(parts.endnotes, "endnote"),
        comments: { dump: () => ({ id: "comments", comments }) },
        styles: {
            dump: () =>
                parts.styles ?? {
                    documentDefaults: { paragraph: null, character: { props: [] } },
                    paragraph: [],
                    defaultParagraph: null,
                    character: [],
                    table: [],
                    defaultTable: null,
                },
        },
        theme: { dump: () => parts.theme },
        numbering: { level: (instance: number, level: number) => parts.lists?.[`${instance}/${level}`] },
        // A theme's color shaded or tinted paints as this.
        resolveColor: () => "#abcdef",
    };
    return {
        docType: () => "wordprocessing",
        frontier: () => VERSION,
        currentPlane: () => 0,
        wordprocessing: {
            model,
            layout: wordLayout(parts.pages ?? [], parts.onLayout),
            paragraphLabels: () => parts.labels ?? [],
            trackRevisions: () => parts.trackRevisions ?? false,
            revisions: () => parts.revisions ?? [],
        },
        paragraphStyleSummaries: () => styles,
        fontStandIns: () => parts.standIns ?? [],
        mintId: () => `id${++minted}`,
        pageDisplaySize: () => ({ width: 612, height: 792 }),
        exportPageRectToBytes: (_plane: number, page: number, format: { png: { scale: number } }, bbox: Rect) => {
            parts.rendered?.push([page, format.png.scale, bbox]);
            return new Uint8Array([page]);
        },
    } as unknown as WasmSession;
}

/** An edit made on what was selected, as the stand-in logs it. */
export interface SelectedEdit {
    selection: UDocSelection | undefined;
    edit: UDocSelectionEdit;
}

/**
 * `session`, executing each command by `execute`, which may change what the
 * session reads, and giving back what it returns: nothing by default. Each
 * command is logged in `commands`, and in `steps` by the step it undoes in:
 * those in an undo group one step, any other its own. Each edit on the
 * selection is logged in `selected`, with what was selected, which starts as
 * `selection`.
 */
export function executing(
    session: WasmSession,
    execute: (command: UDocCommand) => UDocOutcome | undefined = () => undefined,
    selection?: UDocSelection,
): { session: WasmSession; commands: UDocCommand[]; steps: UDocCommand[][]; selected: SelectedEdit[] } {
    const commands: UDocCommand[] = [];
    const steps: UDocCommand[][] = [];
    const selected: SelectedEdit[] = [];
    let group: UDocCommand[] | undefined;
    let current = selection;
    Object.assign(session, {
        execute: (command: UDocCommand) => {
            commands.push(command);
            if (group) group.push(command);
            else steps.push([command]);
            return execute(command);
        },
        beginUndoGroup: () => {
            group = [];
        },
        endUndoGroup: () => {
            if (group && group.length > 0) steps.push(group);
            group = undefined;
        },
        selection: () => current,
        setSelection: (_viewer: number, to: UDocSelection) => {
            current = to;
        },
        clearSelection: () => {
            current = undefined;
        },
        executeOnSelection: (_viewer: number, edit: UDocSelectionEdit) => {
            selected.push({ selection: current, edit });
        },
    });
    return { session, commands, steps, selected };
}

/** What an edit's answer reads of what it changed, which a test of the edit itself leaves aside. */
const READ_BACK = ["text", "texts", "more", "next", "table", "shapes", "drawings", "shape", "substitutions"];

/** `answer`, an edit's, without what it reads of what it changed: the edit's own facts and the version. */
export function editOnly(answer: object): object {
    return Object.fromEntries(Object.entries(answer).filter(([key]) => !READ_BACK.includes(key)));
}

/**
 * `session` with a view of its own: on page `page` of plane `plane`, `-1` for
 * none, with `selection` selected in it. The editor an agent in shared mode
 * works with the person.
 */
export function viewing(
    session: WasmSession,
    { selection, plane = 0, page = -1 }: { selection?: UDocSelection | undefined; plane?: number; page?: number },
): WasmSession {
    return Object.assign(session, {
        selection: () => selection,
        currentPlane: () => plane,
        // [scale, scrollX, scrollY, contentWidth, contentHeight, currentPage]
        viewState: () => Float64Array.of(1, 0, 0, 0, 0, page),
    });
}
