/**
 * Raw model parts for the stand-in sessions, as the engine's `dump` reads give
 * them, with only what the tools read of them.
 */

import type {
    Affine,
    Rect,
    ShapeNode,
    ShapePlaceholderType,
    ShapeTree,
    Table,
    TextSpan,
    TextStory,
    UDocCommand,
    UDocOutcome,
    WasmSession,
} from "@docmentis/udoc-wasm";

/** A story of `paragraphs`, each a list of spans or the text of one. */
export function story(...paragraphs: (string | TextSpan[])[]): TextStory {
    return {
        id: "story",
        blocks: paragraphs.map((paragraph) => ({
            paragraph: {
                spans: typeof paragraph === "string" ? [{ regular: { text: paragraph } }] : paragraph,
            },
        })),
    } as unknown as TextStory;
}

/**
 * A shape: its id and name, the placeholder it fills, the paragraphs of its
 * text, or none for no text body, and whether it's hidden.
 */
export function shape(
    id: string,
    name: string,
    {
        placeholder,
        text,
        hidden = false,
    }: { placeholder?: ShapePlaceholderType; text?: (string | TextSpan[])[]; hidden?: boolean } = {},
): ShapeNode {
    return {
        shape: {
            id,
            nonVisual: { name, placeholder: placeholder ? { kind: placeholder } : null, hidden },
            textBody: text ? { story: story(...text) } : null,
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

/** A table of `rows`, each cell's text one paragraph: rows `r0`…, columns `c0`…. */
export function table(rows: string[][]): Table {
    return {
        id: "table",
        columns: (rows[0] ?? []).map((_, index) => ({ id: `c${index}`, width: 1 })),
        rows: rows.map((cells, index) => ({
            regular: { id: `r${index}`, cells: cells.map((text) => ({ regular: { body: { story: story(text) } } })) },
        })),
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
    /** Its shapes, back to front. */
    shapes?: ShapeNode[];
    /** Its notes' shapes, where it has notes. */
    notes?: ShapeNode[];
    /** Where its shapes stand when it's laid out, by id: each one's box in its own space, and the transform onto the slide. */
    placements?: Record<string, [Rect, Affine]>;
    /** Whether it fails to lay out. */
    unlaid?: boolean;
}

/**
 * A stand-in session on a presentation of `slides`, in their order, `size`
 * points large, with what the slide reads and their layout give of each.
 */
export function slidesSession(slides: StandInSlide[], size?: { width: number; height: number }): WasmSession {
    const slide = (id: string) => slides.find((candidate) => candidate.id === id)!;
    const model = {
        root: { slideIds: () => slides.map(({ id }) => id), slideSize: () => size },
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
        slide: (id: string) => ({
            show: () => !slide(id).hidden,
            slideLayoutId: () => slide(id).layout ?? "content",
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
                if (slides[pages.start]?.unlaid) throw new Error("the slide fails to lay out");
            },
            page: (index: number) => ({
                nodePlacement: (id: string) => (plane === 0 ? slides[index]?.placements?.[id] : undefined),
            }),
        }),
    };
    return { docType: () => "presentation", presentation: { model, layout } } as unknown as WasmSession;
}

/**
 * `session`, executing each command by `execute`, which may change what the
 * session reads, and giving back what it returns: nothing by default. Each
 * command is logged in `commands`.
 */
export function executing(
    session: WasmSession,
    execute: (command: UDocCommand) => UDocOutcome | undefined = () => undefined,
): { session: WasmSession; commands: UDocCommand[] } {
    const commands: UDocCommand[] = [];
    Object.assign(session, {
        execute: (command: UDocCommand) => {
            commands.push(command);
            return execute(command);
        },
    });
    return { session, commands };
}
