/**
 * The server as a client meets it, in each of the two protocols clients speak:
 * the one that connects with `initialize`, and MCP's since 2026-07-28, which
 * says who's calling in every request.
 */

import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { Documents } from "../src/server/documents.ts";
import { KeptDocuments } from "../src/server/kept-documents.ts";
import { createServer } from "../src/server/server.ts";
import { Views } from "../src/server/views.ts";
import { APP_URI, VIEW_META } from "../src/protocol.ts";
import type { ViewFile, ViewOpened, ViewStamp } from "../src/protocol.ts";
import { PASSWORD, standInServer } from "./stand-in.ts";
import type { Packages } from "./stand-in.ts";

/** The versions a client can be made to speak, by how it negotiates. */
const PROTOCOLS = { "2025-11-25": "legacy", "2026-07-28": "auto" } as const;

/** What a client that shows MCP Apps declares. */
const SHOWS_APPS = { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } };

/** The app's page, for a server that isn't built. */
const PAGE = "<!doctype html><title>The app</title>";

/** Where the app is to reach the documents. */
const ORIGIN = "http://127.0.0.1:47831";

/** A client connected to a server of stand-ins, one that shows MCP Apps with `apps`, and a file for it to open. */
async function connected(
    t: TestContext,
    mode: "legacy" | "auto" = "auto",
    {
        apps = false,
        links = true,
        name = "test-client",
        kept,
    }: { apps?: boolean; links?: boolean; name?: string; kept?: { directory: string; packages: Packages } } = {},
) {
    const person = standInServer("wordprocessing", undefined, kept?.packages);
    const { sessions } = person;
    const documents = new Documents(person.server, person.engine, kept && new KeptDocuments(kept.directory));
    const views = new Views(documents);
    const [ours, theirs] = InMemoryTransport.createLinkedPair();
    const server = serveStdio(
        () =>
            createServer(documents, views, {
                page: async () => PAGE,
                origins: async () => [ORIGIN],
                links: { to: async (handle) => (links ? `${ORIGIN}/link-to-${handle}` : undefined) },
            }),
        { transport: theirs },
    );
    const client = new Client(
        { name, title: "Test Client", version: "1.0.0" },
        { versionNegotiation: { mode }, ...(apps ? { capabilities: SHOWS_APPS } : {}) },
    );
    await client.connect(ours);
    const directory = await mkdtemp(join(tmpdir(), "udoc-mcp-"));
    t.after(async () => {
        await client.close();
        await server.close();
        await rm(directory, { recursive: true, force: true });
    });
    const path = join(directory, "report.docx");
    await writeFile(path, "Report.");
    const call = async (name: string, args: Record<string, unknown>) => {
        const { content, isError } = await client.callTool({ name, arguments: args });
        return { content: content as { type: string; text?: string; data?: string }[], isError: isError === true };
    };
    const open = async () => {
        const { content } = await call("open_document", { path });
        return JSON.parse(content[0]!.text!) as { document: string; reads: string[]; edits: string[] };
    };
    return { client, documents, sessions, person, path, call, open };
}

for (const [version, mode] of Object.entries(PROTOCOLS)) {
    test(`${version}: the list of tools is the same before and after a document opens`, async (t) => {
        const { client, open } = await connected(t, mode);
        assert.equal(client.getNegotiatedProtocolVersion(), version);
        const before = await client.listTools();
        await open();
        assert.deepEqual((await client.listTools()).tools, before.tools);
        assert.ok(JSON.stringify(before.tools).length < 12_000, "the list is small enough for every client to load");
    });

    test(`${version}: the app is listed to a client that shows MCP Apps, and to no other`, async (t) => {
        const plain = await connected(t, mode);
        const without = (await plain.client.listTools()).tools;
        const listed = without.map(({ name }) => name);
        assert.equal(listed.length, 11);
        assert.ok(!listed.some((name) => name.startsWith("view_")));
        const link = without.find(({ name }) => name === "show_document")!;
        assert.match(link.description!, /^Gives a link/u);
        assert.equal(link._meta, undefined);
        assert.deepEqual((await plain.client.listResources()).resources, []);
        const { content } = await plain.call("open_document", { path: plain.path });
        assert.doesNotMatch(content[1]!.text!, /The person sees it/u);
        assert.match(content[1]!.text!, /show_document gives a link/u);

        const { client, path } = await connected(t, mode, { apps: true });
        const { tools } = await client.listTools();
        const added = tools.filter(({ name }) => !listed.includes(name));
        assert.deepEqual(
            added.map(({ name }) => name),
            ["view_file", "view_document", "view_save", "view_changes", "view_page", "view_bytes"],
        );
        for (const { name, _meta } of added) {
            assert.deepEqual((_meta!["ui"] as { visibility: string[] }).visibility, ["app"], `${name} is the app's`);
        }
        // A client mounts the app afresh for each call of a tool that names it, so an edit's doesn't.
        const showing = tools.filter(({ _meta }) => (_meta?.["ui"] as { resourceUri?: string })?.resourceUri);
        assert.deepEqual(
            showing.map(({ name }) => name),
            ["open_document", "create_document", "show_document", "view_file"],
        );
        // ChatGPT opens a file with the app where a tool of it says which.
        const { entrypoints } = added[0]!._meta!["openai/ui"] as {
            entrypoints: { type: string; extensions: string[] }[];
        };
        assert.equal(entrypoints[0]!.type, "file");
        for (const extension of [".docx", ".pptx", ".xlsx", ".pdf"]) {
            assert.ok(entrypoints[0]!.extensions.includes(extension), extension);
        }
        const { resources } = await client.listResources();
        assert.deepEqual(
            resources.map(({ uri }) => uri),
            [APP_URI],
        );
        const { contents } = await client.readResource({ uri: APP_URI });
        assert.equal((contents[0] as { text: string }).text, PAGE);
        const { csp } = contents[0]!._meta!["ui"] as { csp: { connectDomains: string[] } };
        assert.deepEqual(csp.connectDomains.slice(0, 2), [ORIGIN, "ws://127.0.0.1:47831"]);
        // ChatGPT lets a page reach this computer only where it asks to.
        assert.deepEqual(contents[0]!._meta!["openai/ui"], { permissions: { loopbackNetwork: {} } });
        const opened = await client.callTool({ name: "open_document", arguments: { path } });
        assert.match((opened.content[1] as { text: string }).text, /The person sees it/u);
    });

    test(`${version}: Codex is listed the app's tools, for what opens a file, whether or not it says it shows apps`, async (t) => {
        const { client } = await connected(t, mode, { name: "codex-mcp-client" });
        const { tools } = await client.listTools();
        const named = (wanted: string) => tools.find(({ name }) => name === wanted)!;
        assert.equal(tools.filter(({ name }) => name.startsWith("view_")).length, 6);
        assert.ok(named("view_file")._meta!["openai/ui"]);
        assert.match(named("show_document").description!, /^Gives a link/u);
        assert.equal(named("show_document")._meta, undefined);
    });

    test(`${version}: the server goes by both names a person may ask for it by`, async (t) => {
        const { client } = await connected(t, mode);
        assert.equal(client.getServerVersion()?.name, "docMentis");
        const instructions = client.getInstructions() ?? "";
        assert.match(instructions, /^docMentis, also called udoc,/);
        assert.ok(instructions.length < 4096, "Claude Code cuts them off there");
    });

    test(`${version}: the agent is told what its client calls the tools, and that a handle isn't the file's`, async (t) => {
        const { client, call } = await connected(t, mode);
        const { content } = await call("create_document", { format: "docx" });
        for (const told of [client.getInstructions() ?? "", content[1]!.text!]) {
            assert.match(told, /under longer names, such as `mcp__docMentis__read_document`/u);
            assert.match(told, /handle.*to the person/su);
        }
    });

    test(`${version}: an edit is signed with the client's name`, async (t) => {
        const { sessions, call, open } = await connected(t, mode);
        const { document } = await open();
        await call("edit_document", { document, tool: "insert_text", input: { text: " More." } });
        const { readFile: _, ...known } = sessions[0]!.contexts.at(-1)!;
        assert.deepEqual(known, { fileName: "report.docx", agentName: "Test Client" });
    });
}

test("a tool reads a file by its path, from the server's working directory or the person's home", async (t) => {
    const { sessions, call, open, path } = await connected(t);
    const { document } = await open();
    await call("edit_document", { document, tool: "insert_text", input: { text: " More." } });
    const { readFile } = sessions[0]!.contexts.at(-1)!;
    assert.ok(readFile);
    const read = async (from: string) => new TextDecoder().decode(await readFile(from));
    assert.equal(await read(path), "Report.");
    assert.equal(await read(relative(process.cwd(), path)), "Report.");
    assert.equal(await read(`~/${relative(homedir(), path)}`), "Report.");
    await assert.rejects(read(`${path}.png`), /no such file/u);
});

test("only what reads says it does, for a client that lets an agent read without asking", async (t) => {
    const { client } = await connected(t);
    const { tools } = await client.listTools();
    const reading = tools.filter(({ annotations }) => annotations?.readOnlyHint).map(({ name }) => name);
    assert.deepEqual(reading, [
        "open_document",
        "list_documents",
        "describe_tools",
        "read_document",
        "read_guide",
        "show_document",
    ]);
    const destroying = tools.filter(({ annotations }) => annotations?.destructiveHint).map(({ name }) => name);
    assert.deepEqual(destroying, ["edit_document", "save_document", "export_document", "close_document"]);
});

test("a document opened names its tools and briefs the agent, unless it has been briefed", async (t) => {
    const { call, path } = await connected(t);
    const { content } = await call("open_document", { path });
    const opened = JSON.parse(content[0]!.text!);
    assert.deepEqual(opened.reads, ["get_editor_state", "read_text", "render_pages"]);
    assert.deepEqual(opened.edits, ["insert_text", "copy_of"]);
    assert.ok(opened.guides.some(({ name }: { name: string }) => name === "word-styles"));
    assert.match(content[1]!.text!, /^# Working in docMentis/u);
    assert.match(content[1]!.text!, /## Calling the tools/u);
    assert.doesNotMatch(content[1]!.text!, /can't open another document, or save/u);

    const brief = await call("open_document", { path, briefing: false });
    assert.equal(brief.content.length, 1);
    assert.deepEqual(Object.keys(JSON.parse(brief.content[0]!.text!)).sort(), [
        "alreadyOpen",
        "docType",
        "document",
        "path",
        "unsavedChanges",
    ]);
});

test("a tool described says what to run it with, and its input", async (t) => {
    const { call, open } = await connected(t);
    const { document } = await open();
    const { content } = await call("describe_tools", { document, tools: ["read_text", "insert_text"] });
    const [read, insert] = JSON.parse(content[0]!.text!);
    assert.equal(read.run, "read_document");
    assert.equal(insert.run, "edit_document");
    assert.deepEqual(Object.keys(insert), ["name", "run", "description", "inputSchema"]);
});

test("a tool that edits doesn't run as a read", async (t) => {
    const { call, open } = await connected(t);
    const { document } = await open();
    const { content, isError } = await call("read_document", { document, tool: "insert_text", input: { text: "!" } });
    assert.equal(isError, true);
    assert.match(content[0]!.text!, /call it with edit_document/u);
    const read = await call("read_document", { document, tool: "read_text" });
    assert.equal(JSON.parse(read.content[0]!.text!).text, "Report.");
});

test("a text stays in the JSON without its source, and a picture is given as one", async (t) => {
    const { call, open } = await connected(t);
    const { document } = await open();
    const read = await call("read_document", { document, tool: "read_text" });
    assert.deepEqual(read.content, [{ type: "text", text: '{"text":"Report.","version":"0"}' }]);
    const render = await call("read_document", { document, tool: "render_pages" });
    assert.deepEqual(render.content, [
        { type: "text", text: '{"image":"[image 1]","version":"0"}' },
        { type: "image", mimeType: "image/png", data: "AAA" },
    ]);
});

test("a failure is a result that says why, for the agent to act on", async (t) => {
    const { call, open } = await connected(t);
    const { document } = await open();
    const failure = async (name: string, args: Record<string, unknown>) => {
        const { content, isError } = await call(name, args);
        assert.equal(isError, true);
        return content[0]!.text!;
    };
    const edit = (tool: string, input: Record<string, unknown>) => failure("edit_document", { document, tool, input });
    assert.equal(await edit("insert_text", { text: "stale" }), "The text has changed.");
    const described = await call("describe_tools", { document, tools: ["insert_text"] });
    const [{ inputSchema }] = JSON.parse(described.content[0]!.text!);
    const [why, takes] = (await edit("insert_text", {})).split("\n\nThe input `insert_text` takes: ");
    assert.match(why!, /expected string/u);
    assert.deepEqual(JSON.parse(takes!), inputSchema, "the schema comes with the refusal, for the next call");
    assert.match(await edit("type_text", {}), /There is no tool `type_text`.*insert_text/u);
    assert.match(await edit("describe_tools", { tools: ["insert_text"] }), /the server's own tools.*call it itself/u);
    assert.match(await failure("save_document", { document: "doc_0" }), /No document `doc_0` is open/u);
    assert.match(await failure("read_guide", { name: "none" }), /There is no guide `none`/u);
});

test("a new document whose handle is lost is found again, with the edits it holds", async (t) => {
    const { call, open } = await connected(t);
    const list = async () => JSON.parse((await call("list_documents", {})).content[0]!.text!).documents;
    assert.deepEqual(await list(), []);
    const created = JSON.parse((await call("create_document", { format: "docx" })).content[0]!.text!);
    await call("edit_document", { document: created.document, tool: "insert_text", input: { text: "Draft." } });
    const opened = await open();
    const listed = await list();
    assert.deepEqual(listed[0], { document: created.document, docType: "wordprocessing", unsavedChanges: true });
    assert.equal(listed[1].document, opened.document);
    assert.equal(listed[1].unsavedChanges, false);
    await call("close_document", { document: created.document, discard: true });
    assert.deepEqual(
        (await list()).map(({ document }: { document: string }) => document),
        [opened.document],
    );
});

test("a document shown gives the app its stamp, and the model nothing of it", async (t) => {
    const { client, path } = await connected(t, "auto", { apps: true });
    const opened = await client.callTool({ name: "open_document", arguments: { path, briefing: false } });
    const stamp = opened._meta?.[VIEW_META] as ViewStamp;
    const { document } = JSON.parse((opened.content[0] as { text: string }).text) as { document: string };
    assert.equal(stamp.document, document);
    assert.doesNotMatch(JSON.stringify(opened.content), /"view"/u);
    // Or the agent shows it again at once, in a second view.
    assert.match((opened.content[1] as { text: string }).text, /^This call shows the document to the person/u);

    const view = async ({ document, view }: ViewStamp) => {
        const { structuredContent } = await client.callTool({ name: "view_document", arguments: { document, view } });
        return structuredContent as unknown as ViewOpened;
    };
    assert.equal((await view(stamp)).status, "open");
    const again = await client.callTool({ name: "show_document", arguments: { document, page: 3 } });
    assert.deepEqual(JSON.parse((again.content[0] as { text: string }).text), { shown: document });
    assert.match((again.content[1] as { text: string }).text, /^This call shows the document to the person/u);
    assert.deepEqual(await view(stamp), { status: "superseded" });
    const shown = await view(again._meta?.[VIEW_META] as ViewStamp);
    assert.ok(shown.status === "open");
    assert.deepEqual(shown.place, { page: 3 });
});

test("a view of an older chat opens its document again, where it can", async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "udoc-mcp-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const packages: Packages = new Map();
    /** A server started afresh, as a client does, with what's kept of the ones before it. */
    const started = async () => {
        const kept = { directory: join(directory, "kept"), packages };
        const { client, call, documents } = await connected(t, "auto", { apps: true, kept });
        const show = async (name: string, args: Record<string, unknown>) =>
            (await client.callTool({ name, arguments: args }))._meta?.[VIEW_META] as ViewStamp;
        const view = async (of: ViewStamp, reopen = true) =>
            (await client.callTool({ name: "view_document", arguments: { ...of, reopen } }))
                .structuredContent as unknown as ViewOpened;
        return { call, show, view, documents };
    };
    const at = async (name: string, text = `${name}.`) => {
        await writeFile(join(directory, name), text);
        return join(directory, name);
    };
    const opened = async (opening: Promise<ViewOpened>) => {
        const open = await opening;
        assert.ok(open.status === "open" && open.remote, "the person can edit it");
        return open;
    };

    const before = await started();
    const path = await at("report.docx");
    const first = await before.show("open_document", { path });
    const second = await before.show("show_document", { document: first.document });
    const renamed = await before.show("create_document", { format: "docx" });
    await before.call("save_document", { document: renamed.document, path: join(directory, "saved.docx") });
    const unsaved = await before.show("create_document", { format: "docx" });
    const draft = await before.show("create_document", { format: "docx" });
    const text = { text: " Draft." };
    await before.call("edit_document", { document: draft.document, tool: "insert_text", input: text });
    const lost = await before.show("open_document", { path: await at("lost.docx") });
    await rm(join(directory, "lost.docx"));
    const locked = await before.show("open_document", { path: await at("locked.docx", "locked"), password: PASSWORD });
    before.documents.leave();
    assert.equal(packages.size, 1, "what its file has all of is kept no more");

    const { show, view, call } = await started();
    assert.deepEqual(await view(second, false), { status: "gone" }, "from its file only for a view that asks for it");
    assert.equal((await opened(view(second))).name, "report.docx");
    assert.deepEqual(await view(first), { status: "superseded" }, "the later view is the one that opens it");
    await opened(view(second));
    const again = await show("open_document", { path });
    assert.equal(again.document, second.document, "it's the agent's too, by the same handle");
    assert.deepEqual(await view(second), { status: "superseded" });
    assert.equal((await opened(view(renamed))).name, "saved.docx");

    // Never saved, it's all in what's kept.
    const drafted = await opened(view(draft, false));
    assert.equal(drafted.saved, undefined);
    const read = await call("read_document", { document: draft.document, tool: "read_text" });
    assert.match(JSON.parse(read.content[0]!.text!).text, / Draft\.$/u);

    for (const [of, why] of [
        [unsaved, /^This document was never saved to a file/u],
        [lost, /^It didn't open: There is no file at /u],
        [locked, /^This file needs a password\./u],
    ] as const) {
        const gone = await view(of);
        assert.ok(gone.status === "gone");
        assert.match(gone.why!, why);
    }

    // One closed meanwhile opens to edit, or where its file can't, as it was.
    const { document } = again;
    await call("close_document", { document });
    assert.equal((await view(again, false)).status, "closed");
    await opened(view(again));
    await call("close_document", { document });
    // Its file open as another document by then, it's that one.
    const other = await show("open_document", { path });
    assert.notEqual(other.document, document);
    const reopened = await view(again);
    assert.ok(reopened.status === "reopened" && reopened.document === other.document);
    await opened(view({ document: other.document, view: reopened.view }));
    const refused = await call("read_document", { document, tool: "read_text" });
    assert.match(refused.content[0]!.text!, /is open: it was closed/u);
});

test("the agent is told not to link to a document the person sees, as it saves it", async (t) => {
    const { call, open, path } = await connected(t, "auto", { apps: true });
    const { document } = await open();
    const { content } = await call("save_document", { document });
    assert.equal(JSON.parse(content[0]!.text!).path, path);
    assert.match(content[1]!.text!, /no link to it/u);

    const plain = await connected(t);
    const saved = await plain.call("save_document", { document: (await plain.open()).document });
    assert.equal(saved.content.length, 1);
});

test("a file the person opens is the agent's document of it, where the client says which file it is", async (t) => {
    const { client, path, open } = await connected(t, "auto", { apps: true });
    const { document } = await open();
    const file = { name: "report.docx", resourceUri: "codex-resource://report" };
    const opened = async (_meta?: Record<string, unknown>) => {
        const params = { name: "view_file", arguments: { file }, ...(_meta ? { _meta } : {}) };
        return (await client.callTool(params)).structuredContent as ViewFile;
    };
    const at = (path: string) => ({ "openai/resource": { path } });
    const shown = await opened(at(path));
    assert.ok(shown.status === "open");
    assert.equal(shown.document, document);

    const other = join(path, "..", "other.docx");
    await writeFile(other, "Other.");
    const fresh = await opened(at(other));
    assert.ok(fresh.status === "open" && fresh.document !== document);

    await writeFile(other.replace("other", "locked"), "locked");
    const failures: [Record<string, unknown> | undefined, RegExp][] = [
        [undefined, /^This file can't be opened here\.$/u],
        [at(join(path, "..", "none.docx")), /^It didn't open: There is no file at /u],
        [at(other.replace("other", "locked")), /^This file needs a password\./u],
    ];
    for (const [meta, why] of failures) {
        const failed = await opened(meta);
        assert.ok(failed.status === "failed");
        assert.match(failed.why, why);
    }
});

test("the agent is told the person has edited the document, with what it reads next", async (t) => {
    const { client, sessions, person, path } = await connected(t, "auto", { apps: true });
    const call = async (name: string, args: Record<string, unknown>) => {
        const { content, isError, _meta } = await client.callTool({ name, arguments: args });
        return { texts: content.map((block) => (block as { text: string }).text), isError: isError === true, _meta };
    };
    const opened = await call("open_document", { path, briefing: false });
    const { document, view } = opened._meta?.[VIEW_META] as ViewStamp;
    const { structuredContent } = await client.callTool({ name: "view_document", arguments: { document, view } });
    const shown = structuredContent as unknown as ViewOpened;
    assert.ok(shown.status === "open" && shown.remote, "the person can edit it");

    const read = () => call("read_document", { document, tool: "read_text" });
    assert.equal((await read()).texts.length, 1);
    person.edit(sessions[0]!, " Theirs.");
    const { texts } = await read();
    assert.equal(JSON.parse(texts[0]!).text, "Report. Theirs.");
    assert.match(texts[1]!, /^The person has edited this document/u);
    assert.equal((await read()).texts.length, 1, "once is enough");

    person.edit(sessions[0]!, " More.");
    const listed = JSON.parse((await call("list_documents", {})).texts[0]!);
    assert.equal(listed.documents[0].personEdited, true);
    assert.equal(listed.documents[0].unsavedChanges, true);
});

test("show_document gives a link where the client shows no apps, and what to do with it", async (t) => {
    const { call, open } = await connected(t);
    const { document } = await open();
    const { content, isError } = await call("show_document", { document, page: 2 });
    assert.equal(isError, false);
    assert.deepEqual(JSON.parse(content[0]!.text!), { url: `${ORIGIN}/link-to-${document}` });
    assert.match(content[1]!.text!, /^Give the person `url`/u);
    assert.match(content[1]!.text!, /they're the collaborator `.+` in get_editor_state/u);

    const missing = await call("show_document", { document: "doc_0" });
    assert.equal(missing.isError, true);
});

test("show_document says so where there's nowhere to show one, or no document", async (t) => {
    const plain = await connected(t, "auto", { links: false });
    const { document } = await plain.open();
    const nowhere = await plain.call("show_document", { document });
    assert.equal(nowhere.isError, true);
    assert.match(nowhere.content[0]!.text!, /no view/u);
    const { call } = await connected(t, "auto", { apps: true });
    const unknown = await call("show_document", { document: "doc_0" });
    assert.equal(unknown.isError, true);
    assert.match(unknown.content[0]!.text!, /No document `doc_0` is open/u);
});
