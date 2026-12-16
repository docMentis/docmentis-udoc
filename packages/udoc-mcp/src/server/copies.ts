// The other copies of this server on the computer. A client may run several
// from one entry in its configuration: ChatGPT's desktop app has one for the
// model's calls, another for its views', and one more each time it reads the
// app's page (docs/design/tools-mcp-app.md). Only the first has the document.
//
// So a copy that shows one leaves a note of where it listens, in a temporary
// directory only its user can read, and one that's asked of a document it
// doesn't have asks the others, over loopback.

import { randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { lstat, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

import { ToolError } from "@docmentis/udoc-node";

import { LOOPBACK } from "./document-server.ts";
import type { DocumentServer } from "./document-server.ts";

/** What the directory of a copy's note is named, before its random end, and the note in it. */
const NOTES = "udoc-mcp-at-";
const NOTE = "note.json";

/** Where a copy is asked: its origin, and its secret. */
const ADDRESS = /^(http:\/\/127\.0\.0\.1:\d+)\/[\w-]{22}$/;

/**
 * The ports a copy that shows a document listens at, the first that's free. The
 * app's page names them all as what it may reach, since a client may read it
 * before there's a document, from a copy that never has one, and keep it.
 */
const PORTS = Array.from({ length: 10 }, (_, i) => 47_831 + i);

export class Copies {
    /** What the others ask this one under ({@link Links}). */
    readonly secret = randomBytes(16).toString("base64url");
    readonly #server: Pick<DocumentServer, "listen">;
    readonly #directory: string;
    #announced: Promise<void> | undefined;
    #note: string | undefined;
    /** The one that last had what was asked for. */
    #last: string | undefined;

    /** The copies that leave their notes in `directory`, the system's own unless a test gives another, beside the one `server` listens for. */
    constructor(server: Pick<DocumentServer, "listen">, directory: string = tmpdir()) {
        this.#server = server;
        this.#directory = directory;
    }

    /** Let the others find this one, from the first call on. */
    announce(): Promise<void> {
        return (this.#announced ??= this.#announce().catch((error: unknown) => {
            console.error("[udoc-mcp] another copy of this server can't find this one:", error);
        }));
    }

    async #announce(): Promise<void> {
        const origin = await this.#server.listen(PORTS);
        if (origin === undefined) return;
        this.#note = await mkdtemp(join(this.#directory, NOTES));
        const note = { pid: process.pid, address: `${origin}/${this.secret}` };
        await writeFile(join(this.#note, NOTE), JSON.stringify(note), { mode: 0o600 });
    }

    /** Where any copy may listen, or does: for a page read from this one to reach the one with its document. */
    async origins(): Promise<string[]> {
        const running = (await this.#running()).map((address) => ADDRESS.exec(address)![1]!);
        return [...new Set([...PORTS.map((port) => `http://${LOOPBACK}:${port}`), ...running])];
    }

    /** Make the call `name` of a view (view-calls.ts) on the copy that has what `input` asks of: nothing where none does. */
    async ask(name: string, input: object, signal: AbortSignal): Promise<object | undefined> {
        const last = this.#last !== undefined ? await post(`${this.#last}/${name}`, input, signal) : undefined;
        if (last) return last;
        for (const address of await this.#running()) {
            if (address.endsWith(this.secret)) continue;
            const answer = await post(`${address}/${name}`, input, signal);
            if (!answer) continue;
            this.#last = address;
            return answer;
        }
        return undefined;
    }

    /** Where each copy that's running and shows a document is asked. */
    async #running(): Promise<string[]> {
        const names = await readdir(this.#directory).catch(() => []);
        const notes = names.filter((name) => name.startsWith(NOTES)).map((name) => join(this.#directory, name));
        const found = await Promise.all(notes.map((path) => addressIn(path).catch(() => undefined)));
        return found.filter((address) => address !== undefined);
    }

    /** Take the note back: at once, for a process that is ending. */
    close(): void {
        if (this.#note !== undefined) rmSync(this.#note, { recursive: true, force: true });
    }
}

/** Where the copy whose note is in the directory `path` is asked: nothing for one that isn't running. */
async function addressIn(path: string): Promise<string | undefined> {
    // Where everyone on the computer has one temporary directory, another user's note could be anything.
    const directory = await lstat(path);
    if (!directory.isDirectory() || (process.getuid && directory.uid !== process.getuid())) return undefined;
    const { pid, address } = JSON.parse(await readFile(join(path, NOTE), "utf8")) as { pid: number; address: string };
    if (!ADDRESS.test(address)) return undefined;
    if (isRunning(pid)) return address;
    // Killed, it left this behind.
    await rm(path, { recursive: true, force: true });
    return undefined;
}

function isRunning(pid: number): boolean {
    try {
        return process.kill(pid, 0);
    } catch {
        return false;
    }
}

/** What `url` answers to `input`: nothing where no one is there, or they don't have what it asks of. */
async function post(url: string, input: object, signal: AbortSignal): Promise<object | undefined> {
    let response: Response;
    try {
        response = await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(input),
            signal,
        });
    } catch (error) {
        if (signal.aborted) throw error;
        return undefined;
    }
    const answer = (await response.json()) as object;
    if (response.ok) return answer;
    if (response.status === 404) return undefined;
    throw new ToolError("refused", (answer as { message?: string }).message ?? `HTTP ${response.status}`);
}
