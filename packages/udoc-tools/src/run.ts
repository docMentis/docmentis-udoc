import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";

import { problemWith } from "./schema.ts";
import { ToolError } from "./tool.ts";
import type { Tool, ToolDefinition, ToolResult } from "./tool.ts";

/** Which of a document's tools to list. */
export interface ToolListOptions {
    /**
     * Only the tools that only read the document, for one open read-only, as
     * in the viewer. Nothing stops a call to another: this decides only what
     * is offered.
     */
    readonly readOnly?: boolean;
}

/** The definitions of the `tools` for a document of `docType`. */
export function listIn(tools: readonly Tool[], docType: UDocType, options: ToolListOptions): ToolDefinition[] {
    return toolsOf(tools, docType)
        .filter((tool) => options.readOnly !== true || tool.readOnly)
        .map(({ name, description, inputSchema, outputSchema, readOnly }) => ({
            name,
            description,
            inputSchema,
            ...(outputSchema === undefined ? {} : { outputSchema }),
            readOnly,
        }));
}

/** Run the tool `name` among `tools` on `session`'s document. */
export async function callIn(
    tools: readonly Tool[],
    session: WasmSession,
    name: string,
    input: unknown,
): Promise<ToolResult> {
    const docType = session.docType();
    if (docType === undefined) return failure("No document is open.");
    const available = toolsOf(tools, docType);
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

function toolsOf(tools: readonly Tool[], docType: UDocType): Tool[] {
    return tools.filter((tool) => tool.docTypes.includes(docType));
}

function failure(text: string): ToolResult {
    return { text, isError: true };
}
