import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";
import type * as z from "zod";

/** A tool. It runs in the worker that holds the session. */
export interface Tool<
    Name extends string = string,
    Input extends z.ZodObject = z.ZodObject,
    Output extends z.ZodObject = z.ZodObject,
> {
    /** Its name: lowercase words joined by `_`. */
    readonly name: Name;
    /** What it does and when to use it, written for the model. */
    readonly description: string;
    /**
     * Its input, a `z.strictObject`, so a key the model gets wrong is refused
     * rather than dropped. A call's input is checked against it before `run`.
     */
    readonly input: Input;
    /** What it returns: an object, as MCP's structured output is. */
    readonly output: Output;
    /** Whether it only reads the document. */
    readonly readOnly: boolean;
    /** The doc types it works on. */
    readonly docTypes: readonly UDocType[];
    /**
     * Runs the tool on the session, with its checked input. Resolves with its
     * output, or rejects with a `UDocError` saying why it failed, its code for
     * a program to branch on; anything else it throws reaches the caller as an
     * `internal` one.
     */
    run(session: WasmSession, input: z.infer<Input>): Promise<z.infer<Output>>;
}

/** Types a tool's `run` by its `input` and `output`, and keeps its name's type. */
export function defineTool<Name extends string, Input extends z.ZodObject, Output extends z.ZodObject>(
    tool: Tool<Name, Input, Output>,
): Tool<Name, Input, Output> {
    return tool;
}
