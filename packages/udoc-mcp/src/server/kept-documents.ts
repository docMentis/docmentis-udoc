// What is kept of the documents past the end of this process, in a directory
// only their user can read. A chat keeps its views, and a client starts the
// server afresh, with no document open: so a view of an older chat opens its
// document again, and so does the agent, by the handle it had
// (whereabouts.ts).
//
// Each document has its package, in which the document server keeps every edit
// as it's made (document-server.ts), and a record beside it: of its file, the
// state of it that file holds, and its latest view. A package goes with its
// document's closing, or as the process ends, where its file has all that's in
// it; with edits its file doesn't have, it stays for a year
// (docs/design/tools-mcp-kept-documents.md).
//
// A record is a small file of its own, as several copies of the server may
// write at once (copies.ts).

import { randomBytes } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import process from "node:process";

import type { UDocType } from "@docmentis/udoc-node";
import * as z from "zod";

/** What's kept of a document beside its package. */
export interface KeptDocument {
    /** What the document server keeps its package as: none where its file has everything. */
    readonly id?: string;
    readonly docType: UDocType;
    /** Its file, where it has one, as it was when it was last read or saved (documents.ts). */
    readonly file?: { readonly path: string; readonly real: string; readonly stamp: string };
    /** The state of the document that file holds. */
    readonly savedVersion?: string;
    /** The number of its latest view (protocol.ts): none where nobody has been shown it. */
    readonly view?: number;
    /** The process it was last open in. */
    readonly pid: number;
}

const RECORD = z.object({
    id: z.string().optional(),
    docType: z.string(),
    file: z.object({ path: z.string(), real: z.string(), stamp: z.string() }).optional(),
    savedVersion: z.string().optional(),
    view: z.number().optional(),
    pid: z.number(),
});

/** A document's handle, which names its record. */
const HANDLE = /^doc_[0-9a-f]+$/;
const RECORD_FILE = /^(doc_[0-9a-f]+)\.json$/;

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long a document is kept after it was last open, shown or saved. */
const KEPT_MS = 365 * DAY_MS;

/** How old a package with no record is before it's taken to be one left behind, not one on its way to having one. */
const LEFT_MS = DAY_MS;

export class KeptDocuments {
    /** Where the document server keeps the packages. */
    readonly packages: string;
    readonly #records: string;
    /** What's being written, each after the one before. */
    #writing: Promise<void> | undefined;

    /** Kept in `directory`: the user's own for such things, unless a test gives another. */
    constructor(directory: string = userDirectory()) {
        this.packages = join(directory, "packages");
        this.#records = join(directory, "documents");
    }

    /** Keep `kept` as what there is of `document`, in place of any. */
    keep(document: string, kept: KeptDocument): void {
        this.#queue(async () => {
            const part = this.#part(document);
            await writeFile(part, JSON.stringify(kept), { mode: 0o600 });
            await rename(part, this.#at(document));
        });
    }

    /** Keep nothing of `document` any more. */
    drop(document: string): void {
        this.#queue(() => rm(this.#at(document), { force: true }));
    }

    /** {@link keep}, or with nothing to, {@link drop}, at once: for a process that is ending. */
    end(document: string, kept: KeptDocument | undefined): void {
        try {
            if (!kept) return rmSync(this.#at(document), { force: true });
            mkdirSync(this.#records, { recursive: true, mode: 0o700 });
            const part = this.#part(document);
            writeFileSync(part, JSON.stringify(kept), { mode: 0o600 });
            renameSync(part, this.#at(document));
        } catch (error) {
            console.error("[udoc-mcp] what's kept of a document is out of date:", error);
        }
    }

    /** What's kept of `document`: nothing where nothing ever was, or long ago. */
    async of(document: string): Promise<KeptDocument | undefined> {
        if (!HANDLE.test(document)) return undefined;
        await this.#writing;
        return read(this.#at(document));
    }

    /** The documents there's a package of that someone has been shown, by handle, the last of them first. */
    async shown(): Promise<[document: string, kept: KeptDocument][]> {
        await this.#writing;
        const names = await readdir(this.#records).catch(() => []);
        const found = await Promise.all(
            names.map(async (name) => {
                const document = RECORD_FILE.exec(name)?.[1];
                const kept = document !== undefined ? await this.of(document) : undefined;
                if (kept?.id === undefined || kept.view === undefined) return undefined;
                const { mtimeMs } = await stat(join(this.#records, name)).catch(() => ({ mtimeMs: 0 }));
                return { document: document!, kept, mtimeMs };
            }),
        );
        return found
            .filter((each) => each !== undefined)
            .sort((one, other) => other.mtimeMs - one.mtimeMs)
            .map(({ document, kept }) => [document, kept]);
    }

    #queue(write: () => Promise<void>): void {
        this.#writing = (this.#writing ?? this.#begin())
            .then(write)
            // The document is there to work on all the same.
            .catch((error: unknown) => console.error("[udoc-mcp] a document isn't kept for a later chat:", error));
    }

    #at(document: string): string {
        return join(this.#records, `${document}.json`);
    }

    #part(document: string): string {
        return join(this.#records, `${document}.${randomBytes(4).toString("hex")}.part`);
    }

    /** Make the directory, and clear it of what's too old, and of what a process that was killed left behind. */
    async #begin(): Promise<void> {
        await mkdir(this.#records, { recursive: true, mode: 0o700 });
        const ids = new Set<string>();
        for (const name of await readdir(this.#records)) {
            const path = join(this.#records, name);
            const document = RECORD_FILE.exec(name)?.[1];
            const kept = document !== undefined ? await read(path) : undefined;
            // Nobody was shown it, so nobody looks for it: not while its process still has it.
            const lost = kept !== undefined && kept.view === undefined && !isRunning(kept.pid);
            if (lost || (await isOlder(path, KEPT_MS))) {
                // Another copy may be clearing it too. The package goes first, as without it nothing leads there.
                if (kept?.id !== undefined) await this.#remove(kept.id);
                await rm(path, { force: true });
            } else if (kept?.id !== undefined) ids.add(kept.id);
        }
        for (const id of await readdir(this.packages).catch(() => [])) {
            if (!ids.has(id) && (await isOlder(join(this.packages, id), LEFT_MS))) await this.#remove(id);
        }
    }

    async #remove(id: string): Promise<void> {
        // Named by a file, it's still to be no path elsewhere.
        if (/^[\w-]+$/.test(id)) await rm(join(this.packages, id), { recursive: true, force: true });
    }
}

/** The record at `path`: nothing where there's none that can be read. */
async function read(path: string): Promise<KeptDocument | undefined> {
    try {
        return RECORD.parse(JSON.parse(await readFile(path, "utf8"))) as KeptDocument;
    } catch {
        return undefined;
    }
}

/** Whether the process `pid` is running, for all that can be told of it. */
export function isRunning(pid: number): boolean {
    try {
        return process.kill(pid, 0);
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM";
    }
}

/** Whether what's at `path` was last written over `ms` ago. */
async function isOlder(path: string, ms: number): Promise<boolean> {
    const { mtimeMs } = await stat(path).catch(() => ({ mtimeMs: Infinity }));
    return mtimeMs < Date.now() - ms;
}

/** Where a program keeps what it's to remember of a user, on each system. */
function userDirectory(): string {
    const { XDG_STATE_HOME, LOCALAPPDATA } = process.env;
    const home = homedir();
    const base =
        XDG_STATE_HOME ||
        {
            darwin: join(home, "Library", "Application Support"),
            win32: LOCALAPPDATA || join(home, "AppData", "Local"),
        }[process.platform as string] ||
        join(home, ".local", "state");
    return join(base, "docMentis", "udoc-mcp");
}
