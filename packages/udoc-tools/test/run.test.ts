/**
 * What a call makes of what its tool returns or throws: the output checked
 * against the tool's schema, the tool's own failure a `ToolError` with a code
 * it declares, and anything else thrown a `UDocError`. The tools are
 * stand-ins added to the catalog for this file alone, which runs in a process
 * of its own.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";
import * as z from "zod";

import { callTool } from "../src/call.ts";
import { TOOLS } from "../src/catalog.ts";
import { ToolError } from "../src/error.ts";
import { defineTool } from "../src/tool.ts";
import type { Tool } from "../src/tool.ts";
import { VERSION } from "./model.ts";

const standIn = {
    description: "A stand-in.",
    input: z.strictObject({}),
    output: z.object({ count: z.number() }),
    readOnly: true,
    docTypes: ["presentation"],
} as const;

(TOOLS as Tool[]).push(
    defineTool({
        ...standIn,
        name: "extra",
        run: async () => {
            const output = { count: 1, secret: "kept back" };
            return output;
        },
    }),
    defineTool({ ...standIn, name: "wrong", run: async () => ({ count: "one" }) as unknown as { count: number } }),
    defineTool({
        ...standIn,
        name: "plain",
        run: async () => {
            throw new Error("The engine said no.");
        },
    }),
    defineTool({
        ...standIn,
        name: "refusing",
        run: async () => {
            throw new UDocError("refused", "The engine refused.");
        },
    }),
    defineTool({
        ...standIn,
        name: "stale",
        errors: ["stale"],
        run: async () => {
            throw new ToolError("stale", "The text changed since it was read.");
        },
    }),
    defineTool({
        ...standIn,
        name: "undeclared",
        errors: ["stale"],
        run: async () => {
            throw new ToolError("gone", "The shape is gone.");
        },
    }),
);

const session = { docType: () => "presentation", frontier: () => VERSION } as unknown as WasmSession;

// Named only at run time, as a model's call names its tool.
const named = (name: string): string => name;

test("a tool's output is what its schema takes, keys it doesn't name dropped", async () => {
    assert.deepEqual(await callTool(session, named("extra"), {}), { count: 1, version: VERSION });
});

test("output its schema doesn't take fails the call as the tool's fault", async () => {
    await assert.rejects(callTool(session, named("wrong"), {}), (error: UDocError) => {
        assert.ok(error instanceof UDocError);
        assert.equal(error.code, "internal");
        assert.match(error.message, /`wrong` returned what its output schema doesn't take/);
        return true;
    });
});

test("a tool's own failure reaches the caller as a ToolError with its code", async () => {
    await assert.rejects(callTool(session, named("stale"), {}), (error: ToolError) => {
        assert.ok(error instanceof ToolError);
        assert.equal(error.code, "stale");
        assert.equal(error.message, "The text changed since it was read.");
        return true;
    });
});

test("a code a tool doesn't declare fails the call as the tool's fault", async () => {
    await assert.rejects(callTool(session, named("undeclared"), {}), (error: UDocError) => {
        assert.ok(error instanceof UDocError);
        assert.equal(error.code, "internal");
        assert.match(error.message, /`undeclared` failed with `gone`, which it doesn't declare: The shape is gone\./);
        return true;
    });
});

test("anything else a tool throws reaches the caller as a UDocError", async () => {
    await assert.rejects(callTool(session, named("plain"), {}), (error: UDocError) => {
        assert.ok(error instanceof UDocError);
        assert.equal(error.code, "internal");
        assert.equal(error.message, "The engine said no.");
        return true;
    });
    await assert.rejects(callTool(session, named("refusing"), {}), {
        name: "UDocError",
        code: "refused",
        message: "The engine refused.",
    });
});
