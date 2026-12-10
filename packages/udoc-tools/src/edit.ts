import type { RevisionContext, UDocCommand, UDocOutcome, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type RangeGiven, pointer } from "./address.ts";
import { recorded } from "./track.ts";

/**
 * Runs each of `commands`, as one step to undo, each recorded as a tracked
 * change in `revision` where it's given, and gives back what each did.
 * Rejects with an `untrackable` `ToolError` for a command Track Changes
 * can't record, before any runs.
 */
export function executeAll(
    session: WasmSession,
    commands: readonly UDocCommand[],
    revision?: RevisionContext,
): (UDocOutcome | undefined)[] {
    const run = revision ? commands.map((command) => recorded(command, revision)) : commands;
    return inOneStep(session, () => run.map((command) => session.execute(command)));
}

/**
 * Runs `command`, recorded as a tracked change in `revision` where it's
 * given, and gives back what it did. Rejects as {@link executeAll} does.
 */
export function execute(
    session: WasmSession,
    command: UDocCommand,
    revision?: RevisionContext,
): UDocOutcome | undefined {
    return session.execute(revision ? recorded(command, revision) : command);
}

/** Runs `edit`, whatever commands it runs one step to undo, and gives back what it returns. */
export function inOneStep<T>(session: WasmSession, edit: () => T): T {
    session.beginUndoGroup();
    try {
        return edit();
    } finally {
        session.endUndoGroup();
    }
}

/** What a tool that writes text returns: where the text it wrote is now. */
export const written = z.object({
    start: pointer.describe(
        "Where the text it wrote starts, for an address after: a tracked change's struck text before it, which a " +
            "quote reads as nothing, included.",
    ),
    end: pointer.describe("Where it ends."),
});

/** Whether `given` names part of a text, rather than all of it. */
export function partOf(given: RangeGiven): boolean {
    return given.start !== undefined || given.end !== undefined || given.quote !== undefined;
}
