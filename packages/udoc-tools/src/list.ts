import type { UDocType } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { TOOLS } from "./catalog.ts";

/**
 * A tool as a model or a program sees it: an entry in MCP's tool list, and in
 * the Claude API's `tools` with `inputSchema` named `input_schema`.
 */
export interface ToolDefinition {
    readonly name: string;
    readonly description: string;
    /** The JSON Schema of the input the tool takes. */
    readonly inputSchema: z.core.JSONSchema.ObjectSchema;
    /** Whether the tool only reads the document. */
    readonly readOnly: boolean;
}

/** Which of a document's tools to list. */
export interface ToolListOptions {
    /** Only the tools that only read the document, as for the viewer. */
    readonly readOnly?: boolean;
}

/** The tools for a document of `docType`, for a host to give a model. Needs no session. */
export function listTools(docType: UDocType, options: ToolListOptions = {}): ToolDefinition[] {
    return TOOLS.filter((tool) => tool.docTypes.includes(docType) && (options.readOnly !== true || tool.readOnly)).map(
        ({ name, description, input, readOnly }) => ({
            name,
            description,
            inputSchema: z.toJSONSchema(input, { io: "input" }) as z.core.JSONSchema.ObjectSchema,
            readOnly,
        }),
    );
}
