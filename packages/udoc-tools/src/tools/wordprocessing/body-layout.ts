import type { Affine, WasmSession } from "@docmentis/udoc-wasm";

import { concat } from "../../box.ts";
import { ToolError } from "../../error.ts";
import { type Laid, LaidOutText, type ShapesLayout, type TableLayout } from "../../laid-out.ts";
import { VIEWER } from "../../search.ts";
import { WHOLE } from "./pages.ts";

/** A page's body frame: a page's worth of a section's text. */
interface Frame {
    /** The page it's on, counting from 0, and which of the page's bodies it is, in flow order. */
    readonly page: number;
    readonly body: number;
    /** The id of the section whose text it holds. */
    readonly section: string;
    /** Where its stretch of the section's text starts, and where the page after takes the text up. */
    readonly start: number;
    readonly end: number;
}

/** Where a stretch of the body starts or ends: in a section's text. */
export interface BodyPlace {
    readonly section: string;
    readonly offset: number;
}

/** A piece of a table in the body as laid out: the page it's on, counting from 1, and the transform onto it, where known. */
export interface TablePiece {
    readonly table: TableLayout;
    readonly page: number;
    readonly onto: () => Affine | undefined;
}

/** The transform that leaves a space as it is. */
const IDENTITY: Affine = { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 0, translateY: 0 };

/** A drawing in the body as laid out: the page it stands on, counting from 1, and its shapes as laid out there. */
export interface DrawingLayout {
    readonly page: number;
    readonly shapes: ShapesLayout;
}

/**
 * A Word document's body as the view it shows in lays it out on its pages,
 * Pageless view on one: which page frames hold each section's text, and the drawings and tables in them,
 * which the shared reads in `laid-out.ts` read as any doc type's. What's
 * Word's own is pages: each frame is known by its page, counting from 1. The
 * document is laid out whole first.
 */
export class BodyLayout {
    /** How many pages there are. */
    readonly pageCount: number;
    readonly #session: WasmSession;
    /** The plane its pages are on. */
    readonly #plane: number;
    readonly #frames: Frame[] = [];
    readonly #texts = new Map<string, LaidOutText<number>>();

    constructor(session: WasmSession) {
        this.#session = session;
        this.#plane = session.currentPlane(VIEWER);
        const plane = session.wordprocessing.layout.plane(this.#plane);
        plane.update(WHOLE);
        this.pageCount = plane.pageCount() ?? 0;
        for (let page = 0; page < this.pageCount; page++) {
            const on = plane.page(page);
            for (let body = 0; ; body++) {
                const section = on.body(body).section();
                if (section === undefined) break;
                const { frame } = on.body(body);
                const [start, end] = [frame.startBoundary.offset(), frame.endBoundary.offset()];
                if (start !== undefined && end !== undefined) this.#frames.push({ page, body, section, start, end });
            }
        }
    }

    /** Section `section`'s text as laid out: a frame a page, each known by its page. */
    text(section: string): LaidOutText<number> {
        let text = this.#texts.get(section);
        if (!text) {
            const frames = this.#frames
                .filter((frame) => frame.section === section)
                .map(
                    (frame): Laid<number> => ({
                        frame: this.#frame(frame),
                        tag: frame.page + 1,
                        from: frame.start,
                        to: frame.end,
                        // A body frame stands on its page.
                        onto: () => IDENTITY,
                    }),
                );
            text = new LaidOutText(frames);
            this.#texts.set(section, text);
        }
        return text;
    }

    /**
     * The drawing anchored at `slot` in section `section`'s text as laid out:
     * its page, and its shapes, each placed on the page. Undefined for one the
     * layout places nowhere.
     */
    drawing(section: string, slot: number): DrawingLayout | undefined {
        for (const frame of this.#holding(section, slot)) {
            const laid = this.#frame(frame);
            const drawing = laid.drawingAt(slot);
            const stands = drawing.transform();
            const onto = stands && laid.transform();
            if (!stands || !onto) continue;
            // The drawing's space onto its frame's, then the frame's onto the page's.
            const toPage: Affine = concat(onto, stands);
            return {
                page: frame.page + 1,
                shapes: {
                    placement: (id) => {
                        const placement = drawing.tree.nodePlacement(id);
                        return placement && [placement[0], concat(toPage, placement[1])];
                    },
                    ink: (id) => drawing.tree.node(id).inkBounds(),
                    resolved: (id) => drawing.tree.node(id).resolvedProperties(),
                    textBody: (id) => drawing.tree.textBody(id),
                    table: () => undefined,
                },
            };
        }
        return undefined;
    }

    /**
     * The pieces of the table at `slot` in section `section`'s text as laid
     * out, one for each page and column it runs through, each known by its
     * page, and with the transform that lifts it onto its page where that's
     * known: what a cell's text is laid out in.
     */
    table(section: string, slot: number): TablePiece[] {
        return this.#holding(section, slot).flatMap((frame) => {
            const laid = this.#frame(frame);
            const pieces = laid.tablePieces(slot);
            return Array.from({ length: pieces.count() }, (_, n) => ({
                table: pieces.at(n),
                page: frame.page + 1,
                // The piece's space onto its frame's, then the frame's onto the page's.
                onto: () => {
                    const [onto, stands] = [laid.transform(), pieces.at(n).transform()];
                    return onto && stands && concat(onto, stands);
                },
            }));
        });
    }

    /**
     * The stretch of the body pages `from` to `to` hold, counting from 1:
     * where it starts and where it ends. Undefined for pages that hold none,
     * blank ones. Rejects with a `no_page` `ToolError` for a page there isn't.
     */
    pages(from: number, to: number): { start: BodyPlace; end: BodyPlace } | undefined {
        if (from > this.pageCount || to > this.pageCount) {
            throw new ToolError(
                "no_page",
                `Page ${Math.max(from, to)} isn't in the document, which has ${this.pageCount} pages.`,
            );
        }
        const on = this.#frames.filter(({ page }) => page >= from - 1 && page <= to - 1);
        const [first, last] = [on[0], on.at(-1)];
        if (!first || !last) return undefined;
        return {
            start: { section: first.section, offset: first.start },
            end: { section: last.section, offset: last.end },
        };
    }

    /** The frames of section `section`'s text that may hold `slot`. */
    #holding(section: string, slot: number): Frame[] {
        return this.#frames.filter((frame) => frame.section === section && frame.start <= slot && frame.end >= slot);
    }

    /** `frame`'s reads. */
    #frame({ page, body }: Frame) {
        return this.#session.wordprocessing.layout.plane(this.#plane).page(page).body(body).frame;
    }
}
