import type { UDocType } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { TOOLS } from "./catalog.ts";
import { withVersion } from "./version.ts";

/**
 * A tool as a model or a program sees it: an entry in MCP's tool list, and,
 * without `outputSchema` and with `inputSchema` named `input_schema`, in the
 * Claude API's `tools`.
 */
export interface ToolDefinition {
    readonly name: string;
    readonly description: string;
    /** The JSON Schema of the input the tool takes. */
    readonly inputSchema: z.core.JSONSchema.ObjectSchema;
    /** The JSON Schema of what the tool returns. */
    readonly outputSchema: z.core.JSONSchema.ObjectSchema;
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
        ({ name, description, input, output, readOnly }) => ({
            name,
            description,
            inputSchema: z.toJSONSchema(input, { io: "input" }) as z.core.JSONSchema.ObjectSchema,
            outputSchema: z.toJSONSchema(withVersion(output), { io: "output" }) as z.core.JSONSchema.ObjectSchema,
            readOnly,
        }),
    );
}
