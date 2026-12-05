// Stand-ins for the tests: two tools, and a session that knows only its doc
// type, so no engine is loaded.

import type { UDocType, WasmSession } from "@docmentis/udoc-wasm";

import { ToolError } from "../src/tool.ts";
import type { Tool } from "../src/tool.ts";

export function sessionOf(docType: UDocType | undefined): WasmSession {
    return { docType: () => docType } as unknown as WasmSession;
}

/** Each run of {@link setText}, in order. */
export const calls: { session: WasmSession; input: Record<string, unknown> }[] = [];

export const getOutline: Tool = {
    name: "get_outline",
    description: "The deck's slides.",
    inputSchema: { type: "object", properties: {} },
    outputSchema: { type: "object", properties: { slides: { type: "array" } } },
    readOnly: true,
    docTypes: ["presentation"],
    run: () => ({ text: "Slide 1", data: { slides: [] } }),
};

/** Throws a {@link ToolError} for the shape `gone`, and a fault for `fault`. */
export const setText: Tool = {
    name: "set_text",
    description: "Replace a shape's text.",
    inputSchema: {
        type: "object",
        properties: { shape_id: { type: "string" }, text: { type: "string" } },
        required: ["shape_id", "text"],
    },
    readOnly: false,
    docTypes: ["presentation", "wordprocessing"],
    run: async (session, input) => {
        calls.push({ session, input });
        if (input.shape_id === "gone") throw new ToolError("No shape `gone`. Call `get_outline` for the current ids.");
        if (input.shape_id === "fault") throw new Error("the engine failed");
        return { text: `Replaced the text of ${String(input.shape_id)}.` };
    },
};

export const tools = [getOutline, setText];
