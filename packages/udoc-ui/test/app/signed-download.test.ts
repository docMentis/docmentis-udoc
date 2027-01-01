/** The toolbar's Download: what it asks before it leaves a PDF without its signatures. */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SaveSignature } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { downloadAsking } from "../../src/app/signed-download.ts";
import type { DownloadOptions } from "../../src/base.ts";

const SIGNATURES: SaveSignature[] = [
    { field: "Author", signer: "Jane Doe", signed: "2026-03-03T14:05:00-08:00" },
    { field: "Approver", signer: null, signed: null },
];

/** A document whose download fails with `refusal` until it is told to break signatures, and a reader answering `agrees`. */
function signed(refusal: Error | null, agrees = true) {
    const downloads: Array<DownloadOptions | undefined> = [];
    const asked: Array<readonly SaveSignature[]> = [];
    const run = downloadAsking({
        download: async (options) => {
            downloads.push(options);
            if (refusal && options?.breakSignatures !== true) throw refusal;
        },
        saveImpact: async ({ strategy }) => ({
            brokenSignatures: strategy === "rewrite" ? SIGNATURES : [],
            violatedSignatures: [],
            usageRightsLost: false,
            xfaDropped: false,
        }),
        ask: async (signatures) => {
            asked.push(signatures);
            return agrees;
        },
    });
    return { run, downloads, asked };
}

const refused = () => new UDocError("signaturesWouldBreak", "the document is signed (Author, Approver)");

test("a document that loses nothing downloads unasked", async () => {
    const { run, downloads, asked } = signed(null);
    await run;
    assert.deepEqual([downloads, asked], [[undefined], []]);
});

test("a PDF that would lose its signatures downloads once the reader agrees", async () => {
    const { run, downloads, asked } = signed(refused());
    await run;
    assert.deepEqual(asked, [SIGNATURES]);
    assert.deepEqual(downloads, [undefined, { breakSignatures: true }]);
});

test("and not where they don't", async () => {
    const { run, downloads, asked } = signed(refused(), false);
    await run;
    assert.deepEqual([downloads.length, asked.length], [1, 1]);
});

test("any other failure is the button's to report", async () => {
    const failure = new UDocError("invalidRequest", "no document is open");
    const { run, asked } = signed(failure);
    await assert.rejects(run, failure);
    assert.deepEqual(asked, []);
});
