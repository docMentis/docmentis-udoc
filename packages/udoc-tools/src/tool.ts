import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";
import type * as z from "zod";

/** A tool. It runs in the worker that holds the session. */
export interface Tool<Input extends z.ZodObject = z.ZodObject> {
    /** Its name: lowercase words joined by `_`. */
    readonly name: string;
    /** What it does and when to use it, written for the model. */
    readonly description: string;
    /**
     * Its input, a `z.strictObject`, so a key the model gets wrong is refused
     * rather than dropped. A call's input is checked against it before `run`.
     */
    readonly input: Input;
    /** Whether it only reads the document. */
    readonly readOnly: boolean;
    /** The doc types it works on. */
    readonly docTypes: readonly UDocType[];
    run(session: WasmSession, input: z.infer<Input>): ToolResult | Promise<ToolResult>;
}

/** What a call returns. */
export interface ToolResult {
    /** For the model to read. */
    readonly text: string;
    /** Set when the tool did nothing; `text` says why. */
    readonly isError?: boolean;
}

/** Types a tool's `run` by its `input`. */
export function defineTool<Input extends z.ZodObject>(tool: Tool<Input>): Tool<Input> {
    return tool;
}

/** A failure for the model to act on. The caller gets it as a result with `isError` set. */
export class ToolError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ToolError";
    }
}
