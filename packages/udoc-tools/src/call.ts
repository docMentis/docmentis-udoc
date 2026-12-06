import type { WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";
import * as z from "zod";

import { TOOLS } from "./catalog.ts";
import type { ToolInput, ToolOutput } from "./catalog.ts";

/**
 * Runs the tool `name` on the document `session` holds, with `input` from a
 * model or a program, in the worker that holds the session. Resolves with what
 * the tool returns, checked against its output schema, or rejects with a
 * `UDocError` saying why: no document open, no such tool, input its schema
 * rejects, or the tool failing.
 *
 * After a tool that writes, the host does what it does after an edit.
 */
export async function callTool<Name extends string>(
    session: WasmSession,
    name: Name,
    input: ToolInput<Name>,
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
        output = await tool.run(session, parsed.data);
    } catch (error) {
        throw UDocError.from(error);
    }
    const checked = tool.output.safeParse(output);
    if (!checked.success) {
        const why = z.prettifyError(checked.error);
        throw new UDocError("internal", `The tool \`${name}\` returned what its output schema doesn't take: ${why}`);
    }
    return checked.data as ToolOutput<Name>;
}
