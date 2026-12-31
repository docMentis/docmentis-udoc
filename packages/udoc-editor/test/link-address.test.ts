/**
 * What the Link dialog's Address reads as a link's target, and how a link's
 * target shows in it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { TextHyperlink } from "@docmentis/udoc-wasm";

import { linkFor, linkUrl, shownAddress } from "../src/link-address.ts";

test("an address is completed as Word and Google Docs complete one", () => {
    const read: [string, string | null][] = [
        ["https://example.com/a?b#c", "https://example.com/a?b#c"],
        ["HTTP://Example.com", "HTTP://Example.com"],
        ["ftp://files.example.com", "ftp://files.example.com"],
        ["mailto:ann@example.com", "mailto:ann@example.com"],
        ["tel:+15551234", "tel:+15551234"],
        ["example.com", "https://example.com"],
        ["  www.example.com/page  ", "https://www.example.com/page"],
        ["example.com:8080/x", "https://example.com:8080/x"],
        ["localhost:3000", "https://localhost:3000"],
        ["ann@example.com", "mailto:ann@example.com"],
    ];
    for (const [address, url] of read) assert.equal(linkUrl(address), url, address);
});

test("what isn't an address reads as none", () => {
    for (const address of ["", "   ", "docs", "two words.com", "ann@", "#top"]) {
        assert.equal(linkUrl(address), null, address);
    }
});

test("a target shows as its address, a bookmark after a #, a slide as nothing", () => {
    assert.equal(shownAddress(undefined), "");
    assert.equal(shownAddress({ url: "https://a.com" }), "https://a.com");
    assert.equal(shownAddress({ anchor: "Intro" }), "#Intro");
    assert.equal(shownAddress({ slide: { slideId: "0-5" } }), "");
});

test("an address left as shown keeps the link, target and all", () => {
    const bookmark: TextHyperlink = { target: { anchor: "Intro" }, tooltip: "Go" };
    assert.equal(linkFor("#Intro", bookmark), bookmark);
    const slide: TextHyperlink = { target: { slide: { slideId: "0-5" } }, action: "slideJump" };
    assert.equal(linkFor("", slide), slide);
});

test("a new address keeps how the link shows and drops what its old target did", () => {
    const old: TextHyperlink = {
        target: { slide: { slideId: "0-5" } },
        action: "slideJump",
        tooltip: "Next",
        highlightClick: true,
    };
    assert.deepEqual(linkFor("example.com", old), {
        target: { url: "https://example.com" },
        tooltip: "Next",
        highlightClick: true,
    });
    assert.deepEqual(linkFor("example.com", undefined), { target: { url: "https://example.com" } });
    assert.equal(linkFor("docs", old), null);
});
