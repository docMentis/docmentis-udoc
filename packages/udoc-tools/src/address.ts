import type {
    TextCommand,
    TextSelection,
    TextStory,
    TextStoryPointer,
    UDocCommand,
    UDocSelection,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "./error.ts";
import { blockAt, equationSaying, occurrences, storyEnd, storyUnits } from "./text.ts";

/**
 * A place in a text, as the engine points at one: how far into the text it
 * is, and the markup it's in where that's at its edge. A tool gives one, and
 * takes it back as it was given.
 */
export const pointer = z.strictObject({
    offset: z.int().min(0).describe("How far into the text it is, as the engine counts."),
    markup: z.string().optional().describe("The markup it's in, such as a content control, where it's at its edge."),
});

/**
 * Where a text a tool gives back is, beside it, as `sourceUri` writes it:
 * what `toolContent` gives a model the text as a source with, for it to cite.
 */
export const source = z
    .string()
    .describe(
        "Where its text is, for a host to find it again and show it: a `udoc:text` URI naming the story it's " +
            "in by id, the range of it, its page or slide, and whether it's in the slide's speaker notes, as " +
            "`parseSource` reads it.",
    );

/**
 * A text a tool gives back, described as `what`, and where it is, beside it:
 * for a text a tool gives on its own, not as part of something it tells of
 * more, such as a table's cell.
 */
export function sourcedText(what: string) {
    return z.object({
        text: z.string().describe(what),
        source: source.optional().describe("Where its text is. Absent for one that says nothing."),
    });
}

/** What a tool takes of where in a text to act: a range of it, and the text it says there. */
export const range = {
    start: pointer
        .optional()
        .describe(
            "Where the text you mean starts, as a read, find_text or a selection gives it. Absent for its start.",
        ),
    end: pointer.optional().describe("Where it ends, as they give it. Absent for its end."),
    quote: z
        .string()
        .min(1)
        .optional()
        .describe(
            "The text you mean, as it reads: all that's between `start` and `end`, or a part of it, there once. " +
                "Checked before anything changes: where others' edits have moved it, it's found again where the " +
                "text says it once. Absent for all between `start` and `end`.",
        ),
};

/** A pointer as a tool's input gives it. */
export type PointerGiven = z.output<typeof pointer>;

/** Where in a text to act, as a tool's input gives it. */
export interface RangeGiven {
    readonly start?: PointerGiven | undefined;
    readonly end?: PointerGiven | undefined;
    readonly quote?: string | undefined;
}

/** `given` as the engine's pointer. */
export function pointerOf(given: PointerGiven): TextStoryPointer {
    return given.markup !== undefined ? { offset: given.offset, markup: given.markup } : { offset: given.offset };
}

/** A range of a text: the pointers it runs between. */
export interface Range {
    readonly start: TextStoryPointer;
    readonly end: TextStoryPointer;
}

/**
 * A text an address names, as it is now: its story, what it's called in a
 * message, and a text command run on it, wrapped as its container takes one.
 */
export interface TextAt {
    /** Its story. None for a shape that has no text yet. */
    readonly story: TextStory | undefined;
    /** What it is, as a message names it: `shape 0-5's text`. */
    readonly name: string;
    /** `command`, run on it. */
    edit(command: TextCommand): UDocCommand;
    /** `selection`, a selection in it, as the editor holds one: in what it's in, level by level. */
    select(selection: TextSelection): UDocSelection;
}

/**
 * The range of `story`, `name` in a message, that `given` means: between its
 * `start` and `end`, all of the text where either is absent, a paragraph's end
 * past its last character too with `marks`, as all of it selected is; narrowed
 * to its `quote`, which it must say there once. Where it doesn't say it there
 * at all, others' edits have moved it, and it's found where the text says it
 * once.
 *
 * Rejects with a `bad_range` `ToolError` for pointers that aren't in the text,
 * `ambiguous` for a quote said more than once there, `stale` for one moved
 * and not found again, and `no_match` for one the text doesn't say, or says
 * only in a part of an equation.
 */
export function rangeIn(story: TextStory, name: string, given: RangeGiven, marks = false): Range {
    const count = storyUnits(story).length;
    const start = given.start ? pointerOf(given.start) : { offset: 0 };
    const end = given.end ? pointerOf(given.end) : { offset: marks ? count : storyEnd(story) };
    if (start.offset > end.offset || end.offset > count) {
        throw new ToolError(
            "bad_range",
            `${capital(name)} runs from 0 to ${count}: ${start.offset} to ${end.offset} isn't in it. Give \`start\` ` +
                "and `end` as a read or find_text gives them.",
        );
    }
    const { quote } = given;
    if (quote === undefined) return { start, end };
    const there = occurrences(story, quote, { start: start.offset, end: end.offset });
    if (there.length === 1) {
        const [found] = there as [{ start: number; end: number }];
        // The range as given, where the quote is all of it, keeps its markup.
        if (found.start === start.offset && found.end === end.offset) return { start, end };
        return { start: pointerAt(story, found.start), end: pointerAt(story, found.end) };
    }
    if (there.length === 0) {
        const equation = equationSaying(story, quote, { start: start.offset, end: end.offset });
        if (equation !== undefined) {
            throw new ToolError(
                "no_match",
                `${capital(name)} says \`${quote}\` only in a part of the equation \`${equation}\`, which is one ` +
                    "thing in its text: quote all of it, and to change it, write all of the equation it's to be.",
            );
        }
    }
    const span =
        given.start !== undefined || given.end !== undefined ? ` between ${start.offset} and ${end.offset}` : "";
    if (there.length > 1) {
        throw new ToolError(
            "ambiguous",
            `${capital(name)} says \`${quote}\` ${there.length} times${span}. Give \`start\` and \`end\`, as ` +
                "find_text gives each place, to say which.",
        );
    }
    if (span === "") {
        throw new ToolError(
            "no_match",
            `${capital(name)} doesn't say \`${quote}\`, as written. Quote it as a read gives it, a line per paragraph.`,
        );
    }
    // Others' edits moved it: it's where the text says it once.
    const anywhere = occurrences(story, quote);
    if (anywhere.length === 1) {
        const [found] = anywhere as [{ start: number; end: number }];
        return { start: pointerAt(story, found.start), end: pointerAt(story, found.end) };
    }
    const elsewhere = anywhere.length > 1 ? `, and says it ${anywhere.length} times elsewhere` : " or anywhere else";
    throw new ToolError(
        "stale",
        `${capital(name)} doesn't say \`${quote}\`${span}${elsewhere}: it has changed since you read it. Read it again.`,
    );
}

/** The pointer at `offset` of `story`: in the markup the block it's in is in. */
export function pointerAt(story: TextStory, offset: number): TextStoryPointer {
    const markup = blockAt(story, offset)?.start.markup;
    return markup !== undefined ? { offset, markup } : { offset };
}

/** `a` and `b`, pointers into one text, in order: what a selection's anchor and focus run between. */
export function ordered(a: TextStoryPointer, b: TextStoryPointer): Range {
    return a.offset <= b.offset ? { start: a, end: b } : { start: b, end: a };
}

/** `text` with its first letter a capital. */
export function capital(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
}
