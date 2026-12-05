import type { UDocType } from "@docmentis/udoc-wasm";

import type { Tool, ToolDefinition } from "./tool.ts";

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
    return tools
        .filter((tool) => tool.docTypes.includes(docType) && (options.readOnly !== true || tool.readOnly))
        .map(({ name, description, inputSchema, outputSchema, readOnly }) => ({
            name,
            description,
            inputSchema,
            ...(outputSchema === undefined ? {} : { outputSchema }),
            readOnly,
        }));
}
