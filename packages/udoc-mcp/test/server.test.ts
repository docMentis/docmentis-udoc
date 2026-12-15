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
import { createServer } from "../src/server/server.ts";
import { standInEngine } from "./stand-in.ts";

/** The versions a client can be made to speak, by how it negotiates. */
const PROTOCOLS = { "2025-11-25": "legacy", "2026-07-28": "auto" } as const;

/** A client connected to a server of stand-ins, and a file for it to open. */
async function connected(t: TestContext, mode: "legacy" | "auto" = "auto") {
    const { engine, sessions } = standInEngine();
    const documents = new Documents(engine);
    const [ours, theirs] = InMemoryTransport.createLinkedPair();
    const server = serveStdio(() => createServer(documents), { transport: theirs });
    const client = new Client(
        { name: "test-client", title: "Test Client", version: "1.0.0" },
        { versionNegotiation: { mode } },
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
    return { client, sessions, path, call, open };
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
    assert.deepEqual(reading, ["open_document", "list_documents", "describe_tools", "read_document", "read_guide"]);
    const destroying = tools.filter(({ annotations }) => annotations?.destructiveHint).map(({ name }) => name);
    assert.deepEqual(destroying, ["save_document", "export_document", "close_document"]);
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
