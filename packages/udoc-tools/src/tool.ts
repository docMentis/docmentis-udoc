import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";

/**
 * A JSON Schema, in the part of the standard the tools use: what a tool takes,
 * and what the data of its result holds. A call's input is checked against its
 * tool's schema before the tool runs.
 */
export interface JsonSchema {
    readonly type?: "object" | "array" | "string" | "number" | "integer" | "boolean" | "null";
    readonly description?: string;
    /** An object's properties, each by its name. */
    readonly properties?: Readonly<Record<string, JsonSchema>>;
    /** The properties an object must have. */
    readonly required?: readonly string[];
    /** `false` when an object may have no property but its `properties`. */
    readonly additionalProperties?: boolean;
    /** What each of an array's items is. */
    readonly items?: JsonSchema;
    /** The values allowed, when only these are. */
    readonly enum?: readonly (string | number | boolean | null)[];
}

/** The JSON Schema of an object, which a tool's input and its result's data are. */
export interface ObjectSchema extends JsonSchema {
    readonly type: "object";
}

/**
 * A tool as its callers see it: what a model is told about it, or a program
 * reads, before calling it. It has the shape of an entry in MCP's tool list;
 * the Claude API's `tools` take the same, with `inputSchema` named
 * `input_schema`.
 */
export interface ToolDefinition {
    /** The name a call gives the tool: lowercase words joined by `_`. */
    readonly name: string;
    /** What the tool does and when to use it, written for the model that calls it. */
    readonly description: string;
    /** The input the tool takes: a JSON object. */
    readonly inputSchema: ObjectSchema;
    /** What the `data` of the tool's result holds, when it has any. */
    readonly outputSchema?: ObjectSchema;
    /**
     * Whether the tool only reads the document. For a document open read-only,
     * as in the viewer, a host lists only these.
     */
    readonly readOnly: boolean;
}

/** What a call to a tool returns. */
export interface ToolResult {
    /** What the tool did or found, as text for a model to read. */
    readonly text: string;
    /** The same as data, as the tool's `outputSchema` describes it, for a program to read. */
    readonly data?: Readonly<Record<string, unknown>>;
    /** Set when the tool did nothing: `text` says why, and what to do instead. */
    readonly isError?: boolean;
}

/**
 * A tool: its definition, the doc types it works on, and what runs it, in the
 * worker that holds the session. `run` gets input its schema has checked.
 */
export interface Tool extends ToolDefinition {
    readonly docTypes: readonly UDocType[];
    run(session: WasmSession, input: Record<string, unknown>): ToolResult | Promise<ToolResult>;
}

/**
 * A failure a tool reports instead of a result, worded so a model can act on
 * it: what was wrong, and what to do instead. The caller gets it as a result
 * with `isError` set. Anything else a tool throws is a fault, thrown on.
 */
export class ToolError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ToolError";
    }
}
