/**
 * A document outlasts the server it was open in, with the edits its file
 * doesn't have, and is open in one copy of the server at a time, for the agent
 * and the person alike.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { agentCopyCalls, agentTools } from "../src/server/agent-tools.ts";
import { Copies } from "../src/server/copies.ts";
import { DocumentServer } from "../src/server/document-server.ts";
import { Documents } from "../src/server/documents.ts";
import { KeptDocuments } from "../src/server/kept-documents.ts";
import { Links } from "../src/server/links.ts";
import { viewCopyCalls } from "../src/server/view-calls.ts";
import { Views } from "../src/server/views.ts";
import { Whereabouts } from "../src/server/whereabouts.ts";
import { PASSWORD, standInServer } from "./stand-in.ts";
import type { Packages } from "./stand-in.ts";

const never = new AbortController().signal;

/** A directory for files, and servers that start and end, each with what's kept of those before it. */
async function kept(t: TestContext) {
    const directory = await realpath(await mkdtemp(join(tmpdir(), "udoc-mcp-")));
    const packages: Packages = new Map();
    const started: (() => Promise<void>)[] = [];
    t.after(async () => {
        for (const end of started) await end();
        await rm(directory, { recursive: true, force: true });
    });
    const state = join(directory, "kept");
    const notes = join(directory, "notes");
    await mkdir(notes);

    /** A server started, as `src/server/main.ts` does it. */
    const start = ({ apps = true } = {}) => {
        const person = standInServer("wordprocessing", undefined, packages);
        const records = new KeptDocuments(state);
        const documents = new Documents(person.server, person.engine, records);
        const server = new DocumentServer({});
        const copies = new Copies(server, notes);
        const views = new Views(documents, { waitMs: 50 });
        const links = new Links(documents, views, server, { page: async () => "" });
        const whereabouts = new Whereabouts(documents, copies);
        const tools = agentTools(documents, views, { whereabouts, links, announce: () => copies.announce() });
        links.answerCopies(copies, [...viewCopyCalls(views), ...agentCopyCalls(tools)]);
        let ended = false;
        const end = async () => {
            if (ended) return;
            ended = true;
            await documents.settle();
            // What's being written as a process ends isn't written after it.
            await records.of("doc_0");
            copies.close();
            documents.leave();
            server.close();
        };
        started.push(end);
        /** What a tool answers the agent: its JSON, and what's said beside it. */
        const call = async (name: string, input: object) => {
            const tool = tools.find((each) => each.name === name)!;
            const { content, isError } = await tool.run(input, { apps }, never);
            const [first, ...rest] = content.map((part) => (part as { text: string }).text);
            assert.notEqual(isError, true, first);
            const said = JSON.parse(first!) as Record<string, unknown>;
            return { ...said, beside: rest.join("\n") } as Record<string, string> & { beside: string };
        };
        const refused = async (name: string, input: object) => {
            const { content, isError } = await tools.find((each) => each.name === name)!.run(input, { apps }, never);
            assert.equal(isError, true);
            return (content[0] as { text: string }).text;
        };
        const insert = (document: string, text: string) => ({ document, tool: "insert_text", input: { text } });
        const read = async (document: string) => call("read_document", { document, tool: "read_text" });
        return { person, documents, copies, views, whereabouts, call, refused, read, insert, end };
    };
    const at = async (name: string, text = "Report.") => {
        await writeFile(join(directory, name), text);
        return join(directory, name);
    };
    const records = async () => (await readdir(join(state, "documents")).catch(() => [])).length;
    return { directory, packages, start, at, records };
}

test("a document is as it was left, for the agent by the handle it had", async (t) => {
    const { start, at, packages } = await kept(t);
    const path = await at("report.docx");
    const before = start();
    const { document } = await before.call("open_document", { path, briefing: false });
    await before.call("edit_document", before.insert(document!, " Mine."));
    before.person.edit(before.person.sessions[0]!, " Theirs.");
    await before.end();
    assert.equal(await readFile(path, "utf8"), "Report.", "its file changes only with a save");

    const { call, refused, read, insert, views, end } = start();
    // What the agent read before may have moved.
    assert.match(await refused("edit_document", insert(document!, " More.")), /^Nothing was changed: .* opened again/u);
    await call("edit_document", insert(document!, " More."));
    assert.equal((await read(document!))["text"], "Report. Mine. Theirs. More.");
    assert.equal((await read(document!)).beside, "");
    assert.equal(views.shows(document!), true);
    const saved = await call("save_document", { document });
    assert.equal(saved["unsavedChanges"], false);
    assert.equal(await readFile(path, "utf8"), "Report. Mine. Theirs. More.");
    await end();
    assert.equal(packages.size, 0, "its file has it all");
});

test("the agent is told, whichever way it comes back to the document", async (t) => {
    const { start, at } = await kept(t);
    const path = await at("report.docx");
    const first = start();
    const { document } = await first.call("open_document", { path, briefing: false });
    await first.call("edit_document", first.insert(document!, " Mine."));
    await first.end();

    const reading = start();
    assert.match((await reading.read(document!)).beside, /^This document has been opened again/u);
    await reading.end();
    const opening = start();
    const opened = await opening.call("open_document", { path });
    assert.deepEqual([opened["document"], opened["reopened"], opened["unsavedChanges"]], [document, true, true]);
    assert.match(opened.beside, /It has edits from before that were never saved/u);
    assert.doesNotMatch((await opening.call("open_document", { path })).beside, /edits from before/u);
    await opening.end();
    const listing = start();
    const { documents, others } = (await listing.call("list_documents", {})) as unknown as Record<string, object[]>;
    assert.deepEqual(documents, []);
    assert.deepEqual(others, [{ document, path, docType: "wordprocessing" }]);
    // To go without them, as the agent is told.
    assert.match(await listing.refused("close_document", { document }), /edits that aren't saved/u);
    await listing.call("close_document", { document, discard: true });
    const afresh = await listing.call("open_document", { path });
    assert.notEqual(afresh["document"], document);
    assert.equal((await listing.read(afresh["document"]!))["text"], "Report.");
});

test("a new document that was never saved is there to save", async (t) => {
    const { directory, start } = await kept(t);
    const before = start();
    const { document } = await before.call("create_document", { format: "docx", briefing: false });
    await before.call("edit_document", before.insert(document!, " Draft."));
    await before.end();
    const { call, refused } = start();
    assert.match(await refused("save_document", { document }), /is new and has no file yet/u);
    const path = join(directory, "draft.docx");
    await call("save_document", { document, path });
    assert.match(await readFile(path, "utf8"), / Draft\.$/u);
});

test("a file changed meanwhile opens as it is, beside the edits kept from before", async (t) => {
    const { start, at } = await kept(t);
    const path = await at("report.docx");
    const before = start();
    const { document } = await before.call("open_document", { path, briefing: false });
    await before.call("edit_document", before.insert(document!, " Mine."));
    await before.end();
    await writeFile(path, "Somebody else's report.");

    const { call, refused, read } = start();
    const opened = await call("open_document", { path });
    assert.notEqual(opened["document"], document);
    assert.ok(opened.beside.includes(`\`${document}\``));
    assert.equal((await read(opened["document"]!))["text"], "Somebody else's report.");
    assert.equal((await read(document!))["text"], "Report. Mine.");
    assert.match(await refused("save_document", { document }), /has changed since it was opened here/u);
    assert.equal(await readFile(path, "utf8"), "Somebody else's report.");
});

test("what nobody was shown, or takes a password, goes with the server", async (t) => {
    const { start, at, packages, records } = await kept(t);
    const server = start({ apps: false });
    const path = await at("report.docx");
    const { document } = await server.call("open_document", { path, briefing: false });
    await server.call("edit_document", server.insert(document!, " Mine."));
    await server.end();
    assert.equal(packages.size, 0);
    assert.equal(await records(), 0);

    const shows = start();
    const locked = { path: await at("locked.docx", "locked"), password: PASSWORD, briefing: false };
    const { document: secret } = await shows.call("open_document", locked);
    await shows.call("edit_document", shows.insert(secret!, " Mine."));
    await shows.end();
    assert.equal(packages.size, 0);
    assert.match(await start().refused("read_document", { document: secret, tool: "read_text" }), /needs a password/u);

    // Shown by a link, it's the person's as well.
    const links = start({ apps: false });
    const { document: linked } = await links.call("open_document", { path, briefing: false });
    await links.call("edit_document", links.insert(linked!, " Mine."));
    await links.call("show_document", { document: linked });
    await links.end();
    assert.equal((await start({ apps: false }).read(linked!))["text"], "Report. Mine.");
});

test("a package is kept where the person may have edited it since it was saved", async (t) => {
    const { start, at, packages } = await kept(t);
    const server = start();
    const { document } = await server.call("open_document", { path: await at("report.docx"), briefing: false });
    server.person.edit(server.person.sessions[0]!, " Theirs.");
    await server.call("save_document", { document });
    server.person.edit(server.person.sessions[0]!, " More.");
    await server.end();
    assert.equal(packages.size, 1);
    assert.equal((await start().read(document!))["text"], "Report. Theirs. More.");
});

test("a package goes where the person only looked", async (t) => {
    const { start, at, packages } = await kept(t);
    const server = start();
    const { document } = await server.call("open_document", { path: await at("report.docx"), briefing: false });
    assert.equal((await server.views.open(document!, 1)).status, "open");
    server.person.join(server.person.sessions[0]!);
    await server.end();
    assert.equal(packages.size, 0);
});

test("a package that doesn't open any more stays, and its file opens", async (t) => {
    const { start, at, packages } = await kept(t);
    const path = await at("report.docx");
    const before = start();
    const { document } = await before.call("open_document", { path, briefing: false });
    await before.call("edit_document", before.insert(document!, " Mine."));
    await before.end();
    const [id, left] = [...packages][0]!;
    left.foreign = true;

    const { call, refused, read } = start();
    assert.match(await refused("read_document", { document, tool: "read_text" }), /of another version/u);
    const opened = await call("open_document", { path });
    assert.notEqual(opened["document"], document);
    assert.match(opened.beside, /doesn't open here: this package is of another version\. .* Tell the person\./u);
    assert.equal((await read(opened["document"]!))["text"], "Report.");
    assert.equal(packages.get(id), left);
});

test("a document whose engine crashed opens again with every edit", async (t) => {
    const { start, at } = await kept(t);
    const { call, read, insert, person, views } = start();
    const { document } = await call("open_document", { path: await at("report.docx"), briefing: false });
    await call("edit_document", insert(document!, " Mine."));
    const { change } = (await views.open(document!, 1)) as { change: number };
    person.sessions[0]!.crash("unreachable");
    await new Promise((resolve) => setImmediate(resolve));
    // The view is to open it again as well, and its numbers are of the one that's gone.
    assert.deepEqual(await views.changes(document!, 1, { change }), { status: "gone" });
    assert.equal((await read(document!))["text"], "Report. Mine.");
    assert.deepEqual(await views.changes(document!, 1, { change }), { status: "gone" });
    const opened = await views.open(document!, 1);
    assert.ok(opened.status === "open" && opened.change > change);
});

test("the agent's copy and the view's have one document between them", async (t) => {
    const { start, at, packages } = await kept(t);
    const path = await at("report.docx");
    const before = start();
    const { document } = await before.call("open_document", { path, briefing: false });
    await before.call("edit_document", before.insert(document!, " Mine."));
    await before.end();

    // The view of an older chat opens it, and then the agent works on it, from another copy.
    const [viewer, model] = [start(), start()];
    const found = await viewer.whereabouts.find(document!, () => Promise.resolve(undefined), { again: "file" });
    assert.deepEqual(found, { here: document });
    await viewer.views.open(document!, 1);
    const opened = await model.call("open_document", { path });
    assert.equal(opened["document"], document);
    await model.call("edit_document", model.insert(document!, " More."));
    viewer.person.edit(viewer.person.sessions[0]!, " Theirs.");
    const read = await model.read(document!);
    assert.equal(read["text"], "Report. Mine. More. Theirs.");
    assert.match(read.beside, /^The person has edited this document/u);
    assert.equal(model.person.sessions.length, 0, "it's open in the one copy alone");
    // A view the agent has it shown in is that copy's, and takes the place of the one before.
    await model.call("show_document", { document });
    assert.deepEqual(await viewer.views.open(document!, 1), { status: "superseded" });

    // An agent whose client shows no one anything has the file to itself.
    const apart = start({ apps: false });
    const own = await apart.call("open_document", { path, briefing: false });
    assert.notEqual(own["document"], document);

    // Closed there, it's closed; and once that copy ends, the agent's own has it.
    await model.call("edit_document", model.insert(document!, " Last."));
    await viewer.end();
    assert.equal((await model.read(document!))["text"], "Report. Mine. More. Theirs. Last.");
    await model.call("save_document", { document });
    await model.call("close_document", { document });
    assert.match(await model.refused("read_document", { document, tool: "read_text" }), /it was closed/u);
    await apart.end();
    assert.equal(packages.size, 0);
});

test("of two copies that open a document at once, one does", async (t) => {
    const { start, at } = await kept(t);
    const before = start();
    const { document } = await before.call("open_document", { path: await at("report.docx"), briefing: false });
    await before.call("edit_document", before.insert(document!, " Mine."));
    await before.end();
    const copies = [start(), start(), start()];
    const read = await Promise.all(copies.flatMap(({ read }) => [read(document!), read(document!)]));
    assert.deepEqual(new Set(read.map((each) => each["text"])), new Set(["Report. Mine."]));
    const sessions = copies.map(({ person }) => person.sessions.length);
    assert.equal(
        sessions.reduce((all, each) => all + each),
        1,
    );
});
