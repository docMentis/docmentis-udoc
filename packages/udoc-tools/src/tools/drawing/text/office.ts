import type {
    TextBlock,
    TextCommand,
    TextStory,
    TextStoryPointer,
    UDocCommand,
    UDocSelection,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type Range, type RangeGiven, type TextAt, capital, rangeIn } from "../../../address.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { formatAt, rewriting, storyEnd } from "../../../text.ts";

/**
 * How an Office document of one doc type names its texts, which the text
 * tools, each defined once, act on alike: as the engine's text commands are
 * one set, each doc type running them on the texts it holds.
 */
export interface OfficeText<
    Address extends z.ZodRawShape = z.ZodRawShape,
    Paragraph extends { text: z.ZodString } = { text: z.ZodString },
    Code extends string = string,
    Properties extends z.ZodRawShape = z.ZodRawShape,
> {
    /** Its doc type. */
    readonly docType: "presentation" | "wordprocessing";
    /** The fields of a tool's input that say which text it acts on. */
    readonly address: Address;
    /** The fields of a paragraph a tool writes: its text, and its style where the document has styles. */
    readonly paragraph: Paragraph;
    /** Where a text is, as a description says it: `a shape's, a table cell's with …`. */
    readonly where: string;
    /** What a tool given no range takes all of, as a description says it: `all of it`. */
    readonly all: string;
    /** The tool that reads its texts, as a description names it: `read_slides`. */
    readonly reads: string;
    /** What a description says of text written, where there's something to say: whether it fits. */
    readonly written: string;
    /** The codes of the `ToolError`s finding a text rejects with. */
    readonly errors: readonly Code[];
    /**
     * The paragraph properties its paragraphs take, by name: those of text
     * laid out in pages too, how a paragraph breaks across them, where it is.
     */
    readonly paragraphProperties: Properties;
    /** The text `address` names, as it is now. */
    textAt(session: WasmSession, address: z.output<z.ZodObject<Address>>): OfficeTextAt;
    /**
     * Whether a tool given no range of the text `address` names takes all of
     * it: not a Word section's, which is all of its body.
     */
    whole(address: z.output<z.ZodObject<Address>>): boolean;
    /**
     * The id of the paragraph style `name` names, where the document has
     * styles. Rejects with a `no_style` `ToolError` for one it hasn't.
     */
    style?(session: WasmSession, name: string): string;
    /**
     * The address of the text `selection` selects, and the range it runs
     * between, as a search match's selection gives it. Undefined for one no
     * address names, such as a header's text.
     */
    addressOf(session: WasmSession, selection: UDocSelection): (z.output<z.ZodObject<Address>> & Range) | undefined;
}

/** A text an address names, and for a shape without text, the command giving it some. */
export interface OfficeTextAt extends TextAt {
    /** `command`, run to give the shape text, where it has none yet. */
    readonly add?: ((command: TextCommand) => UDocCommand) | undefined;
}

/** A paragraph a tool writes: its text, and the name of its style, where it gives one. */
export interface Written {
    readonly text: string;
    readonly style?: string | undefined;
}

/** How a description says which part of a text a tool acts on, as `office`'s reads give it. */
export function partSaid(office: OfficeText): string {
    return `the text between \`start\` and \`end\`, or that \`quote\` says in it, as ${office.reads} or find_text gives it`;
}

/** How a description says which paragraphs of a text a tool acts on, in `office`'s documents. */
export function paragraphsSaid(office: OfficeText): string {
    return (
        `each paragraph touched by ${partSaid(office)}, in ${office.where}, or the one a place is in for an ` +
        "empty range"
    );
}

/** The address `input` gives, its fields of `office`'s address alone. */
export function addressIn<Address extends z.ZodRawShape>(
    office: { address: Address },
    input: object,
): z.output<z.ZodObject<Address>> {
    const given = input as Record<string, unknown>;
    const fields = Object.keys(office.address).filter((key) => given[key] !== undefined);
    return Object.fromEntries(fields.map((key) => [key, given[key]])) as z.output<z.ZodObject<Address>>;
}

/** The range `input` gives of a text. */
export function rangeGivenIn(input: object): RangeGiven {
    const { start, end, quote } = input as RangeGiven;
    return { start, end, quote };
}

/**
 * The text `input` names, and the offsets of the part of it `input` means,
 * whose properties a tool sets: all of it, its last paragraph's end too, as
 * all of it selected is, where it gives no range. Rejects as `office.textAt`
 * and `rangeIn` do, and with a `no_text` `ToolError` for a text there isn't.
 */
export function propertiesAt(
    session: WasmSession,
    office: OfficeText,
    input: object,
): { at: OfficeTextAt; range: { start: number; end: number } } {
    const at = office.textAt(session, addressIn(office, input));
    const story = storyOf(at, "insert_text gives it text first.");
    const { start, end } = rangeIn(story, at.name, rangeGivenIn(input), true);
    return { at, range: { start: start.offset, end: end.offset } };
}

/** The codes of the `ToolError`s a range of a text rejects with. */
export const RANGE_ERRORS = ["bad_range", "no_match", "ambiguous", "stale"] as const;

/** The paragraphs a tool writes, as its input takes them, in `office`'s documents. */
export function paragraphsIn<Paragraph extends { text: z.ZodString }>(office: { paragraph: Paragraph }) {
    return z.array(z.strictObject(office.paragraph)).min(1).max(500).describe("The paragraphs, in order.");
}

/** `given`, a line of each a paragraph of its own, in its style. */
export function linesOf(given: readonly Written[]): Written[] {
    return given.flatMap(({ text, style }) =>
        text
            .replace(/\r\n?/gu, "\n")
            .split("\n")
            .map((line) => ({ text: line, style })),
    );
}

/** `at`'s story. Rejects with a `no_text` `ToolError` where it has none, saying `what` to do. */
export function storyOf(at: OfficeTextAt, what: string): TextStory {
    if (!at.story) throw new ToolError("no_text", `${capital(at.name)} is empty: ${what}`);
    return at.story;
}

/**
 * Writes `lines` in place of `range` of `at`'s text, as one step to undo, as
 * pasting them does: the first joins the text before the range, keeping its
 * paragraph, and the last the text after it, each after the first starting a
 * paragraph, all in the format where the range starts. A line with a style is
 * put in it after, as the style gallery puts its paragraph. Resolves with
 * where the lines are. Rejects as `office.style` does, before anything changes.
 */
export function splicing(
    session: WasmSession,
    office: OfficeText,
    at: OfficeTextAt & { readonly story: TextStory },
    range: Range,
    lines: readonly Written[],
): Range {
    const { commands, written } = splice(session, office, at, range, lines);
    executeAll(session, commands);
    return written;
}

/**
 * The commands writing `lines` in place of `range` of `at`'s text, as
 * `splicing` writes them, and where they'll be. Rejects as `office.style`
 * does.
 */
export function splice(
    session: WasmSession,
    office: OfficeText,
    at: OfficeTextAt & { readonly story: TextStory },
    range: Range,
    lines: readonly Written[],
): { commands: UDocCommand[]; written: Range } {
    const styles = stylesOf(session, office, lines);
    const fragment = { blocks: lines.length === 1 && lines[0]!.text === "" ? [] : blocksAt(at.story, range, lines) };
    const start = range.start.offset;
    const commands = [
        at.edit({ replaceText: { range, fragment } }),
        ...restyling(start, lines, styles).map((command) => at.edit(command)),
    ];
    return { commands, written: { start: range.start, end: atOffset(range.start, start + lengthOf(lines)) } };
}

/**
 * Writes `lines` in place of all of `at`'s text, or as the text of a shape
 * that has none, as one step to undo: each paragraph in the format of the one
 * in its place, the last in the last's, and a line with a style put in it
 * after. Resolves with where the lines are.
 */
export function rewritingAll(
    session: WasmSession,
    office: OfficeText,
    at: OfficeTextAt,
    lines: readonly Written[],
): Range {
    const styles = stylesOf(session, office, lines);
    const text = lines.map(({ text }) => text).join("\n");
    const commands: UDocCommand[] = [];
    if (at.story) commands.push(at.edit(rewriting(at.story, text)));
    else if (at.add && text !== "") commands.push(at.add(rewriting(undefined, text)));
    else if (!at.add) throw new ToolError("no_text", `${capital(at.name)} holds no text.`);
    if (commands.length > 0) commands.push(...restyling(0, lines, styles).map((command) => at.edit(command)));
    executeAll(session, commands);
    return { start: { offset: 0 }, end: { offset: lengthOf(lines) } };
}

/** The ids of the styles `lines` are in, where `office` has styles: undefined for a line with none. */
function stylesOf(session: WasmSession, office: OfficeText, lines: readonly Written[]): (string | undefined)[] {
    return lines.map(({ style }) => (style !== undefined && office.style ? office.style(session, style) : undefined));
}

/** The commands putting each of `lines`, written from `start`, in its style, where it has one. */
function restyling(start: number, lines: readonly Written[], styles: readonly (string | undefined)[]): TextCommand[] {
    const commands: TextCommand[] = [];
    let offset = start;
    lines.forEach(({ text }, index) => {
        const length = Array.from(text).length;
        const style = styles[index];
        if (style !== undefined) {
            commands.push({ applyParagraphStyle: { range: { start: offset, end: offset + length }, style } });
        }
        offset += length + 1;
    });
    return commands;
}

/**
 * `lines` as paragraphs, in the format of `story`'s text where `range` starts:
 * its character's, else the one's before it, and its paragraph's. The engine
 * keeps the paragraph at each end of what's replaced, so the first joins the
 * text before and the last the text after.
 */
function blocksAt(story: TextStory, range: Range, lines: readonly Written[]): TextBlock[] {
    const { paragraph, characters } = formatAt(story, range.start.offset);
    const mark = paragraph?.end !== undefined && paragraph.end !== "none" ? paragraph.end.mark.properties : characters;
    return lines.map(({ text }) => ({
        paragraph: {
            properties: paragraph?.properties ?? { props: [] },
            end: { mark: { properties: mark } },
            spans: text ? [{ regular: { properties: characters, text } }] : [],
        },
    }));
}

/** `range` of `story` short of its last paragraph's end, which a text keeps, as all of it selected leaves it. */
export function keepingLast(story: TextStory, range: Range): Range {
    const last = storyEnd(story);
    const kept = (pointer: TextStoryPointer): TextStoryPointer => (pointer.offset > last ? { offset: last } : pointer);
    return { start: kept(range.start), end: kept(range.end) };
}

/** How long `lines` are, as the engine counts: their characters, and a paragraph's end between each. */
function lengthOf(lines: readonly Written[]): number {
    return lines.reduce((sum, { text }) => sum + Array.from(text).length, 0) + lines.length - 1;
}

/** A pointer `offset` into the text `like` points into, in the markup it's in. */
function atOffset(like: TextStoryPointer, offset: number): TextStoryPointer {
    return like.markup !== undefined ? { offset, markup: like.markup } : { offset };
}
