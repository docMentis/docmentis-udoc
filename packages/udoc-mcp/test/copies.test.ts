/**
 * Several copies of the server that a client runs from one entry, as ChatGPT's
 * desktop app does: a view that asks a copy without its document gets it from
 * the one that has it, and a page read from any may reach them all.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import type { ViewBytes, ViewChanges, ViewOpened, ViewSaved, ViewStamp } from "../src/protocol.ts";
import { Copies } from "../src/server/copies.ts";
import { DocumentServer } from "../src/server/document-server.ts";
import { Documents } from "../src/server/documents.ts";
import { Links } from "../src/server/links.ts";
import { viewCopyCalls } from "../src/server/view-calls.ts";
import { Views } from "../src/server/views.ts";
import { standInServer } from "./stand-in.ts";

const never = new AbortController().signal;

/** A directory for the copies' notes, and as many copies as are asked for. */
async function copied(t: TestContext) {
    const notes = await realpath(await mkdtemp(join(tmpdir(), "udoc-mcp-")));
    t.after(() => rm(notes, { recursive: true, force: true }));
    const copy = () => {
        const person = standInServer();
        const documents = new Documents(person.server, person.engine);
        const server = new DocumentServer({});
        const copies = new Copies(server, notes);
        const views = new Views(documents, { waitMs: 5000 });
        const links = new Links(documents, views, server, { page: async () => "" });
        links.answerCopies(copies, viewCopyCalls(views));
        /** What the one among the others that has it answers, for a view here. */
        const ask = async <Answer>(name: string, input: object) => {
            const asked = await copies.ask(name, input, never);
            return asked && { ...(asked.answer as Answer), open: asked.open };
        };
        t.after(() => {
            copies.close();
            server.close();
        });
        const open = async (name: string, text = `${name}.`) => {
            const path = join(notes, name);
            await writeFile(path, text);
            const { document } = await documents.open(path);
            return { path, ...views.show(document) };
        };
        return { documents, server, copies, views, links, open, ask };
    };
    return { notes, copy };
}

test("a view that asks a copy without its document gets it from the one that has it", async (t) => {
    const { copy } = await copied(t);
    const [model, idle, viewer] = [copy(), copy(), copy()];
    await model.copies.announce();
    await idle.copies.announce();
    const { document, view, path } = await model.open("report.docx");
    assert.equal(await viewer.views.knows({ document }), undefined);

    const opened = (await viewer.ask<ViewOpened>("view_document", { document, view }))!;
    assert.ok(opened.status === "open" && opened.name === "report.docx" && opened.open);
    // It waits there for the agent's edit, as a view that asked it itself does.
    const changes = viewer.ask<ViewChanges>("view_changes", { document, view, change: opened.change });
    await model.documents.call(document, "insert_text", { text: " More." }, { reading: false });
    assert.equal((await changes)!.status, "open");
    assert.equal((await viewer.ask<ViewSaved>("view_save", { document, view }))!.status, "saved");
    assert.match(await readFile(path, "utf8"), /More/u);

    // The view it's of goes with it, for an older one to step aside.
    model.views.show(document);
    assert.equal((await viewer.ask<ViewOpened>("view_document", { document, view }))!.status, "superseded");
});

test("what's past one call's bytes comes from the copy that has the rest", async (t) => {
    const { copy } = await copied(t);
    const [model, viewer] = [copy(), copy()];
    await model.copies.announce();
    const text = "A long report. ".repeat(10_000);
    const { document, view } = await model.open("long.docx", text);
    await model.documents.close(document, false);
    const { file, open } = (await viewer.ask<{ file: ViewBytes }>("view_document", { document, view }))!;
    assert.equal(open, false, "it's closed there");
    const first = Buffer.from(file.data, "base64");
    assert.ok(first.length < file.size);
    const rest = { id: file.id!, offset: first.length };
    assert.equal(await viewer.views.knows(rest), undefined);
    const { data } = (await viewer.ask<{ data: string }>("view_bytes", rest))!;
    assert.equal(Buffer.from(data, "base64").toString(), text.slice(first.length, 2 * first.length));
});

test("a file the person opens is the document of the copy that has it open", async (t) => {
    const { notes, copy } = await copied(t);
    const [model, viewer] = [copy(), copy()];
    await model.copies.announce();
    const { document, path } = await model.open("report.docx");
    const { view } = (await viewer.ask<ViewStamp>("view_file", { path }))!;
    // The person's own view stays as the agent shows the document again.
    model.views.show(document);
    assert.equal((await viewer.ask<ViewOpened>("view_document", { document, view }))!.status, "open");

    const other = join(notes, "other.docx");
    await writeFile(other, "Other.");
    assert.equal(await viewer.ask("view_file", { path: other }), undefined);
    assert.equal((await model.documents.list()).length, 1, "a copy that's asked opens nothing");
});

test("no copy answers for a document none has, or once the one that has it has ended", async (t) => {
    const { notes, copy } = await copied(t);
    const [model, viewer] = [copy(), copy()];
    await model.copies.announce();
    const { document, view } = await model.open("report.docx");
    const ask = (handle: string) => viewer.ask("view_document", { document: handle, view });
    assert.equal(await ask("doc_0000000000"), undefined);
    assert.ok(await ask(document));
    model.copies.close();
    model.server.close();
    assert.equal(await ask(document), undefined);
    assert.deepEqual(
        (await readdir(notes)).filter((name) => name.startsWith("udoc-mcp-at-")),
        [],
    );
});

test("a page read from any copy may reach each one that's running", async (t) => {
    const { notes, copy } = await copied(t);
    const [model, reader] = [copy(), copy()];
    await model.copies.announce();
    const listens = (await model.server.listen())!;
    const reached = await reader.copies.origins();
    assert.ok(reached.includes(listens));

    // One that was killed left its note, which goes; one that says anything else is no copy's.
    const ended = spawn(process.execPath, ["--version"], { stdio: "ignore" });
    await once(ended, "exit");
    const secret = "a".repeat(22);
    const left = async (name: string, note: object) => {
        await mkdir(join(notes, name));
        await writeFile(join(notes, name, "note.json"), JSON.stringify(note));
    };
    await left("udoc-mcp-at-killed", { pid: ended.pid, address: `http://127.0.0.1:1/${secret}` });
    await left("udoc-mcp-at-afar", { pid: process.pid, address: `http://example.com:80/${secret}` });
    await left("udoc-mcp-at-empty", {});
    assert.deepEqual(await reader.copies.origins(), reached);
    assert.equal((await readdir(notes)).includes("udoc-mcp-at-killed"), false);
});

test("a page read before there's a document may reach the copy that then has one", async (t) => {
    const { copy } = await copied(t);
    // Read from one that ends without a document, and kept by the client.
    const reached = await copy().copies.origins();
    // Each copy that shows one takes a port of its own.
    const listen = async () => {
        const { copies, server } = copy();
        await copies.announce();
        return (await server.listen())!;
    };
    const [first, second] = [await listen(), await listen()];
    assert.notEqual(first, second);
    for (const origin of [first, second]) assert.ok(reached.includes(origin), origin);
});

test("only who has a copy's secret can ask it", async (t) => {
    const { copy } = await copied(t);
    const { server, copies, open } = copy();
    const { document, view } = await open("report.docx");
    const ask = (secret: string) =>
        fetch(`${origin}/${secret}/view_document`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ document, view }),
        });
    const origin = (await server.listen())!;
    assert.equal((await ask(copies.secret)).status, 200);
    assert.equal((await ask("a".repeat(22))).status, 404);
    // It's no link to a page.
    assert.equal((await fetch(`${origin}/${copies.secret}`)).status, 404);
});
