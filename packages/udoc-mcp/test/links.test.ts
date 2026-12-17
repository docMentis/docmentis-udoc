/**
 * The person's link to a document, as a browser asks for it: the page, the
 * calls it makes, and nothing to one without the link, or once the document is
 * closed. What the page does with them is for the end-to-end suites
 * (scripts/e2e-mcp-app.mjs), in a browser.
 */

import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import type { ViewBytes, ViewChanges, ViewOpened } from "../src/protocol.ts";
import { DocumentServer } from "../src/server/document-server.ts";
import { Documents } from "../src/server/documents.ts";
import { Links } from "../src/server/links.ts";
import { Views } from "../src/server/views.ts";
import { standInServer } from "./stand-in.ts";

const PAGE = '<!doctype html><html lang="en"><title>The app</title></html>';
const decoded = (sent: ViewBytes | undefined) => Buffer.from(sent!.data, "base64").toString();

/** Two documents open, each from a file, and the links to them. */
async function linked(t: TestContext, { closedMs }: { closedMs?: number } = {}) {
    const directory = await realpath(await mkdtemp(join(tmpdir(), "udoc-mcp-")));
    const person = standInServer();
    const documents = new Documents(person.server, person.engine);
    const server = new DocumentServer({});
    const links = new Links(documents, new Views(documents, { waitMs: 5000 }), server, {
        page: async () => PAGE,
        ...(closedMs !== undefined ? { closedMs } : {}),
    });
    t.after(async () => {
        server.close();
        await rm(directory, { recursive: true, force: true });
    });
    const open = async (name: string) => {
        const path = join(directory, name);
        await writeFile(path, `${name}.`);
        const { document } = await documents.open(path);
        const url = (await links.to(document))!;
        const ask = (call: string, input: object = {}, init: RequestInit = {}) =>
            fetch(`${url}/${call}`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify(input),
                ...init,
            });
        const answer = async <Answer>(call: string, input: object = {}) =>
            (await (await ask(call, input)).json()) as Answer;
        return { document, path, url, ask, answer };
    };
    return { documents, links, server, person, report: await open("report.docx"), notes: await open("notes.docx") };
}

test("a document has one link, on this computer alone, and another has another", async (t) => {
    const { links, report, notes } = await linked(t);
    assert.match(report.url, /^http:\/\/127\.0\.0\.1:\d+\/[\w-]{22}$/u);
    assert.equal(await links.to(report.document), report.url);
    assert.notEqual(new URL(notes.url).pathname, new URL(report.url).pathname);
    assert.equal(await links.to("doc_0"), undefined);
});

test("the link gives the app's page, marked as a tab's, that tells no one its address", async (t) => {
    const { report, server } = await linked(t);
    const answer = await fetch(report.url);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("content-type"), "text/html; charset=utf-8");
    assert.equal(answer.headers.get("referrer-policy"), "no-referrer");
    assert.equal(answer.headers.get("cache-control"), "no-store");
    assert.equal(answer.headers.get("access-control-allow-origin"), null);
    assert.equal(await answer.text(), PAGE.replace("<html ", `<html data-tab="${server.engine}" `));
    assert.equal((await fetch(new URL(`${server.engine}wasm/udoc_bg.wasm`, report.url))).status, 200);
    assert.equal((await fetch(report.url, { method: "DELETE" })).status, 405);
});

test("the page opens its document, follows it and saves it", async (t) => {
    const { documents, report } = await linked(t);
    const opened = await report.answer<ViewOpened>("view_document");
    assert.ok(opened.status === "open" && opened.remote);
    assert.equal(opened.name, "report.docx");

    const waiting = report.answer<ViewChanges>("view_changes", { change: opened.change, held: btoa("0") });
    await documents.call(report.document, "insert_text", { text: " More." }, { reading: false });
    const changes = await waiting;
    assert.ok(changes.status === "open");
    assert.equal(decoded(changes.patch), " More.");
    assert.equal(changes.pointed, undefined);

    assert.equal((await report.answer<{ status: string }>("view_save")).status, "saved");
    assert.equal(await readFile(report.path, "utf8"), "report.docx. More.");
});

test("the page's own document is the only one it's told of, whatever it asks", async (t) => {
    const { report, notes } = await linked(t);
    const opened = await report.answer<ViewOpened>("view_document", { document: notes.document, view: 0 });
    assert.ok(opened.status === "open");
    assert.equal(opened.name, "report.docx");
});

test("the agent shows a place, and the tabs that are open go there once", async (t) => {
    const { documents, report } = await linked(t);
    const { document, answer } = report;
    const waiting = answer<ViewChanges>("view_changes", { change: 0 });
    documents.point(document, { page: 3 });
    const first = await waiting;
    assert.ok(first.status === "open");
    assert.deepEqual([first.place, first.pointed], [{ page: 3 }, true]);

    await documents.save(document);
    const saved = await answer<ViewChanges>("view_changes", { change: first.change });
    assert.ok(saved.status === "open" && saved.pointed === undefined);
    // One opened since is there from the start.
    const opened = await answer<ViewOpened>("view_document");
    assert.ok(opened.status === "open");
    assert.deepEqual(opened.place, { page: 3 });

    documents.point(document, { page: 1 });
    await documents.call(document, "insert_text", { text: "!" }, { reading: false });
    const edited = await answer<ViewChanges>("view_changes", { change: opened.change });
    assert.ok(edited.status === "open" && edited.pointed === undefined, "an edit since is where it goes now");
});

test("closing the document ends its link, with time for a tab to take the file", async (t) => {
    const { documents, links, report, notes } = await linked(t, { closedMs: 300 });
    const waiting = report.answer<ViewChanges>("view_changes", { change: 0 });
    await documents.close(report.document);
    assert.equal((await waiting).status, "closed");
    const page = await fetch(report.url);
    assert.equal(page.status, 404);
    assert.match(await page.text(), /isn't open any more/u);
    assert.equal(await links.to(report.document), undefined);

    const closed = await report.answer<ViewOpened>("view_document");
    assert.ok(closed.status === "closed");
    assert.equal(decoded(closed.file), "report.docx.");
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.equal((await report.ask("view_document")).status, 404);
    assert.equal((await notes.ask("view_document")).status, 200, "another document's is as it was");
});

test("what isn't a page's own call is refused", async (t) => {
    const { report } = await linked(t);
    const { origin, pathname } = new URL(report.url);
    const body = "{}";
    assert.equal((await report.ask("view_document", {}, { method: "GET", body: null })).status, 405);
    // What a page of another origin can send without asking.
    assert.equal((await report.ask("view_document", {}, { headers: { "content-type": "text/plain" } })).status, 415);
    assert.equal((await report.ask("view_document", {}, { method: "OPTIONS", body: null })).status, 405);
    assert.equal((await report.ask("view_nothing")).status, 404);
    // Another file than its document's is no tab's to ask for.
    assert.equal((await report.ask("view_file", { path: report.path })).status, 404);
    assert.equal((await report.ask("view_document", {}, { body: "{" })).status, 400);
    assert.equal((await report.ask("view_document", { packed: "yes" })).status, 400);
    assert.equal((await report.ask("view_bytes", { id: "none", offset: 0 })).status, 422);
    const other = `${origin}/${"A".repeat(22)}`;
    assert.equal((await fetch(other)).status, 404);
    assert.equal((await fetch(`${other}/view_document`, { method: "POST", body })).status, 404);
    assert.equal((await fetch(`${origin}${pathname}/`)).status, 404);
});
