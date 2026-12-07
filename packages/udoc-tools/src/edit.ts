import type { UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type RangeGiven, pointer } from "./address.ts";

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
