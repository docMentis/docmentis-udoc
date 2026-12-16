/**
 * The server's own engine: built once, as udoc-server, under the options the
 * embedder gives, with every open waiting for it; and one that fails to build
 * fails each open, and nothing else. A stand-in builds it, so no engine is
 * loaded.
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

import { UDocError } from "@docmentis/udoc-node";
import type { UDocNodeOptions, UDocSession } from "@docmentis/udoc-node";

import type { Engine } from "../src/engine.ts";
import { serverEngine } from "../src/engine.ts";

const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")) as {
    version: string;
};

test("the server's engine is built once, as udoc-server, under the options it is given, and opens everything", async () => {
    const built: { options: UDocNodeOptions; wrapper: { name: string; version: string } }[] = [];
    const opened: string[] = [];
    const session = {} as UDocSession;
    const engine = serverEngine({ license: "KEY", domain: "example.com" }, async (options, wrapper) => {
        built.push({ options, wrapper });
        return {
            open: async () => (opened.push("open"), session),
            openRemote: async (url) => (opened.push(url), session),
        } satisfies Engine;
    });

    assert.equal(await engine.open(new Uint8Array([1])), session);
    assert.equal(await engine.openRemote("udoc-server://kept/documents/D/branches/main/package"), session);
    assert.equal(await engine.open(new Uint8Array([2])), session);

    assert.deepEqual(opened, ["open", "udoc-server://kept/documents/D/branches/main/package", "open"]);
    assert.deepEqual(built, [
        { options: { license: "KEY", domain: "example.com" }, wrapper: { name: "udoc-server", version } },
    ]);

    // A docMentis package built on this one names itself.
    const wrapper = { name: "udoc-mcp", version: "1.2.3" };
    const named: unknown[] = [];
    serverEngine(
        {},
        async (_, as) => (named.push(as), { open: async () => session, openRemote: async () => session }),
        wrapper,
    );
    assert.deepEqual(named, [wrapper]);
});

test("an engine that fails to build fails each open, and nothing else", async () => {
    const failure = new UDocError("internal", "no engine");
    const engine = serverEngine({}, () => Promise.reject(failure));
    // Nothing awaited it before this open, and the process carries on.
    await sleep(20);
    await assert.rejects(engine.open(new Uint8Array([1])), failure);
    await assert.rejects(engine.openRemote("udoc-server://kept/documents/D/branches/main/package"), failure);
});
