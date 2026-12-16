/**
 * What the server on this computer answers, and to whom, before any document
 * is shared there: the engine's files, and nothing to one without the secret.
 * What it does with a document is for the end-to-end suites
 * (scripts/e2e-mcp-app.mjs), on the real engine.
 */

import assert from "node:assert/strict";
import { request } from "node:http";
import { after, test } from "node:test";

import { DocumentServer } from "../src/server/document-server.ts";

const server = new DocumentServer({});
const origin = (await server.listen())!;
const { engine } = (await server.address("1"))!;
after(() => server.close());

/** The status answered for `path` as it's written, which `fetch` would tidy first. */
function status(path: string): Promise<number> {
    return new Promise((resolve, reject) => {
        const { hostname, port } = new URL(origin);
        request({ hostname, port, path }, (response) => {
            response.resume();
            resolve(response.statusCode!);
        })
            .on("error", reject)
            .end();
    });
}

test("it's on this computer alone", () => {
    assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/u);
});

test("the engine is there for a page of any origin, as a browser compiles it from", async () => {
    const answer = await fetch(`${engine}wasm/udoc_bg.wasm`);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("content-type"), "application/wasm");
    assert.equal(answer.headers.get("access-control-allow-origin"), "*");
    assert.equal((await answer.arrayBuffer()).byteLength, Number(answer.headers.get("content-length")));
});

test("a page may ask first, and is told it may", async () => {
    const answer = await fetch(engine, { method: "OPTIONS" });
    assert.equal(answer.status, 204);
    assert.equal(answer.headers.get("access-control-allow-private-network"), "true");
});

test("nothing is there without the secret, or past the engine's own folder", async () => {
    const { pathname } = new URL(engine);
    assert.equal(await status(`${pathname}wasm/udoc_bg.wasm`), 200);
    for (const path of [
        "/",
        "/engine/wasm/udoc_bg.wasm",
        `${pathname}`,
        `${pathname}../package.json`,
        `${pathname}%2e%2e/package.json`,
        `${pathname}wasm/../wasm/udoc_bg.wasm`,
        `${pathname}/etc/passwd`,
        `${pathname}none.wasm`,
    ]) {
        assert.equal(await status(path), 404, path);
    }
});
