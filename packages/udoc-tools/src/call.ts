import type { WasmSession } from "@docmentis/udoc-wasm";

import { problemWith } from "./schema.ts";
import { ToolError } from "./tool.ts";
import type { Tool, ToolResult } from "./tool.ts";

/** Call the tool `name` among `tools` on `session`'s document. */
export async function callIn(
    tools: readonly Tool[],
    session: WasmSession,
    name: string,
    input: unknown,
): Promise<ToolResult> {
    const docType = session.docType();
    if (docType === undefined) return failure("No document is open.");
    const available = tools.filter((tool) => tool.docTypes.includes(docType));
    const tool = available.find((candidate) => candidate.name === name);
    if (tool === undefined) {
        const names = available.map((candidate) => `\`${candidate.name}\``);
        const offered = names.length === 0 ? "It has none." : `Its tools are ${names.join(", ")}.`;
        return failure(`There is no tool \`${name}\` for this document. ${offered}`);
    }
    const problem = problemWith(tool.inputSchema, input);
    if (problem !== undefined) return failure(`${problem}.`);
    try {
        return await tool.run(session, input as Record<string, unknown>);
    } catch (error) {
        if (error instanceof ToolError) return failure(error.message);
        throw error;
    }
}

function failure(text: string): ToolResult {
    return { text, isError: true };
}
