/** What's kept of each document, for a server started later: its record, and when it and its package go. */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { KeptDocuments } from "../src/server/kept-documents.ts";
import type { KeptDocument } from "../src/server/kept-documents.ts";

const DAY = 24 * 60 * 60 * 1000;
const { pid } = process;
const file = (path: string) => ({ path, real: path, stamp: "1:1" });
const of = (kept: Partial<KeptDocument>): KeptDocument => ({ docType: "wordprocessing", pid, ...kept });

async function directoryFor(t: TestContext): Promise<string> {
    const directory = await mkdtemp(join(tmpdir(), "udoc-mcp-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    return join(directory, "state", "udoc-mcp");
}

test("what's kept of a document is there for another, the latest of it, for its user alone", async (t) => {
    const directory = await directoryFor(t);
    const [first, other] = [new KeptDocuments(directory), new KeptDocuments(directory)];
    assert.equal(await first.of("doc_0a"), undefined, "nothing is kept yet");
    first.keep("doc_0a", of({ view: 1 }));
    assert.deepEqual(await first.of("doc_0a"), of({ view: 1 }));
    const latest = of({ id: "a", file: file("/reports/a.docx"), savedVersion: "2", view: 2 });
    first.keep("doc_0a", of({ id: "a", file: file("/reports/a.docx"), view: 1 }));
    first.keep("doc_0a", latest);
    other.keep("doc_0b", of({ file: file("/reports/b.docx"), view: 1 }));
    await other.of("doc_0b");
    assert.deepEqual(await first.of("doc_0a"), latest);
    assert.deepEqual(await new KeptDocuments(directory).of("doc_0b"), of({ file: file("/reports/b.docx"), view: 1 }));
    assert.deepEqual((await readdir(join(directory, "documents"))).sort(), ["doc_0a.json", "doc_0b.json"]);
    if (process.platform !== "win32") {
        assert.equal((await stat(join(directory, "documents"))).mode & 0o777, 0o700);
        assert.equal((await stat(join(directory, "documents", "doc_0a.json"))).mode & 0o777, 0o600);
    }
    first.drop("doc_0a");
    assert.equal(await first.of("doc_0a"), undefined);

    // At once, as a process ends.
    first.end("doc_0c", latest);
    first.end("doc_0b", undefined);
    assert.deepEqual(await other.of("doc_0c"), latest);
    assert.equal(await other.of("doc_0b"), undefined);
});

test("a handle names nothing but what's kept", async (t) => {
    const directory = await directoryFor(t);
    await mkdir(join(directory, "documents", "inside"), { recursive: true });
    const record = JSON.stringify(of({ view: 1 }));
    await writeFile(join(directory, "documents", "other.json"), record);
    await writeFile(join(directory, "doc_0a.json"), record);
    await writeFile(join(directory, "documents", "doc_0c.json"), "not JSON");
    const kept = new KeptDocuments(directory);
    for (const handle of ["other", "../doc_0a", "doc_0c", "inside/../other"]) {
        assert.equal(await kept.of(handle), undefined, handle);
    }
});

test("the documents someone was shown are those with a package, the last first", async (t) => {
    const directory = await directoryFor(t);
    const kept = new KeptDocuments(directory);
    const all = {
        doc_0a: { id: "a", view: 1 },
        doc_0b: { id: "b" },
        doc_0c: { view: 1 },
        doc_0d: { id: "d", view: 0 },
    };
    for (const [document, each] of Object.entries(all)) kept.keep(document, of(each));
    await kept.of("doc_0d");
    const earlier = new Date(Date.now() - DAY);
    await utimes(join(directory, "documents", "doc_0a.json"), earlier, earlier);
    assert.deepEqual(
        (await kept.shown()).map(([document]) => document),
        ["doc_0d", "doc_0a"],
    );
});

test("what's too old goes, and what a killed process left that nobody was shown", async (t) => {
    const directory = await directoryFor(t);
    const before = new KeptDocuments(directory);
    const ended = spawnSync(process.execPath, ["--version"]).pid;
    const packaged = async (id: string) => {
        await mkdir(join(before.packages, id), { recursive: true });
        await writeFile(join(before.packages, id, "original.docx"), "");
    };
    const kept = {
        doc_0a: of({ id: "old", view: 1 }),
        doc_0b: of({ id: "shown", view: 1, pid: ended }),
        doc_0c: of({ id: "lost", pid: ended }),
        doc_0d: of({ id: "open" }),
    };
    for (const [document, each] of Object.entries(kept)) {
        before.keep(document, each);
        await packaged(each.id!);
    }
    await before.of("doc_0d");
    await packaged("left");
    await packaged("new");
    const longAgo = new Date(Date.now() - 400 * DAY);
    await utimes(join(directory, "documents", "doc_0a.json"), longAgo, longAgo);
    for (const id of ["left", "shown", "open"]) {
        const aWhile = new Date(Date.now() - 2 * DAY);
        await utimes(join(before.packages, id), aWhile, aWhile);
    }

    const after = new KeptDocuments(directory);
    after.keep("doc_0e", of({ view: 1 }));
    await after.of("doc_0e");
    assert.deepEqual((await readdir(after.packages)).sort(), ["new", "open", "shown"]);
    assert.deepEqual((await readdir(join(directory, "documents"))).sort(), [
        "doc_0b.json",
        "doc_0d.json",
        "doc_0e.json",
    ]);
});
