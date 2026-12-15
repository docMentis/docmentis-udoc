/**
 * The session's lifecycle over its thread: which failures end it, which leave
 * it usable, the error each comes back as — what a host like `udoc-server`
 * branches on — and when the thread may hold the process open.
 *
 * The thread is a stand-in replied to by hand, so no engine is loaded, nothing
 * starts a session in it, and no permit is spent.
 */

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import type { Worker } from "node:worker_threads";

import { ToolError } from "@docmentis/udoc-tools/error";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { UDocSession } from "../src/session.ts";
import type { FileAnswer, FileRequest, WorkerReply, WorkerRequest } from "../src/protocol.ts";

class FakeThread extends EventEmitter {
    readonly posted: WorkerRequest[] = [];
    referenced = true;
    terminated = false;

    postMessage(request: WorkerRequest): void {
        this.posted.push(request);
    }
    ref(): void {
        this.referenced = true;
    }
    unref(): void {
        this.referenced = false;
    }
    async terminate(): Promise<number> {
        this.terminated = true;
        return 0;
    }
    reply(reply: WorkerReply): void {
        this.emit("message", reply);
    }
}

/** A page's export format, for the calls these tests put in flight. */
const PNG = { png: { scale: 1 } } as const;

function sessionOn(thread: FakeThread): UDocSession {
    return new UDocSession(thread as unknown as Worker);
}

/** Whether `closed` has settled — asked after every pending microtask has run. */
function isClosed(session: UDocSession): Promise<boolean> {
    return Promise.race([
        session.closed.then(() => true),
        new Promise<boolean>((resolve) => setImmediate(() => resolve(false))),
    ]);
}

test("a trap ends the session: all in flight rejects, nothing more is sent, the thread goes", async () => {
    const thread = new FakeThread();
    const session = sessionOn(thread);
    const trapped = session.exportPageToBytes(0, PNG);
    const waiting = session.exportPageToBytes(1, PNG);

    thread.reply({ id: 1, ok: false, failure: { code: "crashed", message: "unreachable" } });

    await assert.rejects(trapped, /engine crashed/);
    await assert.rejects(waiting, /engine crashed/);
    await assert.rejects(session.exportPageToBytes(2, PNG), /engine crashed/);
    assert.match((await session.closed).message, /engine crashed/);
    assert.equal(thread.posted.length, 2);
    assert.equal(thread.terminated, true);
});

test("the thread exiting on its own rejects what is in flight and what comes after", async () => {
    const thread = new FakeThread();
    const session = sessionOn(thread);
    const waiting = session.exportPageToBytes(0, PNG);

    thread.emit("exit", 1);

    await assert.rejects(waiting, /exited \(code 1\)/);
    await assert.rejects(session.exportPageToBytes(0, PNG), /exited \(code 1\)/);
    assert.match((await session.closed).message, /exited \(code 1\)/);
    assert.equal(thread.posted.length, 1);
});

test("any other failure comes back as its own error and leaves the session open", async () => {
    const thread = new FakeThread();
    const session = sessionOn(thread);

    const refused = session.exportPageToBytes(0, PNG);
    thread.reply({
        id: 1,
        ok: false,
        failure: { code: "permitRefused", message: "refused", detail: { message: "Cap reached." } },
    });
    const refusal = await refused.catch((error: unknown) => error);
    assert.ok(refusal instanceof UDocError);
    assert.equal(refusal.code, "permitRefused");
    assert.deepEqual(refusal.detail, { message: "Cap reached." });

    const pastTheEnd = session.exportPageToBytes(9, PNG);
    thread.reply({ id: 2, ok: false, failure: { code: "notFound", message: "out of range" } });
    await assert.rejects(pastTheEnd, (error: Error) => error instanceof UDocError && error.code === "notFound");

    const failed = session.exportPageToBytes(0, PNG);
    thread.reply({ id: 3, ok: false, failure: { code: "malformed", message: "bad page" } });
    await assert.rejects(
        failed,
        (error: Error) => error instanceof UDocError && error.code === "malformed" && error.message === "bad page",
    );

    const rendered = session.exportPageToBytes(0, PNG);
    thread.reply({ id: 4, ok: true, result: new Uint8Array([0x89]) });
    assert.deepEqual([...(await rendered)], [0x89]);
    assert.equal(await isClosed(session), false);
    assert.equal(thread.terminated, false);
});

test("the thread holds the process open only while a call is in flight", async () => {
    const thread = new FakeThread();
    const session = sessionOn(thread);
    assert.equal(thread.referenced, false, "idle from the start");

    const first = session.exportPageToBytes(0, PNG);
    const second = session.exportPageToBytes(1, PNG);
    assert.equal(thread.referenced, true);

    thread.reply({ id: 1, ok: true, result: new Uint8Array() });
    assert.equal(thread.referenced, true, "the second call is still out");

    thread.reply({ id: 2, ok: true, result: new Uint8Array() });
    assert.equal(thread.referenced, false);
    await Promise.all([first, second]);
});

test("a command goes to the thread as it is, and a deck's automation and bindings come back as read", async () => {
    const thread = new FakeThread();
    const session = sessionOn(thread);
    const command = { automation: { applyData: { data: { client: { name: "Calderwood" } } } } } as const;
    const executed = session.execute(command);
    const read = session.automation();
    const bindings = session.bindings();
    assert.deepEqual(
        thread.posted.map((request) => request.type),
        ["execute", "automation", "bindings"],
    );
    const [sent] = thread.posted;
    assert.ok(sent?.type === "execute");
    assert.deepEqual(sent.command, command);
    const automation = { id: "1", role: { instance: { template: "{T}" } } };
    thread.reply({ id: thread.posted[0]!.id, ok: true, result: undefined });
    thread.reply({ id: thread.posted[1]!.id, ok: true, result: automation as never });
    thread.reply({ id: thread.posted[2]!.id, ok: true, result: undefined });
    assert.equal(await executed, undefined);
    assert.deepEqual(await read, automation);
    assert.equal(await bindings, undefined);
});

test("an unlock tells the doc type and format an encrypted package's bytes didn't", async () => {
    const thread = new FakeThread();
    const session = sessionOn(thread);

    const refused = session.authenticate("wrong");
    thread.reply({ id: 1, ok: true, result: null });
    assert.equal(await refused, false);
    assert.equal(session.docType, undefined);

    const unlocked = session.authenticate("right");
    thread.reply({
        id: 2,
        ok: true,
        result: {
            docType: "wordprocessing",
            sourceFormat: "docx",
            fromPackage: false,
            needsPassword: false,
            entitlements: {
                licensed: false,
                features: [],
                organization: null,
                expiresAt: null,
                attributionHidden: false,
                telemetryDisabled: false,
                wasmVersion: "0.0.0",
            },
        },
    });
    assert.equal(await unlocked, true);
    assert.equal(session.docType, "wordprocessing");
    assert.equal(session.sourceFormat, "docx");
    assert.equal(session.needsPassword, false);
});

test("what the host knows of the document goes to the thread with the call, the mode always dedicated", async () => {
    const thread = new FakeThread();
    const session = sessionOn(thread);
    void session.callTool("get_editor_state", {}, { fileName: "Q3 review.pptx" });
    const [call] = thread.posted;
    assert.ok(call?.type === "callTool");
    assert.deepEqual(call.context, { fileName: "Q3 review.pptx", mode: "dedicated" });
});

test("a file a tool names by its path is read by the host, for that call alone", async () => {
    const thread = new FakeThread();
    const session = sessionOn(thread);
    const asked: string[] = [];
    const readFile = async (path: string) => {
        asked.push(path);
        if (path !== "logo.png") throw new Error("no such file");
        return new Uint8Array([1, 2, 3]);
    };
    const called = session.callTool("find_text", { query: "Q3" }, { agentName: "Claude", readFile });
    const [call] = thread.posted;
    assert.ok(call?.type === "callTool" && call.files);
    assert.deepEqual(call.context, { agentName: "Claude", mode: "dedicated" }, "the function itself doesn't cross");

    const { files } = call;
    const answers: FileAnswer[] = [];
    const both = new Promise<void>((resolve) => {
        files.on("message", (answer: FileAnswer) => {
            if (answers.push(answer) === 2) resolve();
        });
    });
    files.postMessage({ id: 1, path: "logo.png" } satisfies FileRequest);
    files.postMessage({ id: 2, path: "none.png" } satisfies FileRequest);
    await both;
    assert.deepEqual(asked, ["logo.png", "none.png"]);
    assert.deepEqual(
        answers.map((answer) => [answer.id, answer.ok ? [...new Uint8Array(answer.body)] : answer.message]),
        [
            [1, [1, 2, 3]],
            [2, "no such file"],
        ],
    );

    const closed = new Promise<void>((resolve) => files.once("close", resolve));
    thread.reply({ id: call.id, ok: true, result: { output: { matches: [], more: false } } });
    await called;
    await closed;
});

test("a tool's call goes to the thread as it is, and comes back as its output or its failure", async () => {
    const thread = new FakeThread();
    const session = sessionOn(thread);
    // Named only at run time, as a model's call names its tool.
    const addChart: string = "add_chart";
    const listed = session.listTools({ readOnly: true });
    const called = session.callTool("find_text", { query: "Q3 Results" });
    const stale = session.callTool("find_text", { query: "Q3" });
    const missing = session.callTool(addChart, {});
    assert.deepEqual(
        thread.posted.map((request) => request.type),
        ["listTools", "callTool", "callTool", "callTool"],
    );
    const [list, call] = thread.posted;
    assert.ok(list?.type === "listTools");
    assert.deepEqual(list.options, { readOnly: true });
    assert.ok(call?.type === "callTool");
    assert.equal(call.name, "find_text");
    assert.deepEqual(call.input, { query: "Q3 Results" });
    assert.deepEqual(call.context, { mode: "dedicated" }, "a call that gives no context gives the mode alone");
    const tools = [{ name: "find_text", description: "Finds text in the document.", readOnly: true }];
    thread.reply({ id: thread.posted[0]!.id, ok: true, result: tools as never });
    thread.reply({ id: thread.posted[1]!.id, ok: true, result: { output: { matches: [], more: false } } });
    thread.reply({
        id: thread.posted[2]!.id,
        ok: true,
        result: { toolError: { code: "stale", message: "The text changed since it was read." } },
    });
    thread.reply({
        id: thread.posted[3]!.id,
        ok: false,
        failure: { code: "notFound", message: "There is no tool `add_chart` for this document." },
    });
    assert.deepEqual(await listed, tools);
    assert.deepEqual(await called, { matches: [], more: false });
    await assert.rejects(stale, (error: Error) => {
        assert.ok(error instanceof ToolError);
        assert.equal(error.code, "stale");
        assert.equal(error.message, "The text changed since it was read.");
        return true;
    });
    await assert.rejects(missing, (error: Error) => {
        assert.ok(error instanceof UDocError);
        assert.equal(error.code, "notFound");
        return true;
    });
    assert.equal(await isClosed(session), false, "a tool's failure leaves the session open");
});
