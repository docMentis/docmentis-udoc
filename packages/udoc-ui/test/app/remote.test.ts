/**
 * What a client asks of the udoc server it opened from: here, telling one
 * checkpoint's package, which is read-only, from the document's by its URL, and
 * what a refusal rejects with.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { isCheckpointPackage, remoteCheckpoint } from "../../src/app/remote.ts";

test("a checkpoint's package is told from the document's by its path", () => {
    for (const url of [
        "https://udoc.test/documents/a/checkpoints/3/package",
        "https://udoc.test/under/a/base/documents/a/checkpoints/0/package",
        "https://udoc.test/documents/a/checkpoints/12/package/",
        "https://udoc.test/documents/a/checkpoints/3/package?token=t",
    ]) {
        assert.equal(isCheckpointPackage(url), true, url);
    }
    for (const url of [
        "https://udoc.test/documents/a/package",
        "https://udoc.test/documents/checkpoints/package",
        "https://udoc.test/documents/a/checkpoints/three/package",
        "https://udoc.test/documents/a/package?checkpoints/3/package",
    ]) {
        assert.equal(isCheckpointPackage(url), false, url);
    }
});

test("a refusal rejects with the engine's code for it, and a denial, which has none, with io", async (t) => {
    for (const [status, error, code] of [
        [409, "refused", "refused"],
        [404, "notFound", "notFound"],
        [401, "unauthenticated", "io"],
        [403, "forbidden", "io"],
    ] as const) {
        t.mock.method(globalThis, "fetch", async () => Response.json({ error, message: "why" }, { status }));
        await assert.rejects(remoteCheckpoint("https://udoc.test/documents/a/package"), {
            code,
            message: `HTTP ${status}: why`,
        });
    }
});
