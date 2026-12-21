import type {
    RevisionContext,
    TextCharacterProperties,
    TextCommand,
    TextSpan,
    TextStory,
    TextStoryPointer,
    UDocCommand,
    UDocSelection,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type Range, type RangeGiven, type TextAt, capital, pointer, rangeIn } from "../../../address.ts";
import { execute, inOneStep } from "../../../edit.ts";
import { unitsWritten } from "../../../equation.ts";
import { ToolError } from "../../../error.ts";
import type { Stretch, TextRead } from "../../../read.ts";
import type { PageArea, Paged } from "../../../render.ts";
import { changedNow, substitutionsOutput } from "../../../settle.ts";
import { type Rewritten, linesIn, placesAfter, rewrites, storyEnd, writing } from "../../../text.ts";
import type { ToolContext } from "../../../tool.ts";
import { type Tracking, replacedIn } from "../../../track.ts";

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
    Read extends TextRead<unknown, unknown> = TextRead<unknown, unknown>,
    PropertiesRead extends TextRead<unknown, unknown> = TextRead<unknown, unknown>,
    Tracks extends Tracking = Tracking,
> {
    /** Its doc type. */
    readonly docType: "presentation" | "wordprocessing";
    /**
     * The fields its editing tools take and answer for Track Changes: a Word
     * document's `track` and `tracked`, none in a presentation, which has no
     * tracked changes.
     */
    readonly tracking: Tracks;
    /** The fields of a tool's input that say which text it acts on. */
    readonly address: Address;
    /** A text as its read gives it. */
    readonly text: z.ZodType<Read>;
    /** The fields of a paragraph a tool writes: its text, and its style where the document has styles. */
    readonly paragraph: Paragraph;
    /** Where a text is, as a description says it: `a shape's, a table cell's with …`. */
    readonly where: string;
    /** What a tool given no range takes all of, as a description says it: `all of it`. */
    readonly all: string;
    /** The tool that reads its texts, as a description names it: `read_slides`. */
    readonly reads: string;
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
     * The text `address` names, as its read gives it now, laid out: those of
     * its blocks `stretches` take in.
     */
    readText(session: WasmSession, address: z.output<z.ZodObject<Address>>, stretches: readonly Stretch[]): Read;
    /** A text read for its properties, as read_text_properties gives it. */
    readonly properties: z.ZodType<PropertiesRead>;
    /**
     * The text `address` names, read for its properties now, laid out: those
     * of its blocks `stretch` takes in.
     */
    readProperties(session: WasmSession, address: z.output<z.ZodObject<Address>>, stretch: Stretch): PropertiesRead;
    /** The pages its texts are laid out on, as render_text renders them, and what one is called. */
    readonly pages: Paged & { readonly noun: "slide" | "page" };
    /**
     * Where the blocks of the text `address` names from the one `range`
     * starts in to the one it ends in show, on each page that shows some of
     * the range, in order. Undefined for a text not laid out.
     */
    areas(
        session: WasmSession,
        address: z.output<z.ZodObject<Address>>,
        range: { start: number; end: number },
    ): PageArea[] | undefined;
    /** What render_text says of a text it can't render, as it isn't laid out: which aren't, and where to see them. */
    readonly unlaid: string;
    /**
     * Whether a tool given no range of the text `address` names takes all of
     * it: not a Word document's body, which is all of its text.
     */
    whole(address: z.output<z.ZodObject<Address>>): boolean;
    /**
     * The id of the paragraph style `name` names, where the document has
     * styles. Rejects with a `no_style` `ToolError` for one it hasn't.
     */
    style?(session: WasmSession, name: string): string;
    /** The fields insert_field writes in the doc type's text, by name. */
    readonly fields: Readonly<Record<string, OfficeField>>;
    /**
     * The address of the text `selection` selects, and the range it runs
     * between, as a search match's selection gives it. Undefined for one no
     * address names, such as a header's text.
     */
    addressOf(session: WasmSession, selection: UDocSelection): (z.output<z.ZodObject<Address>> & Range) | undefined;
}

/** The most characters of what an edit changed its answer gives back, as JSON: some 5,000 tokens. */
const CHANGED_LIMIT = 20_000;

/** How a description says what a tool that changes a text answers with, in `office`'s documents. */
export function textSaid(office: OfficeText): string {
    return `the paragraphs it changed, as ${office.reads} gives them now, laid out, and how their text fits its box`;
}

/**
 * The fields of what a tool that changes a text answers: the text, as
 * `office`'s read gives it, laid out, with the blocks it changed; and the
 * fonts that stood in for others.
 */
export function textNow<Read extends TextRead<unknown, unknown>>(
    office: OfficeText<z.ZodRawShape, { text: z.ZodString }, string, z.ZodRawShape, Read>,
) {
    return {
        text: office.text.describe(
            `The text it changed, as ${office.reads} gives it now, laid out: its \`at\`, how it fits its box, and ` +
                "its blocks from the one the change starts in to the one it ends in.",
        ),
        next: pointer
            .optional()
            .describe(
                "Where the blocks it changed go on, where this stopped short to keep its answer short: the start " +
                    `of the first it left out, which ${office.reads} reads from. Absent where it gave them all.`,
            ),
        substitutions: substitutionsOutput,
    };
}

/**
 * The text `address` names, as `office`'s read gives it once the pages it's
 * on are settled, after an edit: those of its blocks `stretches` take in, as
 * many as {@link CHANGED_LIMIT} holds, at least one, and where the rest go
 * on; and the fonts that stood in for others.
 */
export async function textChanged<Address extends z.ZodRawShape, Read extends TextRead<unknown, unknown>>(
    session: WasmSession,
    office: OfficeText<Address, { text: z.ZodString }, string, z.ZodRawShape, Read>,
    address: z.output<z.ZodObject<Address>>,
    stretches: readonly Stretch[],
    context: ToolContext,
) {
    return await changedNow(session, context, office.reads, () =>
        shortened(office.readText(session, address, stretches)),
    );
}

/**
 * `texts` with as many of their blocks, in order, as {@link CHANGED_LIMIT}
 * holds, at least one, each text with any; and how many it left out.
 */
export function shortenedAll<Read extends TextRead<unknown, unknown>>(
    texts: readonly Read[],
): { texts: Read[]; more?: number } {
    let size = 0;
    let given = 0;
    let more = 0;
    const kept = texts.flatMap((text) => {
        size += JSON.stringify({ ...text, blocks: [] }).length;
        const blocks = text.blocks.filter((block) => {
            size += JSON.stringify(block).length;
            if (size > CHANGED_LIMIT && given > 0) {
                more++;
                return false;
            }
            given++;
            return true;
        });
        return blocks.length > 0 ? [{ ...text, blocks }] : [];
    });
    return { texts: kept, ...(more > 0 ? { more } : {}) };
}

/** The stretch of a text `range` runs over, by offsets, whose blocks an edit's answer gives. */
export function stretchOf(range: { start: number | { offset: number }; end: number | { offset: number } }): Stretch {
    const offset = (place: number | { offset: number }) => (typeof place === "number" ? place : place.offset);
    return { from: offset(range.start), to: offset(range.end) };
}

/** `text` with as many of its blocks as `limit` characters of JSON hold, at least one, and where the rest go on. */
export function shortened<Read extends TextRead<unknown, unknown>>(
    text: Read,
    limit = CHANGED_LIMIT,
): { text: Read; next?: { offset: number } } {
    let size = JSON.stringify({ ...text, blocks: [] }).length;
    const kept = text.blocks.findIndex((block, index) => (size += JSON.stringify(block).length) > limit && index > 0);
    if (kept < 0) return { text };
    const next = (text.blocks[kept] as { start: { offset: number } }).start;
    return { text: { ...text, blocks: text.blocks.slice(0, kept) }, next: { offset: next.offset } };
}

/** A field insert_field writes, as a doc type spells it. */
export interface OfficeField {
    /** What it shows, as a description says it: `the number of the page it's on`. */
    readonly said: string;
    /**
     * It, as the spans the engine writes it with, in the character format
     * `characters`, each id it takes one `mint` gives.
     */
    spans(characters: TextCharacterProperties, mint: () => string): TextSpan[];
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

/** A line a tool writes, a paragraph of its own: its units, and the name of its style, where it has one. */
export interface Line {
    readonly units: readonly string[];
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

/** `given`, a line of each a paragraph of its own, in its style. Rejects as `unitsWritten` does. */
export function linesOf(given: readonly Written[]): Line[] {
    return given.flatMap(({ text, style }) => linesIn(unitsWritten(text)).map((units) => ({ units, style })));
}

/** The units of `lines`, one after another, a line's end between two. */
function unitsOf(lines: readonly Line[]): string[] {
    return lines.flatMap(({ units }, index) => (index > 0 ? ["\n", ...units] : units));
}

/** `at`'s story. Rejects with a `no_text` `ToolError` where it has none, saying `what` to do. */
export function storyOf(at: OfficeTextAt, what: string): TextStory {
    if (!at.story) throw new ToolError("no_text", `${capital(at.name)} is empty: ${what}`);
    return at.story;
}

/**
 * Writes `lines` in place of `range` of `at`'s text, as one step to undo, as
 * editing what they change does: what the range reads and `lines` keep stays
 * as it is, and each stretch they change is typed over, in the format where
 * it lands, each recorded as a tracked change in `revision` where it's given.
 * The first line joins the text before the range, keeping its paragraph, and
 * the last the text after it. A line with a style is put in it after, as the
 * style gallery puts its paragraph. Resolves with where the lines are. Rejects
 * as `office.style` does, before anything changes.
 */
export function splicing(
    session: WasmSession,
    office: OfficeText,
    at: OfficeTextAt & { readonly story: TextStory },
    range: Range,
    lines: readonly Line[],
    revision?: RevisionContext,
): Range {
    return inOneStep(session, () => spliced(session, office, at, range, lines, revision).written);
}

/**
 * Writes `lines` in place of `range` of `at`'s text, as {@link splicing}
 * does, in whatever step to undo runs it; and how far the text after the
 * range moved. Rejects as `office.style` does, before anything changes.
 */
export function spliced(
    session: WasmSession,
    office: OfficeText,
    at: OfficeTextAt & { readonly story: TextStory },
    range: Range,
    lines: readonly Line[],
    revision?: RevisionContext,
): { written: Range; moved: number } {
    const styles = stylesOf(session, office, lines);
    const stretch = { start: range.start.offset, end: range.end.offset };
    // The last first, each where it landed: as its outcome says, or as a plain replace lands it, where it says none.
    const rewritten = rewrites(at.story, stretch, unitsOf(lines))
        .map((rewrite): Rewritten => {
            const { start, end } = rewrite.range;
            // A pointer at an end of the range is in the markup it names there.
            const pointers = {
                start: start === stretch.start ? range.start : { offset: start },
                end: end === stretch.end ? range.end : { offset: end },
            };
            const command = at.edit({ replaceText: { ...rewrite.command.replaceText, range: pointers } });
            const replaced = replacedIn(execute(session, command, revision));
            const inserted = replaced?.inserted ?? { start, end: start + rewrite.units.length };
            const gone = replaced?.deleted ?? end - start;
            return { rewrite, inserted, moved: inserted.end - inserted.start - gone };
        })
        .reverse();
    const moved = rewritten.reduce((sum, { moved: by }) => sum + by, 0);
    if (styles.some((style) => style !== undefined)) {
        const places = placesAfter(at.story, stretch, rewritten);
        let from = 0;
        lines.forEach(({ units }, index) => {
            const style = styles[index];
            const to = from + units.join("").length;
            if (style !== undefined) {
                const command = { applyParagraphStyle: { range: { start: places[from]!, end: places[to]! }, style } };
                execute(session, at.edit(command), revision);
            }
            from = to + 1;
        });
    }
    return { written: { start: range.start, end: atOffset(range.start, stretch.end + moved) }, moved };
}

/**
 * Writes `lines` in place of all of `at`'s text, as {@link splicing} does, or
 * as the text of a shape that has none, a line with a style put in it after,
 * as one step to undo, recorded as a tracked change in `revision` where it's
 * given. Resolves with where the lines are.
 */
export function rewritingAll(
    session: WasmSession,
    office: OfficeText,
    at: OfficeTextAt,
    lines: readonly Line[],
    revision?: RevisionContext,
): Range {
    if (at.story) {
        const all = { start: { offset: 0 }, end: { offset: storyEnd(at.story) } };
        return splicing(session, office, at as OfficeTextAt & { story: TextStory }, all, lines, revision);
    }
    const styles = stylesOf(session, office, lines);
    const units = unitsOf(lines);
    if (!at.add) throw new ToolError("no_text", `${capital(at.name)} holds no text.`);
    const add = at.add;
    if (units.length > 0) {
        inOneStep(session, () => {
            execute(session, add(writing(units)), revision);
            for (const command of restyling(0, lines, styles)) execute(session, at.edit(command), revision);
        });
    }
    return { start: { offset: 0 }, end: { offset: units.length } };
}

/** The ids of the styles `lines` are in, where `office` has styles: undefined for a line with none. */
function stylesOf(session: WasmSession, office: OfficeText, lines: readonly Line[]): (string | undefined)[] {
    return lines.map(({ style }) => (style !== undefined && office.style ? office.style(session, style) : undefined));
}

/** The commands putting each of `lines`, written from `start`, in its style, where it has one. */
function restyling(start: number, lines: readonly Line[], styles: readonly (string | undefined)[]): TextCommand[] {
    const commands: TextCommand[] = [];
    let offset = start;
    lines.forEach(({ units: { length } }, index) => {
        const style = styles[index];
        if (style !== undefined) {
            commands.push({ applyParagraphStyle: { range: { start: offset, end: offset + length }, style } });
        }
        offset += length + 1;
    });
    return commands;
}

/** `range` of `story` short of its last paragraph's end, which a text keeps, as all of it selected leaves it. */
export function keepingLast(story: TextStory, range: Range): Range {
    const last = storyEnd(story);
    const kept = (pointer: TextStoryPointer): TextStoryPointer => (pointer.offset > last ? { offset: last } : pointer);
    return { start: kept(range.start), end: kept(range.end) };
}

/** A pointer `offset` into the text `like` points into, in the markup it's in. */
function atOffset(like: TextStoryPointer, offset: number): TextStoryPointer {
    return like.markup !== undefined ? { offset, markup: like.markup } : { offset };
}
