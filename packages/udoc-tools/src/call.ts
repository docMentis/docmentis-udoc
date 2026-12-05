import type { WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { TOOLS } from "./catalog.ts";
import { ToolError } from "./tool.ts";
import type { ToolResult } from "./tool.ts";

/**
 * Run the tool `name` on the document `session` holds, with the `input` a model
 * or a program gave it. Runs where the session is, in its worker.
 *
 * A failure the caller can act on comes back as a result with `isError` set,
 * its `text` saying what was wrong: no such tool for the document, input its
 * schema doesn't take, or what the tool itself found wrong. Anything else, such
 * as the engine failing, is thrown.
 *
 * A tool edits through the session as any edit does, so after one that writes,
 * the host does what it does after an edit.
 */
export async function callTool(session: WasmSession, name: string, input: unknown): Promise<ToolResult> {
    const docType = session.docType();
    if (docType === undefined) return failure("No document is open.");
    const available = TOOLS.filter((tool) => tool.docTypes.includes(docType));
    const tool = available.find((candidate) => candidate.name === name);
    if (tool === undefined) {
        const names = available.map((candidate) => `\`${candidate.name}\``);
        const offered = names.length === 0 ? "It has none." : `Its tools are ${names.join(", ")}.`;
        return failure(`There is no tool \`${name}\` for this document. ${offered}`);
    }
    const parsed = tool.input.safeParse(input);
    if (!parsed.success) return failure(z.prettifyError(parsed.error));
    try {
        return await tool.run(session, parsed.data);
    } catch (error) {
        if (error instanceof ToolError) return failure(error.message);
        throw error;
    }
}

function failure(text: string): ToolResult {
    return { text, isError: true };
}
