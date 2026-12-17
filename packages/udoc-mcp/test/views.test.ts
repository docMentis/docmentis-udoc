/**
 * What a view of a document is given, and told, as the agent works on the
 * document: the server's side of the app, as the app's calls meet it.
 */

import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { Documents } from "../src/server/documents.ts";
import { Views } from "../src/server/views.ts";
import type { ViewsOptions } from "../src/server/views.ts";
import type { ViewBytes } from "../src/protocol.ts";
import { standInServer } from "./stand-in.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
const decoded = (sent: ViewBytes | undefined) => Buffer.from(sent!.data, "base64").toString();

/** A document open from a file of `text`, and a view of it. */
async function viewed(
    t: TestContext,
    {
        text = "Report.",
        features,
        shared = false,
        ...options
    }: ViewsOptions & { text?: string; features?: string[]; shared?: boolean } = {},
) {
    const directory = await realpath(await mkdtemp(join(tmpdir(), "udoc-mcp-")));
    t.after(() => rm(directory, { recursive: true, force: true }));
    // A view's wait keeps no process running, as the client's connection does the server's: without
    // one here, Node 22 ends the tests during the wait.
    const connection = setInterval(() => {}, 1000);
    t.after(() => clearInterval(connection));
    const path = join(directory, "report.docx");
    await writeFile(path, text);
    const person = standInServer("wordprocessing", features);
    // Nothing can listen, then, for the person's editor to join.
    if (!shared) person.server.address = async () => undefined;
    const { sessions } = person;
    const documents = new Documents(person.server, person.engine);
    const views = new Views(documents, { waitMs: 50, ...options });
    const { document } = await documents.open(path);
    const { view } = views.show(document);
    const insert = (text: string) => documents.call(document, "insert_text", { text }, { reading: false });
    /** What has changed for the view, which has the document at `change`, with as many edits as `held`. */
    const changes = (change: number, held?: number) =>
        views.changes(document, view, { change, ...(held !== undefined ? { held: bytes(String(held)) } : {}) });
    return { documents, views, sessions, person, path, directory, document, view, insert, changes };
}

test("a view opens the document as it is, then gets the edits it lacks and where they were", async (t) => {
    const { views, document, view, insert, changes } = await viewed(t, { waitMs: 5000 });
    const opened = await views.open(document, view);
    assert.ok(opened.status === "open");
    assert.equal(opened.name, "report.docx");
    assert.equal(opened.change, 0);
    assert.equal(opened.place, undefined);
    assert.equal(decoded(opened.package), "package of Report.");

    const waiting = changes(0, 0);
    await insert(" One.");
    const first = await waiting;
    assert.ok(first.status === "open");
    assert.equal(first.change, 1);
    assert.equal(decoded(first.patch), " One.");
    assert.equal(first.parts, undefined);
    assert.deepEqual(first.place, { page: 1 });

    // Edits made while the view was busy come at once, all together.
    await insert(" Two.");
    await insert(" Three.");
    const rest = await changes(1, 1);
    assert.ok(rest.status === "open");
    assert.equal(rest.change, 3);
    assert.equal(decoded(rest.patch), " Two. Three.");
});

test("a view that waits long enough is told there's nothing new", async (t) => {
    const { changes } = await viewed(t);
    assert.deepEqual(await changes(0, 0), { status: "open", name: "report.docx", change: 0 });
});

test("a read is no change, and neither is another document's edit", async (t) => {
    const { documents, document, changes } = await viewed(t);
    const other = await documents.create("docx");
    const waiting = changes(0, 0);
    await documents.call(document, "read_text", {}, { reading: true });
    await documents.call(other.document, "insert_text", { text: "!" }, { reading: false });
    assert.deepEqual(await waiting, { status: "open", name: "report.docx", change: 0 });
});

test("a view hears of the name the document is saved under", async (t) => {
    const { documents, document, directory, changes } = await viewed(t, { waitMs: 5000 });
    const waiting = changes(0, 0);
    await documents.save(document, join(directory, "final.docx"));
    const changed = await waiting;
    assert.ok(changed.status === "open");
    assert.equal(changed.name, "final.docx");
});

test("a newer view of a document is its only one", async (t) => {
    const { views, document, view, changes } = await viewed(t, { waitMs: 5000 });
    const waiting = changes(0, 0);
    const newer = views.show(document, { page: 2 });
    assert.deepEqual(await waiting, { status: "superseded" }, "it's told at once");
    assert.deepEqual(await views.open(document, view), { status: "superseded" });
    assert.deepEqual(await views.page(document, view, 1), { status: "superseded" });
    const opened = await views.open(document, newer.view);
    assert.ok(opened.status === "open");
    assert.deepEqual(opened.place, { page: 2 });
});

test("a closed document is its file as it was saved, for a view that opens late", async (t) => {
    const { documents, views, document, view, insert, changes } = await viewed(t, { waitMs: 5000 });
    const waiting = changes(0, 0);
    await insert(" More.");
    await waiting;
    await documents.save(document);
    // It's told of the save, which leaves it nothing more to save.
    const told = await changes(1, 1);
    assert.ok(told.status === "open" && told.saved !== undefined);
    const closing = changes(2, 1);
    await documents.close(document);
    assert.deepEqual(await closing, { status: "closed", change: 2 });
    const opened = await views.open(document, view);
    assert.ok(opened.status === "closed");
    assert.equal(opened.name, "report.docx");
    assert.equal(decoded(opened.file), "Report. More.");
    assert.deepEqual(await views.page(document, view, 1), { status: "closed" });
});

test("a document with no file, one that crashed and one there never was are gone", async (t) => {
    const { documents, views, sessions, document, view, changes } = await viewed(t, { waitMs: 5000 });
    const { document: draft } = await documents.create("docx");
    await documents.close(draft);
    assert.deepEqual(await views.open(draft, 9), { status: "gone" });
    const waiting = changes(0, 0);
    sessions[0]!.crash("out of memory");
    assert.deepEqual(await waiting, { status: "gone" });
    assert.deepEqual(await views.open(document, view), { status: "gone" });
    assert.deepEqual(await views.open("doc_0", 1), { status: "gone" });
});

test("what one call can't carry comes a part at a time", async (t) => {
    const text = Array.from({ length: 40_000 }, (_, i) => `${i},`).join("");
    const { views, document, view } = await viewed(t, { text });
    const opened = await views.open(document, view);
    assert.ok(opened.status === "open");
    const sent = opened.package!;
    const parts = [Buffer.from(sent.data, "base64")];
    for (let here = parts[0]!.length; here < sent.size; here += parts.at(-1)!.length) {
        const { data } = views.bytes(sent.id!, here);
        assert.ok(data.length < 100_000, "Claude gives an app no more in a call");
        parts.push(Buffer.from(data, "base64"));
    }
    assert.ok(parts.length > 2);
    assert.equal(Buffer.concat(parts).toString(), `package of ${text}`);
    assert.throws(() => views.bytes("none", 0), /ask for them afresh/u);
});

test("under a license without collaboration, a view shows pictures, as no copy could follow", async (t) => {
    const { views, document, view, insert, changes } = await viewed(t, { features: ["editing"] });
    const opened = await views.open(document, view);
    assert.ok(opened.status === "open");
    assert.equal(opened.pictures, true);
    assert.equal(opened.package, undefined);
    const page = await views.page(document, view, 1);
    assert.ok(page.status === "open");
    assert.equal(page.pages, 1);
    assert.equal(decoded(page.png), "page of Report.");
    await insert(" More.");
    const changed = { status: "open", name: "report.docx", change: 1, place: { page: 1 } };
    assert.deepEqual(await changes(0), changed);
});

test("a view runs on the server's license, whether the document is open or closed", async (t) => {
    const licensed = { license: "key", domain: "example.com", disableTelemetry: true };
    const { documents, views, document, view } = await viewed(t, { licensed });
    const opened = await views.open(document, view);
    assert.ok(opened.status === "open");
    assert.deepEqual(opened.licensed, licensed);
    assert.equal(decoded(opened.package), "package of Report.");
    await documents.close(document);
    const closed = await views.open(document, view);
    assert.ok(closed.status === "closed");
    assert.deepEqual(closed.licensed, licensed);
});

test("a view of a document that's shared is told where to join it, or given a copy where it can't", async (t) => {
    const { views, document, view, insert, person } = await viewed(t, { shared: true });
    assert.deepEqual(person.asked, [], "nothing is shared until a view asks for it");
    await insert(" One.");
    const opened = await views.open(document, view);
    assert.ok(opened.status === "open");
    assert.equal(opened.package, undefined);
    assert.match(opened.remote!.package, /^http:\/\/127\.0\.0\.1:/u);
    assert.notEqual(opened.remote!.person, "");
    assert.equal(opened.saved, undefined, "it has an edit its file doesn't");
    // The agent's edits are kept, and go on before the view opens it, and each one after, without the person's taken in.
    assert.deepEqual(person.asked, ["send", "address", "send"]);
    await insert(" Two.");
    assert.deepEqual(person.asked, ["send", "address", "send", "send"]);

    const copy = await views.open(document, view, true);
    assert.ok(copy.status === "open");
    assert.equal(copy.remote, undefined);
    assert.equal(decoded(copy.package), "package of Report. One. Two.");
});

test("a document that can't be shared is one to watch", async (t) => {
    const { views, document, view, person } = await viewed(t, { shared: true });
    person.failing = true;
    for (let i = 0; i < 2; i++) {
        const opened = await views.open(document, view);
        assert.ok(opened.status === "open");
        assert.equal(opened.remote, undefined);
        assert.equal(decoded(opened.package), "package of Report.");
    }
});

test("the person saves the document with the edits of both, and the view learns which", async (t) => {
    const { views, sessions, document, view, insert, changes, person, path } = await viewed(t, { shared: true });
    await views.open(document, view);
    await insert(" Mine.");
    person.edit(sessions[0]!, " Theirs.");
    assert.deepEqual(await views.save(document, view, false), {
        status: "saved",
        held: Buffer.from("2").toString("base64"),
    });
    assert.equal(await readFile(path, "utf8"), "Report. Mine. Theirs.");
    const changed = await changes(1, 2);
    assert.ok(changed.status === "open");
    assert.equal(changed.saved, Buffer.from("2").toString("base64"));
});

test("a save of the person's says what's in its way", async (t) => {
    const { documents, views, document, view, insert, path } = await viewed(t, { shared: true });
    await insert(" Mine.");
    await writeFile(path, "Someone else's report.");
    assert.deepEqual(await views.save(document, view, false), { status: "file_changed" });
    assert.equal(await readFile(path, "utf8"), "Someone else's report.");
    assert.equal((await views.save(document, view, true)).status, "saved");
    assert.equal(await readFile(path, "utf8"), "Report. Mine.");

    const { document: draft } = await documents.create("docx");
    const { view: first } = views.show(draft);
    assert.deepEqual(await views.save(draft, first, false), { status: "no_path" });
    views.show(draft);
    assert.deepEqual(await views.save(draft, first, false), { status: "superseded" });
    await documents.close(draft, true);
    assert.deepEqual(await views.save("doc_0", 1, false), { status: "gone" });
});
