import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";
import type * as z from "zod";

/**
 * What the host knows that the document's session doesn't, of the document
 * and of the agent calling the tools, which a tool may tell the model or
 * write. Each is left out where the host doesn't know it.
 */
export interface ToolContext {
    /**
     * The name of the file the document was opened from, or last saved as,
     * such as `Q3 review.pptx`.
     */
    readonly fileName?: string;
    /**
     * The name the agent calling the tools goes by, such as `Claude`: what the
     * comments it writes are signed with. `AI` where it's left out.
     */
    readonly agentName?: string;
    /**
     * How the agent is handed the viewer or editor the tools run in, which
     * `get_editor_state` tells the model: `shared`, the person's own, which
     * the agent works with them as two people at one keyboard and mouse, one
     * view and one selection; or `dedicated`, one of the agent's own on the
     * document, where the person, with it open too, is a collaborator in
     * theirs.
     */
    readonly mode?: EditorMode;
    /**
     * Fulfills what the document's laid-out pages have put on order, the fonts
     * and the pictures they ask for, and waits until each has arrived or is
     * known to be missing, installing them. Resolves `true` where anything was
     * on order, whose arriving lays the pages out again and may put more on
     * order, and `false` where nothing was. Once `signal` aborts it stops
     * waiting and resolves `false`, leaving what's still on its way to arrive
     * as it does outside a tool. A tool that reads layout or renders calls it
     * before it answers, so no answer is laid out in a stand-in for a font on
     * its way. The host that fulfills the orders gives it, beside the call
     * rather than through it; where it's left out, the layout as it is is
     * taken as settled.
     */
    readonly settle?: (signal: AbortSignal) => Promise<boolean>;
    /**
     * Reads the file at `path`, whole, for a tool that puts a file in the
     * document, such as a picture an agent names by its path. `path` is as
     * the agent gave it: the host decides what it means, and which files the
     * agent may read, rejecting for any other. Where it's left out, no file is
     * read, and the agent gives the bytes instead.
     */
    readonly readFile?: (path: string) => Promise<Uint8Array>;
}

/** The two ways an agent is handed a viewer or editor: the person's own, or one of its own. */
export type EditorMode = "shared" | "dedicated";

/** A tool. It runs in the worker that holds the session. */
export interface Tool<
    Name extends string = string,
    Input extends z.ZodObject = z.ZodObject,
    Output extends z.ZodObject = z.ZodObject,
    Code extends string = string,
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
    /**
     * The codes of the `ToolError`s it rejects with, its own failures, such as
     * `stale` for text that changed since it was read.
     */
    readonly errors?: readonly Code[];
    /** Whether it only reads the document. */
    readonly readOnly: boolean;
    /** The doc types it works on. */
    readonly docTypes: readonly UDocType[];
    /**
     * Runs the tool on the session, with its checked input and what the host
     * knows of the document. Resolves with its
     * output, or rejects with a `ToolError` for one of its own failures, its
     * code one of its `errors`. Anything else it throws reaches the caller as
     * a `UDocError`: one it threw as it is, anything else as an `internal` one.
     */
    run(session: WasmSession, input: z.infer<Input>, context: ToolContext): Promise<z.infer<Output>>;
}

/** Types a tool's `run` by its `input` and `output`, and keeps the types of its name and its `errors`. */
export function defineTool<
    Name extends string,
    Input extends z.ZodObject,
    Output extends z.ZodObject,
    Code extends string = never,
>(tool: Tool<Name, Input, Output, Code>): Tool<Name, Input, Output, Code> {
    return tool;
}
