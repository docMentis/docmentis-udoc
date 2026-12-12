import type { ObjectTextCommand, PageTextPiece, TextPosition, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { answer, laidOut, objectsNow, onObjects, pageNamed, pageNumber, textOf } from "./objects.ts";
import { box, moveOn, rectOn } from "./pages.ts";

/** Where a text tool acts on a PDF's page: text quoted from it, and which time it's there. */
const quoted = {
    page: pageNumber,
    quote: z
        .string()
        .min(1)
        .describe("Text on the page, exactly as read_pages gives it, lines joined by line ends as it joins them."),
    occurrence: z
        .int()
        .min(1)
        .optional()
        .describe("Which time `quote` is on the page, counting from 1, where it's there more than once."),
};

/** The text a text tool answers with: the page's lines the edit is in, now. */
const linesNow = z.object({
    text: z.string().describe("The page's lines the edit is in, as read_pages reads them now."),
});

/**
 * The text position at `at`, a UTF-16 offset in the page's text: in the piece
 * it's in, or, at a line end, which no piece holds, at the start of the next
 * piece, or with `end`, at the end of the one before.
 */
function positionAt(
    pieces: readonly PageTextPiece[],
    text: string,
    at: number,
    end: boolean,
): TextPosition | undefined {
    const holds = (piece: PageTextPiece) =>
        end ? piece.start < at && at <= piece.end : piece.start <= at && at < piece.end;
    const piece =
        pieces.find(holds) ??
        (end ? pieces.filter(({ end: ends }) => ends <= at).at(-1) : pieces.find(({ start }) => start >= at));
    if (!piece) return undefined;
    const from = Math.min(Math.max(at, piece.start), piece.end);
    // Its offset counts codepoints on from the piece's first.
    const offset = piece.at.offset + [...text.slice(piece.start, from)].length;
    return { ...piece.at, offset };
}

/** Where `quote` is on the page `n`, its `occurrence`th time: its UTF-16 offsets, and the text positions at its ends. */
function quoteOn(
    session: WasmSession,
    n: number,
    quote: string,
    occurrence: number | undefined,
): { pageId: string; index: number; text: string; from: number; to: number; start: TextPosition; end: TextPosition } {
    const { id: pageId, index } = pageNamed(session, n);
    const { text, pieces } = textOf(session, index);
    const found: number[] = [];
    for (let at = text.indexOf(quote); at !== -1; at = text.indexOf(quote, at + 1)) found.push(at);
    if (found.length === 0) {
        throw new ToolError("no_match", `Page ${n} has no "${quote}": read_pages gives its text as it is.`);
    }
    if (occurrence === undefined && found.length > 1) {
        throw new ToolError(
            "ambiguous",
            `"${quote}" is on page ${n} ${found.length} times: give \`occurrence\`, or quote more of it.`,
        );
    }
    const from = found[(occurrence ?? 1) - 1];
    if (from === undefined) {
        throw new ToolError("no_match", `"${quote}" is on page ${n} only ${found.length} times.`);
    }
    const to = from + quote.length;
    const start = positionAt(pieces, text, from, false);
    const end = positionAt(pieces, text, to, true);
    if (!start || !end) throw new ToolError("no_match", `Page ${n}'s "${quote}" is in no text that can be edited.`);
    return { pageId, index, text, from, to, start, end };
}

/** `command`, on the text of the page `page`. */
function onText(page: string, command: ObjectTextCommand) {
    return onObjects(page, { editObjectText: { command } });
}

/** The lines of the page `index`'s text now from `from` to `to`, whole. */
function linesOf(session: WasmSession, index: number, from: number, to: number): z.output<typeof linesNow> {
    const { text } = textOf(session, index);
    const start = text.lastIndexOf("\n", Math.max(from - 1, 0)) + 1;
    const stop = text.indexOf("\n", Math.min(to, text.length));
    return { text: text.slice(from === 0 ? 0 : start, stop === -1 ? undefined : stop) };
}

/** Text on a page replaced: the engine's `replaceText`. */
export const portableReplaceText = defineTool({
    name: "replace_text",
    description:
        "Replaces text on a PDF's page, as one step to undo, as typing over it in a PDF editor does: the new " +
        "text takes the font, size and color of what it replaces, and its paragraph reflows, the paragraphs after " +
        "it in its box moving with it. Empty `text` deletes the quote. A letter its font hasn't is drawn as a " +
        "box. Returns the page's lines the edit is in, as read_pages reads them now.",
    input: z.strictObject({ ...quoted, text: z.string().describe("The text to put in its place.") }),
    output: linesNow,
    errors: ["no_page", "no_match", "ambiguous"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            quote,
            occurrence,
            text,
        } = input as {
            page: number;
            quote: string;
            occurrence?: number;
            text: string;
        };
        const at = quoteOn(session, n, quote, occurrence);
        executeAll(session, [onText(at.pageId, { replaceText: { range: { start: at.start, end: at.end }, text } })]);
        return linesOf(session, at.index, at.from, at.from + text.length);
    },
});

/** A paragraph split: the engine's `splitTextBlock`. */
export const portableSplitTextBlock = defineTool({
    name: "split_text_block",
    description:
        "Splits a paragraph on a PDF's page in two before the quoted text, as one step to undo, as pressing " +
        "Enter there does: the quote starts a paragraph on the line below, and the lines after move down. " +
        "Returns the page's lines the edit is in, as read_pages reads them now.",
    input: z.strictObject(quoted),
    output: linesNow,
    errors: ["no_page", "no_match", "ambiguous"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { page: n, quote, occurrence } = input as { page: number; quote: string; occurrence?: number };
        const at = quoteOn(session, n, quote, occurrence);
        executeAll(session, [onText(at.pageId, { splitTextBlock: { at: at.start } })]);
        return linesOf(session, at.index, Math.max(at.from - 1, 0), at.to + 1);
    },
});

/** A text box resized: the engine's `resizeTextBox`. */
export const portableResizeTextBox = defineTool({
    name: "resize_text_box",
    description:
        "Sets the box the quoted text's paragraphs flow in on a PDF's page, as one step to undo, as dragging a " +
        "text box's handle does: each paragraph rewraps to its width, and the box grows down with the lines. " +
        "Returns the text objects it holds, as list_objects lists them now.",
    input: z.strictObject({
        ...quoted,
        box: box.describe("The box on the page: where its text starts, and how wide it wraps."),
    }),
    output: objectsNow,
    errors: ["no_page", "no_match", "ambiguous"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            quote,
            occurrence,
            box: given,
        } = input as {
            page: number;
            quote: string;
            occurrence?: number;
            box: z.output<typeof box>;
        };
        const at = quoteOn(session, n, quote, occurrence);
        const { page } = pageNamed(session, n);
        laidOut(session, at.index);
        // The box in the text's own axes: the page's, turned as the text is.
        const placement = session.portable.layout.plane(0).page(at.index).objectPlacement(at.start.object);
        const [, transform] = placement ?? [undefined, { scaleX: 1, skewY: 0 }];
        const length = Math.hypot(transform.scaleX, transform.skewY) || 1;
        const [cos, sin] = [transform.scaleX / length, transform.skewY / length];
        const rect = rectOn(page, given);
        const corners = [
            { x: rect.x0, y: rect.y0 },
            { x: rect.x1, y: rect.y0 },
            { x: rect.x1, y: rect.y1 },
            { x: rect.x0, y: rect.y1 },
        ];
        const xs = corners.map((p) => p.x * cos + p.y * sin);
        const ys = corners.map((p) => p.y * cos - p.x * sin);
        const frame = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
        executeAll(session, [onText(at.pageId, { resizeTextBox: { at: at.start, frame } })]);
        return answer(session, n, [...new Set([at.start.object, at.end.object])]);
    },
});

/** A text box moved: the engine's `transformTextBox`. */
export const portableTransformTextBox = defineTool({
    name: "transform_text_box",
    description:
        "Moves the box the quoted text's paragraphs flow in on a PDF's page, with them, as one step to undo, " +
        "as dragging a text box does; text of other boxes in the same object stays. Returns the text objects it " +
        "holds, as list_objects lists them now.",
    input: z.strictObject({
        ...quoted,
        dx: z.number().describe("How far across, in points: to the right as the page shows, or left for less than 0."),
        dy: z.number().describe("How far down, in points: down as the page shows, or up for less than 0."),
    }),
    output: objectsNow,
    errors: ["no_page", "no_match", "ambiguous"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const {
            page: n,
            quote,
            occurrence,
            dx,
            dy,
        } = input as {
            page: number;
            quote: string;
            occurrence?: number;
            dx: number;
            dy: number;
        };
        const at = quoteOn(session, n, quote, occurrence);
        const { page } = pageNamed(session, n);
        const move = moveOn(page, dx, dy);
        const delta = { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: move.dx, translateY: move.dy };
        executeAll(session, [onText(at.pageId, { transformTextBox: { at: at.start, delta } })]);
        return answer(session, n, [...new Set([at.start.object, at.end.object])]);
    },
});
