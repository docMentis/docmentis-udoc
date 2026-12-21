/**
 * Whether the loading overlay shows, and whether with the wordmark: the host's
 * `showLoadingOverlay: false` and `hideAttribution` hold only under a license,
 * the engine's word once a session has started, a license given until then.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { loadingOverlayShows } from "../../src/app/loading-overlay-shows.ts";

const licensed = { licensed: true, attributionHidden: true };
const unlicensed = { licensed: false, attributionHidden: false };

test("by default it shows, with the wordmark", () => {
    assert.deepEqual(loadingOverlayShows({}, null), { overlay: true, wordmark: true });
    assert.deepEqual(loadingOverlayShows({}, unlicensed), { overlay: true, wordmark: true });
});

test("without a license, asking to hide it or the wordmark changes nothing", () => {
    const asked = { showLoadingOverlay: false, hideAttribution: true };
    assert.deepEqual(loadingOverlayShows(asked, null), { overlay: true, wordmark: true });
    assert.deepEqual(loadingOverlayShows(asked, unlicensed), { overlay: true, wordmark: true });
});

test("before the engine has checked it, a license given counts", () => {
    const options = { license: "key", showLoadingOverlay: false, hideAttribution: true };
    assert.deepEqual(loadingOverlayShows(options, null), { overlay: false, wordmark: false });
    assert.deepEqual(loadingOverlayShows({ license: "key", hideAttribution: true }, null), {
        overlay: true,
        wordmark: false,
    });
    assert.deepEqual(loadingOverlayShows({ license: "key" }, null), { overlay: true, wordmark: true });
});

test("once it has, the engine's word holds", () => {
    const options = { license: "key", showLoadingOverlay: false, hideAttribution: true };
    assert.deepEqual(loadingOverlayShows(options, licensed), { overlay: false, wordmark: false });
    // A license the engine refused hides neither.
    assert.deepEqual(loadingOverlayShows(options, unlicensed), { overlay: true, wordmark: true });
    // A license without hideAttribution keeps the wordmark.
    assert.deepEqual(loadingOverlayShows(options, { licensed: true, attributionHidden: false }), {
        overlay: false,
        wordmark: true,
    });
});
