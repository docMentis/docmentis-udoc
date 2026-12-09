import type { WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";
import * as z from "zod";

import { TOOLS } from "./catalog.ts";
import { ToolError } from "./error.ts";
import type { ToolInput, ToolOutput } from "./catalog.ts";
import type { ToolContext } from "./tool.ts";
import { withVersion } from "./version.ts";

/**
 * Runs the tool `name` on the document `session` holds, with `input` from a
 * model or a program, in the worker that holds the session. `context` is what
 * the host knows of the document that the session doesn't, such as its file's
 * name, for a tool to tell the model. Resolves with what the tool returns,
 * checked against its output schema, with `version`, the token of the state of
 * the document it reflects. Rejects with a `ToolError` for the tool's
 * own failure, its code one the tool declares, and with a `UDocError`
 * otherwise, saying why: no document open, no such tool, input its schema
 * rejects, or the engine failing.
 *
 * After a tool that writes, the host does what it does after an edit.
 */
export async function callTool<Name extends string>(
    session: WasmSession,
    name: Name,
    input: ToolInput<Name>,
    context: ToolContext = {},
): Promise<ToolOutput<Name>> {
    const docType = session.docType();
    if (docType === undefined) throw new UDocError("invalidRequest", "No document is open.");
    const available = TOOLS.filter((tool) => tool.docTypes.includes(docType));
    const tool = available.find((candidate) => candidate.name === name);
    if (tool === undefined) {
        const names = available.map((candidate) => `\`${candidate.name}\``);
        const offered = names.length === 0 ? "It has none." : `Its tools are ${names.join(", ")}.`;
        throw new UDocError("notFound", `There is no tool \`${name}\` for this document. ${offered}`);
    }
    const parsed = tool.input.safeParse(input);
    if (!parsed.success) throw new UDocError("invalidRequest", z.prettifyError(parsed.error));
    let output: unknown;
    try {
        output = await tool.run(session, parsed.data, context);
    } catch (error) {
        if (!(error instanceof ToolError)) throw UDocError.from(error);
        if (tool.errors?.includes(error.code)) throw error;
        throw new UDocError(
            "internal",
            `The tool \`${name}\` failed with \`${error.code}\`, which it doesn't declare: ${error.message}`,
            undefined,
            { cause: error },
        );
    }
    const checked = withVersion(tool.output).safeParse({ ...(output as object), version: session.frontier() });
    if (!checked.success) {
        const why = z.prettifyError(checked.error);
        throw new UDocError("internal", `The tool \`${name}\` returned what its output schema doesn't take: ${why}`);
    }
    return checked.data as ToolOutput<Name>;
}
