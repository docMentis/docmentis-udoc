// The other copies of this server on the computer. A client may run several
// from one entry in its configuration: ChatGPT's desktop app has one for the
// model's calls, another for its views', and one more each time it reads the
// app's page (docs/design/tools-mcp-app.md). A document is open in one of them.
//
// So a copy that shows one leaves a note of where it listens, in a temporary
// directory only its user can read, and one that's asked of a document it
// doesn't have asks the others, over loopback. And before one opens a document
// that's kept (kept-documents.ts), it claims it: two on one package would each
// write over what the other kept.

import { randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { lstat, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

import { ToolError } from "@docmentis/udoc-node";

import { LOOPBACK } from "./document-server.ts";
import type { DocumentServer } from "./document-server.ts";
import { isRunning } from "./kept-documents.ts";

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

/** What the others are asked as one claims a document: whether they have it, or are claiming it too. */
export const HOLDS = "holds_document";

/** How long one has to say so: it's at work, then, and may well have it. */
const HOLDS_MS = 5000;

/** What another copy answered, and whether it has the document open, or has had, and closed it. */
export interface CopyAnswer {
    readonly answer: object;
    readonly open: boolean;
}

export class Copies {
    /** What the others ask this one under ({@link Links}). */
    readonly secret = randomBytes(16).toString("base64url");
    /** The documents this one is opening, which no other is to. */
    readonly #claims = new Set<string>();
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

    /**
     * Make the call `name`, a view's (view-calls.ts) or an agent's
     * (agent-tools.ts), on the copy that has what `input` asks of open, or else
     * on one that has closed it: nothing where none knows of it.
     */
    async ask(name: string, input: object, signal: AbortSignal): Promise<CopyAnswer | undefined> {
        let closed: CopyAnswer | undefined;
        const last = this.#last;
        const others = (await this.#others()).filter((address) => address !== last);
        for (const address of [...(last !== undefined ? [last] : []), ...others]) {
            const answer = await post(`${address}/${name}`, input, signal);
            if (!answer) continue;
            if (answer.open) {
                this.#last = address;
                return answer;
            }
            closed ??= answer;
        }
        return closed;
    }

    /**
     * Claim `document` for this copy to open, until {@link release}: not where
     * another has it, or is claiming it as well. Each says it's claiming before
     * it asks, so of two at once, one hears of the other at least.
     */
    async claim(document: string): Promise<boolean> {
        this.#claims.add(document);
        await this.announce();
        const signal = AbortSignal.timeout(HOLDS_MS);
        const held = await Promise.all(
            (await this.#others()).map((address) =>
                post(`${address}/${HOLDS}`, { document }, signal).then(
                    (said) => said !== undefined,
                    () => true,
                ),
            ),
        );
        if (!held.includes(true)) return true;
        this.release(document);
        return false;
    }

    /** Claim `document` no more: it's open here, or isn't to be. */
    release(document: string): void {
        this.#claims.delete(document);
    }

    /** Whether this copy is claiming `document`. */
    claims(document: string): boolean {
        return this.#claims.has(document);
    }

    /** Where each of the others that's running and shows a document is asked. */
    async #others(): Promise<string[]> {
        return (await this.#running()).filter((address) => !address.endsWith(this.secret));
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

/** What `url` answers to `input`: nothing where no one is there, or they don't know what it asks of. */
async function post(url: string, input: object, signal: AbortSignal): Promise<CopyAnswer | undefined> {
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
    if (response.status === 404) return undefined;
    const said = (await response.json()) as object;
    if (response.ok) return said as CopyAnswer;
    throw new ToolError("refused", (said as { message?: string }).message ?? `HTTP ${response.status}`);
}
