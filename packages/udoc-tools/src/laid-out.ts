import type {
    Affine,
    Rect,
    ResolvedCharacterProperties,
    ResolvedParagraphProperties,
    ResolvedShapeProperties,
    TableCellRef,
    TextBodyProperties,
} from "@docmentis/udoc-wasm";

import { concat, lifted, round, union } from "./box.ts";
import type { Fit } from "./read.ts";

/**
 * What the layout says of text, tables and shapes, which every doc type's
 * layout gives alike, as the engine shares those sub-domains: a text frame's
 * labels, lines, and resolved paragraphs and runs; a shape's text body's fit
 * and properties; a table's cells' frames; and a shape tree's placements and
 * resolved shape properties. A doc type finds each by its
 * own path, a slide's shape or a Word page's body, a drawing in it or a cell
 * of a table on either, and the reads take them by these, so a text, a table
 * or a shape reads the same wherever it's laid out.
 */

/** A text frame as laid out: a stretch of a story, set in lines. */
export interface FrameLayout {
    /** The transform that lifts its space, where its rects are, into its holder's: a shape's, a cell's, a page's. */
    transform(): Affine | undefined;
    paragraphLabels(): [number, string][];
    selectionRectsOnLines(start: number, end: number): [number | null, Rect][];
    resolvedParagraphs(start: number, end: number): [number, ResolvedParagraphProperties][];
    resolvedCharacterRuns(start: number, end: number): [{ start: number; end: number }, ResolvedCharacterProperties][];
}

/** A shape's text as laid out: its frame, how it fits its box, and the text body properties it's laid out under. */
export interface TextBodyLayout {
    properties(): TextBodyProperties | undefined;
    fontScale(): number | undefined;
    lineSpaceReduction(): number | undefined;
    contentHeight(): number | undefined;
    readonly frame: FrameLayout & { readonly settings: { height(): number | null | undefined } };
}

/** A table, or the piece of one a page or a column holds, as laid out: each cell's text frame. */
export interface TableLayout {
    cell(cell: TableCellRef): { readonly content: FrameLayout };
    /** Cell `cell`'s box in the table's space: the corner its text frame's holder, the cell, stands at. */
    cellRect(cell: TableCellRef): Rect | undefined;
}

/**
 * A shape tree as laid out, as a doc type gives it: where each shape stands
 * on its page or slide, and a shape's text and a table shape's table as laid
 * out. Undefined for one it doesn't lay out.
 */
export interface ShapesLayout {
    placement(id: string): [Rect, Affine] | undefined;
    /** What shape `id` paints, in the space `placement` gives its box in: its line, effects and text past its box. */
    ink(id: string): Rect | undefined;
    resolved(id: string): ResolvedShapeProperties | undefined;
    textBody(id: string): TextBodyLayout | undefined;
    table(id: string): TableLayout | undefined;
}

/** A frame a text is laid out in, `tag` what a doc type knows it by, such as its page; the stretch it holds, where known. */
export interface Laid<Tag> {
    readonly frame: FrameLayout;
    readonly tag: Tag;
    readonly from?: number;
    readonly to?: number;
    /** The transform that lifts the space the frame stands in, its holder's, onto its page, where it's known: read once rendered. */
    readonly onto?: () => Affine | undefined;
}

/** Where a text shows on one of its pages: the page, as its tag; a rect on it; and where the page's stretch starts. */
export interface Area<Tag> {
    readonly tag: Tag;
    readonly rect: Rect;
    readonly from?: number | undefined;
}

/** What the layout shows of a block of a text: the frames it shows in, its first and its last. */
export interface Showing<Tag> {
    readonly first: Tag;
    readonly last: Tag;
}

/** What the layout shows of a paragraph: its level in effect, its label, its lines, and the frames it shows in. */
export interface Shown<Tag> extends Showing<Tag> {
    /** Its list level in effect, 1 the outermost: its own, or its style's where it sets none. */
    readonly level: number | undefined;
    readonly label: string | undefined;
    readonly lines: number;
}

/** Past any offset a story has. */
const END = 0xffff_ffff;

/**
 * A text as laid out in `frames`, in order: one for a shape's text or a
 * cell's on a slide, one a page for a Word section's body or a cell of a table
 * that runs on, each read once.
 */
export class LaidOutText<Tag = undefined> {
    readonly #frames: readonly Laid<Tag>[];
    readonly #labels = new Map<Laid<Tag>, Map<number, string>>();
    readonly #resolved = new Map<Laid<Tag>, Map<number, ResolvedParagraphProperties>>();

    constructor(frames: readonly Laid<Tag>[]) {
        this.#frames = frames;
    }

    /**
     * What the layout shows of the paragraph from `start` through its mark at
     * `end`: undefined where it shows in none of the frames, as text the
     * display hides.
     */
    paragraph(start: number, end: number): Shown<Tag> | undefined {
        let opens: Laid<Tag> | undefined;
        let last: Laid<Tag> | undefined;
        let lines = 0;
        // Its mark too: an empty paragraph takes a line.
        for (const laid of this.#reaching(start, end + 1)) {
            const rects = laid.frame.selectionRectsOnLines(start, end + 1);
            if (rects.length === 0) continue;
            opens ??= laid;
            last = laid;
            lines += new Set(rects.flatMap(([line]) => line ?? [])).size;
        }
        if (!opens || !last) return undefined;
        return {
            first: opens.tag,
            last: last.tag,
            level: levelOf(this.#resolvedOf(opens).get(start)),
            label: this.#labelsOf(opens).get(start)?.trim() || undefined,
            lines,
        };
    }

    /** The frames the block from `start` to short of `end` shows in, a table's: undefined for none. */
    showing(start: number, end: number): Showing<Tag> | undefined {
        let first: Laid<Tag> | undefined;
        let last: Laid<Tag> | undefined;
        for (const laid of this.#reaching(start, end)) {
            if (laid.frame.selectionRectsOnLines(start, end).length === 0) continue;
            first ??= laid;
            last = laid;
        }
        return first && last && { first: first.tag, last: last.tag };
    }

    /**
     * The paragraph properties in effect of the paragraph from `start`
     * through its mark at `end`, as the frame it opens in resolves them:
     * undefined where it shows in none.
     */
    paragraphProperties(start: number, end: number): ResolvedParagraphProperties | undefined {
        for (const laid of this.#reaching(start, end + 1)) {
            const resolved = this.#resolvedOf(laid).get(start);
            if (resolved) return resolved;
        }
        return undefined;
    }

    /**
     * The runs the layout composes the stretch from `start` to short of `end`
     * in, in order, each cut to it, with its character properties in effect:
     * a run the layout breaks across lines or frames once for each.
     */
    characterRuns(start: number, end: number): CharacterRun[] {
        const runs: CharacterRun[] = [];
        for (const laid of this.#reaching(start, end)) {
            for (const [range, properties] of laid.frame.resolvedCharacterRuns(start, end)) {
                const [from, to] = [Math.max(range.start, start), Math.min(range.end, end)];
                if (from < to) runs.push({ start: from, end: to, properties });
            }
        }
        runs.sort((a, b) => a.start - b.start);
        // A frame that repeats a stretch another gave gives it once.
        return runs.filter((run, i) => i === 0 || run.start >= runs[i - 1]!.end);
    }

    /**
     * Where `blocks`, a text's, show on each page the stretch from `start` to
     * short of `end` shows on, in order: the rect their lines take there, on
     * the page, a turned frame's upright. A page that shows none of the
     * stretch isn't given, and a frame whose place on its page isn't known
     * isn't counted.
     */
    areas(start: number, end: number, blocks: readonly { start: number; end: number }[]): Area<Tag>[] {
        const areas: { tag: Tag; rect: Rect; from?: number | undefined }[] = [];
        // A place, an empty stretch, shows where the character after it does.
        const to = Math.max(end, start + 1);
        for (const laid of this.#reaching(start, to)) {
            if (laid.frame.selectionRectsOnLines(start, to).length === 0) continue;
            const [onto, placed] = [laid.onto?.(), laid.frame.transform()];
            if (!onto || !placed) continue;
            const toPage = concat(onto, placed);
            let rect: Rect | undefined;
            for (const block of blocks) {
                for (const [, line] of laid.frame.selectionRectsOnLines(block.start, block.end)) {
                    rect = union(rect, lifted(line, toPage));
                }
            }
            if (!rect) continue;
            const last = areas.at(-1);
            if (last && last.tag === laid.tag) last.rect = union(last.rect, rect);
            else areas.push({ tag: laid.tag, rect, from: laid.from });
        }
        return areas;
    }

    /** The frames that may hold some of the stretch from `start` to short of `end`. */
    #reaching(start: number, end: number): Laid<Tag>[] {
        return this.#frames.filter(({ from, to }) => (from ?? 0) <= end && (to ?? END) >= start);
    }

    /** `laid`'s labels, by the offset each paragraph opens at. */
    #labelsOf(laid: Laid<Tag>): Map<number, string> {
        let labels = this.#labels.get(laid);
        if (!labels) {
            labels = new Map(laid.frame.paragraphLabels());
            this.#labels.set(laid, labels);
        }
        return labels;
    }

    /** `laid`'s paragraphs' properties in effect, by the offset each opens at. */
    #resolvedOf(laid: Laid<Tag>): Map<number, ResolvedParagraphProperties> {
        let resolved = this.#resolved.get(laid);
        if (!resolved) {
            resolved = new Map(laid.frame.resolvedParagraphs(laid.from ?? 0, laid.to ?? END));
            this.#resolved.set(laid, resolved);
        }
        return resolved;
    }
}

/** A run of text as laid out: the stretch of its story it takes, and its character properties in effect. */
export interface CharacterRun {
    readonly start: number;
    readonly end: number;
    readonly properties: ResolvedCharacterProperties;
}

/** The list level in effect of a paragraph `resolved` resolves, 1 the outermost: undefined for none. */
function levelOf(resolved: ResolvedParagraphProperties | undefined): number | undefined {
    return resolved && resolved.level + 1;
}

/** How `body`, a shape's text as laid out, fits its box, as a read gives it: undefined where it isn't laid out. */
export function fitOf(body: TextBodyLayout | undefined): Fit | undefined {
    const height = body?.contentHeight();
    if (!body || height === undefined) return undefined;
    const room = body.frame.settings.height();
    const scale = body.fontScale() ?? 1;
    const reduction = body.lineSpaceReduction() ?? 0;
    return {
        height: round(height),
        ...(room != null ? { room: round(room) } : {}),
        ...(scale < 1 ? { fontScale: share(scale) } : {}),
        ...(reduction > 0 ? { lineSpacingReduction: share(reduction) } : {}),
    };
}

/** `value`, a share, to a thousandth: autofit's 92.5% as `0.925`. */
function share(value: number): number {
    return Math.round(value * 1000) / 1000;
}
