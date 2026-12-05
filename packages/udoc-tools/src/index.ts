import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";

import { callIn } from "./call.ts";
import { TOOLS } from "./catalog.ts";
import { listIn } from "./list.ts";
import type { ToolListOptions } from "./list.ts";
import type { ToolDefinition, ToolResult } from "./tool.ts";

export type { ToolListOptions } from "./list.ts";
export type { JsonSchema, ObjectSchema } from "./schema.ts";
export type { ToolDefinition, ToolResult } from "./tool.ts";

/**
 * The tools for a document of `docType`: what a host gives a model, as the
 * Claude API's `tools` or MCP's `tools/list`, or a program reads before calling
 * one. Runs anywhere: it needs no session.
 */
export function listTools(docType: UDocType, options: ToolListOptions = {}): ToolDefinition[] {
    return listIn(TOOLS, docType, options);
}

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
export function callTool(session: WasmSession, name: string, input: unknown): Promise<ToolResult> {
    return callIn(TOOLS, session, name, input);
}
