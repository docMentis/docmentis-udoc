import type { TextCommand, TextStoryPointer, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type Range, type RangeGiven, type TextAt, capital, pointer, rangeIn } from "./address.ts";
import { ToolError } from "./error.ts";
import { replacing, rewriting } from "./text.ts";
import { type FormatProperties, patches } from "./text-format.ts";

/** Runs each of `commands`, as one step to undo. */
export function executeAll(session: WasmSession, commands: readonly UDocCommand[]): void {
    session.beginUndoGroup();
    try {
        for (const command of commands) session.execute(command);
    } finally {
        session.endUndoGroup();
    }
}

/** What a tool that writes text returns: where the text it wrote is now. */
export const written = z.object({
    start: pointer.describe("Where the text it wrote starts, for an address after."),
    end: pointer.describe("Where it ends."),
});

/** Whether `given` names part of a text, rather than all of it. */
export function partOf(given: RangeGiven): boolean {
    return given.start !== undefined || given.end !== undefined || given.quote !== undefined;
}

/**
 * Sets the text `at` holds, the range of it `given` means, to `text`, a
 * paragraph per line, as one step to undo: all of it keeping each paragraph's
 * format, in order, and part of it taking the format where it starts. A shape
 * with no text yet, which `add` gives some, gets it. Resolves with where the
 * text is now. Rejects as `rangeIn` does, and with a `no_text` `ToolError` for
 * part of a text there isn't.
 */
export function settingText(
    session: WasmSession,
    at: TextAt & { readonly add?: ((command: TextCommand) => UDocCommand) | undefined },
    given: RangeGiven,
    text: string,
): Range {
    const length = Array.from(text.replace(/\r\n?/gu, "\n")).length;
    const { story } = at;
    if (!story) {
        if (partOf(given)) throw new ToolError("no_text", `${capital(at.name)} is empty: set all of it.`);
        if (text !== "" && at.add) session.execute(at.add(rewriting(undefined, text)));
        return { start: { offset: 0 }, end: { offset: length } };
    }
    if (!partOf(given)) {
        session.execute(at.edit(rewriting(story, text)));
        return { start: { offset: 0 }, end: { offset: length } };
    }
    const range = rangeIn(story, at.name, given);
    session.execute(at.edit(replacing(story, range, text)));
    return { start: range.start, end: atOffset(range.start, range.start.offset + length) };
}

/**
 * The commands setting `properties` on the range of `at`'s text `given`
 * means, all of it, its last paragraph's end too, where it gives none.
 * Rejects as `rangeIn` does, and with a `no_text` `ToolError` for a text
 * there isn't.
 */
export function formatting(at: TextAt, given: RangeGiven, properties: FormatProperties): UDocCommand[] {
    if (!at.story)
        throw new ToolError("no_text", `${capital(at.name)} isn't there yet: set_text gives the shape text first.`);
    const { start, end } = rangeIn(at.story, at.name, given, true);
    return patches({ start: start.offset, end: end.offset }, properties).map((command) => at.edit(command));
}

/** A pointer `offset` into the text `like` points into, in the markup it's in. */
function atOffset(like: TextStoryPointer, offset: number): TextStoryPointer {
    return like.markup !== undefined ? { offset, markup: like.markup } : { offset };
}
