/**
 * The engine's binary is fetched and compiled once for the page: every hold on
 * a URL shares one module while any is held, and for a minute after the last is
 * released. A binary that fails isn't kept. `fetch` is a stand-in serving the
 * smallest valid module, and each test asks for a URL of its own, as the page's
 * modules outlive a test. The clock is a stand-in too, which also leaves no
 * minute-long timer keeping the run alive.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import { UDocError } from "@docmentis/udoc-wasm/error";

import { holdEngine } from "../../src/worker/engine-module.ts";

/** The smallest valid module: the magic number and version 1. */
const EMPTY_MODULE = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

const realFetch = globalThis.fetch;
/** The URLs fetched, in order. */
let fetched: string[];
/** What the stand-in answers a URL with. */
let serve: (url: string) => Response;

beforeEach(() => {
    mock.timers.enable({ apis: ["setTimeout"] });
    fetched = [];
    serve = () => new Response(EMPTY_MODULE, { headers: { "Content-Type": "application/wasm" } });
    globalThis.fetch = async (input: string | URL | Request) => {
        const url = String(input);
        fetched.push(url);
        return serve(url);
    };
});

afterEach(() => {
    globalThis.fetch = realFetch;
    mock.timers.reset();
});

test("holds on one URL share one fetch and one module", async () => {
    const url = "https://example.test/shared/udoc_bg.wasm";
    const first = holdEngine(url);
    const second = holdEngine(url);
    const [a, b] = await Promise.all([first.module, second.module]);
    assert.ok(a instanceof WebAssembly.Module);
    assert.equal(a, b);
    assert.deepEqual(fetched, [url]);
    first.release();
    second.release();
});

test("each URL is a binary of its own", async () => {
    const one = holdEngine("https://example.test/one/udoc_bg.wasm");
    const two = holdEngine("https://example.test/two/udoc_bg.wasm");
    assert.notEqual(await one.module, await two.module);
    assert.equal(fetched.length, 2);
    one.release();
    two.release();
});

test("a binary that can't be fetched rejects as a UDocError, and isn't kept", async () => {
    const url = "https://example.test/missing/udoc_bg.wasm";
    serve = () => new Response("not found", { status: 404, statusText: "Not Found" });
    const failed = holdEngine(url);
    await assert.rejects(failed.module, (error: unknown) => {
        assert.ok(error instanceof UDocError);
        assert.match(error.message, /404 Not Found fetching/);
        return true;
    });
    failed.release();

    serve = () => new Response(EMPTY_MODULE, { headers: { "Content-Type": "application/wasm" } });
    const retried = holdEngine(url);
    assert.ok((await retried.module) instanceof WebAssembly.Module);
    assert.deepEqual(fetched, [url, url]);
    retried.release();
});

test("a binary that won't compile rejects, and isn't kept", async () => {
    const url = "https://example.test/html/udoc_bg.wasm";
    serve = () => new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } });
    const failed = holdEngine(url);
    await assert.rejects(failed.module, UDocError);
    failed.release();
    holdEngine(url).release();
    assert.equal(fetched.length, 2);
});

test("a binary served as something other than wasm is compiled whole", async () => {
    serve = () => new Response(EMPTY_MODULE, { headers: { "Content-Type": "application/octet-stream" } });
    const hold = holdEngine("https://example.test/octet/udoc_bg.wasm");
    assert.ok((await hold.module) instanceof WebAssembly.Module);
    hold.release();
});

test("a module no one holds is kept a minute for the next hold, then dropped", async () => {
    const url = "https://example.test/idle/udoc_bg.wasm";

    const first = holdEngine(url);
    const module = await first.module;
    first.release();
    // Released twice is released once: the next hold still finds it.
    first.release();

    mock.timers.tick(59_999);
    const second = holdEngine(url);
    assert.equal(await second.module, module);
    assert.deepEqual(fetched, [url]);

    // Held, it's kept however long.
    mock.timers.tick(120_000);
    second.release();
    mock.timers.tick(60_000);

    const third = holdEngine(url);
    assert.notEqual(await third.module, module);
    assert.deepEqual(fetched, [url, url]);
    third.release();
});

test("a module is kept while any hold remains", async () => {
    const url = "https://example.test/two-holds/udoc_bg.wasm";
    const first = holdEngine(url);
    const second = holdEngine(url);
    const module = await first.module;
    first.release();
    mock.timers.tick(120_000);
    const third = holdEngine(url);
    assert.equal(await third.module, module);
    assert.equal(fetched.length, 1);
    second.release();
    third.release();
});
