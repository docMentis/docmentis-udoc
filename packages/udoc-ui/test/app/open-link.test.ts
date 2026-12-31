/**
 * Which of the addresses a document links to are opened, by the browser and by
 * the host. On a stand-in page, as this suite has no DOM.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { openLink } from "../../src/app/open-link.ts";

/** What a click on a link to `url` opens in a new tab, in a page at `base`. */
function opened(url: string, base = "https://host.example/app/"): string[] {
    const urls: string[] = [];
    Object.assign(globalThis, {
        document: { baseURI: base },
        window: { open: (address: string) => urls.push(address) },
    });
    openLink(url, undefined);
    return urls;
}

/** What the host is handed for one. */
function handed(url: string): string[] {
    const urls: string[] = [];
    Object.assign(globalThis, {
        document: { baseURI: "https://host.example/app/" },
        window: { open: () => assert.fail("opened, though the host takes the links") },
    });
    openLink(url, (address) => urls.push(address));
    return urls;
}

const ADDRESSES = [
    "https://example.com/page?a=1#b",
    "HTTP://EXAMPLE.COM",
    "ftp://example.com/file.zip",
    "mailto:someone@example.com",
    "tel:+15550100",
    "sms:+15550100",
    // Relative to the page, as the browser reads it.
    "other.html",
    "//example.com/page",
];

/** As the browser's parser reads them, whatever their capitals and spaces. */
const SCRIPTS = ["javascript:void(0)", "JavaScript:void(0)", "  javascript:void(0)", "java\nscript:void(0)"];

const OTHERS = ["data:text/plain,hello", "file:///home/me/notes.txt", "blob:https://host.example/1", "myapp://open/1"];

test("an address of a kind a link is for opens as the document has it", () => {
    for (const url of ADDRESSES) assert.deepEqual(opened(url), [url]);
});

test("an address of any other kind opens nothing", () => {
    for (const url of [...SCRIPTS, ...OTHERS]) assert.deepEqual(opened(url), [], url);
});

test("an address the browser can't read isn't opened", () => {
    assert.deepEqual(opened("https://"), []);
    assert.deepEqual(opened("other.html", "about:blank"), []);
});

test("a host that takes the links gets every address but a script", () => {
    for (const url of [...ADDRESSES, ...OTHERS, "https://"]) assert.deepEqual(handed(url), [url]);
    for (const url of SCRIPTS) assert.deepEqual(handed(url), [], url);
});
