/**
 * The server over the documents it keeps: what each request answers, which
 * failure becomes which status, that an upload is kept as itself and as the
 * form that reopens it, that a copy saves by the strategy asked, that a
 * checkpoint keeps the session as the next baseline, which the package answers
 * from, without reopening it, that a package streams part by part with no session,
 * that a session is only a cache over what is kept — reopened once it idles
 * out, is evicted past the cap, loses its engine, or outlives the server, and
 * never closed under a request that is using it, and always opened over the
 * store — and that a collaboration sends each client's edits on to the others,
 * keeps them as the edit log a reopen applies, and keeps a client's opaque
 * parts before the patch naming them — and that the host is asked whether a
 * request may do what it asks before anything is done for it.
 *
 * The `UDocNode` and its sessions are stand-ins, so no engine is loaded, no real
 * session is started and no permit is spent; the HTTP and the store's
 * directory are real.
 */

import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";
import type { IncomingMessage } from "node:http";
import { connect } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { inflateRawSync } from "node:zlib";

import { UDocError } from "@docmentis/udoc-node";
import type {
    ExportFormat,
    ExportOptions,
    FileFormat,
    PageExportFormat,
    SaveStrategy,
    UDocSession,
    UDocType,
} from "@docmentis/udoc-node";

import type { Access, Authorization } from "../src/authorize.ts";
import type { Engine } from "../src/engine.ts";
import { ownOriginWrites } from "../src/own-origin.ts";
import { createUDocServer, serverOn } from "../src/server.ts";
import type { UDocServerOptions } from "../src/server.ts";
import { DirectoryDocumentStore } from "../src/store.ts";
import { IMAGE_BLOB, PEER, checkpointEntries, packageZip } from "./package-zip.ts";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const bytesOf = (value: string) => new TextEncoder().encode(value);

/** What a `locked` upload opens with: not Latin-1, so it has to cross percent-encoded. */
const PASSWORD = "sésame ключ";

/** The package an import saves, unless a test gives its own: a real zip, which a session opened over the store reads. */
const PACKAGE = await packageZip();

/** The edits a fake patch carries: the JSON list of their names. */
function editsOf(patch: Uint8Array): string[] {
    let edits: unknown;
    try {
        edits = JSON.parse(text(patch));
    } catch {
        throw new UDocError("malformed", "not a patch");
    }
    if (!Array.isArray(edits) || !edits.every((edit) => typeof edit === "string")) {
        throw new UDocError("malformed", "not a patch");
    }
    return edits;
}

/**
 * A session over a three-page document, whose page `i` exports as the byte `i`.
 * A PDF saves as PDF (`%PDF`) by rewrite — it holds no original to save over,
 * as a session opened over the store doesn't — and as a package (`PK`, unless
 * it is given one), or, given a version, as that checkpoint. While `hold` is
 * set, an export waits on it.
 *
 * Its editing state is the set of edits it holds, named: a patch, a snapshot
 * and a version vector are each the JSON list of the edits in it, and presence
 * is a JSON object of each peer's.
 */
class FakeSession {
    readonly closed: Promise<UDocError>;
    readonly docType: UDocType;
    readonly sourceFormat: FileFormat;
    readonly fromPackage: boolean;
    readonly package: Uint8Array;
    readonly renders: { index: number; scale: number }[] = [];
    readonly exportOptions: (ExportOptions | undefined)[] = [];
    /** The page of every export as an SVG. */
    readonly svgs: number[] = [];
    /** The format of every export of the whole document. */
    readonly exports: ExportFormat[] = [];
    /** The strategy of every save as its own format, and the version of every save as a package. */
    readonly saves: (SaveStrategy | undefined)[] = [];
    readonly packageSaves: (number | undefined)[] = [];
    /** The password it opens with, while it is waiting for one. */
    locked: string | undefined;
    /** Every password it was given. */
    readonly passwords: string[] = [];
    hold: Promise<void> | undefined;
    isClosed = false;
    readonly edits = new Set<string>();
    readonly peers: Record<string, unknown> = {};
    #end!: (reason: UDocError) => void;

    constructor(
        docType: UDocType,
        sourceFormat: FileFormat,
        fromPackage: boolean,
        udocPackage: Uint8Array,
        locked?: string,
    ) {
        this.docType = docType;
        this.sourceFormat = sourceFormat;
        this.fromPackage = fromPackage;
        this.package = udocPackage;
        this.locked = locked;
        this.closed = new Promise((resolve) => (this.#end = resolve));
    }
    get needsPassword(): boolean {
        return this.locked !== undefined;
    }
    async authenticate(password: string): Promise<boolean> {
        this.passwords.push(password);
        if (password !== this.locked) return false;
        this.locked = undefined;
        return true;
    }
    async pageCount(): Promise<number> {
        return 3;
    }
    async exportPageToBytes(index: number, format: PageExportFormat): Promise<Uint8Array> {
        if (format === "svg") this.svgs.push(index);
        else this.renders.push({ index, scale: format.png.scale });
        await this.hold;
        if (index >= 3) throw new UDocError("notFound", "the document has 3 page(s)");
        return format === "svg" ? bytesOf(`<svg>${index}</svg>`) : new Uint8Array([index]);
    }
    async exportToBytes(format: ExportFormat, options?: ExportOptions): Promise<Uint8Array> {
        this.exportOptions.push(options);
        this.exports.push(format);
        return bytesOf("%PDF");
    }
    /** How the engine fails to write over an original that needs a password: a PDF's, or an Office file's. */
    originalLocked: "unsupported" | "malformed" | undefined;
    async saveToBytes({
        format,
        strategy,
        breakSignatures = false,
    }: {
        format: FileFormat;
        strategy?: SaveStrategy;
        breakSignatures?: boolean;
    }): Promise<Uint8Array> {
        this.saves.push(strategy);
        if (this.docType !== "portable" || format !== "pdf") {
            throw new UDocError("invalidRequest", `can't be saved as ${format}`);
        }
        if (this.originalLocked && strategy !== "rewrite") {
            throw new UDocError(this.originalLocked, "the original needs a password");
        }
        if (this.signed && strategy === "rewrite" && !breakSignatures) {
            throw new UDocError("signaturesWouldBreak", "the document is signed");
        }
        // Absent, it is the engine's for a PDF: incremental, over the original
        // a session opened with one holds.
        if (strategy !== "rewrite" && !(strategy === undefined && this.holdsOriginal)) {
            throw new UDocError("invalidRequest", "this session holds no original to save over");
        }
        return bytesOf("%PDF");
    }
    /** Whether someone signed it, which a rewrite doesn't keep. */
    signed = false;
    /** Whether it holds an original to save over, as the engine's do once opened with one. */
    holdsOriginal = false;
    /** Its automation part: a template's, an instance's once filled, or none, a plain document's. */
    automationPart: { role: unknown } | undefined;
    /** Every command run on it. */
    readonly commands: unknown[] = [];
    /** A fill is an edit, named for its data, which makes the document an instance. */
    async execute(command: unknown): Promise<void> {
        this.commands.push(command);
        const data = (command as { automation?: { applyData?: { data: unknown } } }).automation?.applyData?.data;
        if (data === undefined) return;
        await this.merge(bytesOf(JSON.stringify([`fill ${JSON.stringify(data)}`])));
    }
    async automation(): Promise<{ role: unknown } | undefined> {
        return this.automationPart;
    }
    async bindings(): Promise<unknown> {
        return this.automationPart ? { schema: { object: { properties: {} } }, entries: [] } : undefined;
    }
    async saveToPackage({ version }: { version?: number } = {}): Promise<Uint8Array> {
        this.packageSaves.push(version);
        return version === undefined ? this.package : packageZip(checkpointEntries(version));
    }
    async snapshot(): Promise<Uint8Array> {
        return bytesOf(JSON.stringify([...this.edits]));
    }
    /** The saving a cut would make, which the options say is enough or not. */
    logCutSaves = 0;
    /** What a cut waits for, once it has started. */
    cutHold: Promise<void> | undefined;
    cutStarted = false;
    async cutLog(
        version: number,
        minSavedBytes: number,
    ): Promise<{ checkpoint: Uint8Array; log: Uint8Array } | undefined> {
        this.cutStarted = true;
        await this.cutHold;
        if (this.logCutSaves < minSavedBytes) return undefined;
        // The cut's marker, in the log kept beside the checkpoint before it. The
        // checkpoint keeps in its own log every edit up to the marker: what the
        // cut drops from the log.
        this.edits.add(`cut ${version}`);
        return {
            checkpoint: await packageZip({
                ...checkpointEntries(version),
                "crdt_delta.loro": JSON.stringify([...this.edits]),
            }),
            log: bytesOf(JSON.stringify([`cut ${version}`])),
        };
    }
    /** Every catch-up asked of it: the logs, as text, and the version caught up to. */
    readonly catchUps: { logs: string[]; version: number }[] = [];
    async catchUp(logs: Uint8Array[], version: number): Promise<void> {
        this.catchUps.push({ logs: logs.map(text), version });
        for (const log of logs) await this.merge(log);
    }
    /** The version it opened at, or last caught up to. */
    baseline: number | undefined;
    async baselineVersion(): Promise<number | undefined> {
        return this.baseline;
    }
    async versionVector(): Promise<Uint8Array> {
        return this.snapshot();
    }
    /** The opaque parts its own edits brought, for a peer lacking any edit. */
    brought: Uint8Array = new Uint8Array();
    async opaquePartsSince(): Promise<Uint8Array> {
        return this.brought;
    }
    async patchSince(peer: Uint8Array): Promise<Uint8Array> {
        if (text(peer).includes("behind")) throw new UDocError("behindCut", "this peer is behind the log's cut");
        const held = editsOf(peer);
        return bytesOf(JSON.stringify([...this.edits].filter((edit) => !held.includes(edit))));
    }
    async merge(patch: Uint8Array): Promise<void> {
        for (const edit of editsOf(patch)) {
            this.edits.add(edit);
            if (edit.startsWith("fill ") && this.automationPart) {
                this.automationPart = { role: { instance: { template: "T", data: JSON.parse(edit.slice(5)) } } };
            }
        }
    }
    async presence(): Promise<Uint8Array> {
        return bytesOf(JSON.stringify(this.peers));
    }
    async mergePresence(presence: Uint8Array): Promise<void> {
        Object.assign(this.peers, JSON.parse(text(presence)));
        this.presencesMerged++;
    }
    presencesMerged = 0;
    /** How many times it dropped the peers gone quiet. */
    refreshes = 0;
    async refreshPresence(): Promise<void> {
        this.refreshes++;
    }
    async close(): Promise<void> {
        this.isClosed = true;
        this.#end(new UDocError("invalidRequest", "the session is closed"));
    }
    /** The engine going away under it. */
    crash(): void {
        this.#end(new UDocError("crashed", "the engine crashed"));
    }
}

/** What a refused permit refuses with. */
function permitRefused(): UDocError {
    return new UDocError("permitRefused", "Permit refused: Cap reached.", { message: "Cap reached." });
}

/**
 * Opens `pdf` as a PDF, `locked` as one that opens with {@link PASSWORD}, a
 * package — `PK` — as one made from a PDF, `refuse` as a refused permit, and
 * anything else not at all; the hint `pdf` opens anything as
 * a PDF. A remote open reads the package's description and,
 * when it says there is one, its edit log through the fetch it is given, as the
 * engine does. Once `refusing`, everything is a refused permit. Records every open
 * — a remote one under its URL. Its sessions save `udocPackage` as their
 * package.
 */
class FakeUDoc {
    readonly opened: {
        bytes: string;
        format: FileFormat | undefined;
        session: FakeSession;
        fetch?: (url: string) => Promise<Uint8Array>;
        withOriginal?: boolean | undefined;
    }[] = [];
    refusing = false;
    /** Whether what it opens over the store is a template. */
    templates = false;
    /** Whether what it opens over the store with its original holds it, to save over. */
    originals = false;
    readonly #package: Uint8Array;

    constructor(udocPackage: Uint8Array = PACKAGE) {
        this.#package = udocPackage;
    }

    async openRemote(
        url: string,
        { fetch, withOriginal }: { fetch: (url: string) => Promise<Uint8Array>; withOriginal?: boolean },
    ): Promise<UDocSession> {
        if (this.refusing) throw permitRefused();
        const description = JSON.parse(text(await fetch(url))) as {
            docType: UDocType;
            sourceFormat?: FileFormat;
            baselineFrontier?: unknown[];
        };
        const session = new FakeSession(description.docType, description.sourceFormat ?? "pdf", true, this.#package);
        session.holdsOriginal = this.originals && (withOriginal ?? false);
        if (this.templates) session.automationPart = { role: { template: { id: "T" } } };
        if (description.baselineFrontier) await session.merge(inflateRawSync(await fetch(`${url}/crdt`)));
        this.opened.push({ bytes: url, format: undefined, session, fetch, withOriginal });
        return session as unknown as UDocSession;
    }

    async open(bytes: Uint8Array, { format }: { format?: FileFormat } = {}): Promise<UDocSession> {
        const given = text(bytes);
        if (given === "refuse" || this.refusing) throw permitRefused();
        if (!(format === "pdf" || given === "pdf" || given === "PK" || given === "locked")) {
            throw new UDocError("unsupported", "unrecognized document format");
        }
        const session = new FakeSession(
            "portable",
            "pdf",
            format === undefined && given === "PK",
            this.#package,
            given === "locked" ? PASSWORD : undefined,
        );
        this.opened.push({ bytes: given, format, session });
        return session as unknown as UDocSession;
    }
}

type Context = { after(fn: () => Promise<void>): void };

async function temporaryDirectory(t: Context): Promise<string> {
    const directory = await mkdtemp(join(tmpdir(), "udoc-server-test-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    return directory;
}

/** What the host answers a request, or an upgrade, the server doesn't take: its own. */
const HOST_STATUS = 418;
const HOST_BODY = JSON.stringify({ error: "host" });

/**
 * A server over `directory`, embedded in a host's HTTP server, listening —
 * `origin` the host's, `base` the server's routes beneath `basePath`; the host
 * answers what the server doesn't take with `HOST_STATUS` and `HOST_BODY`. `close` stops it
 * early, as a restart would.
 */
async function serve(
    t: Context,
    directory: string,
    options: Omit<UDocServerOptions, "store"> = {},
    udoc = new FakeUDoc(),
) {
    const server = serverOn(udoc as unknown as Engine, { store: new DirectoryDocumentStore(directory), ...options });
    const http = createServer((request, response) => {
        if (!server.handleRequest(request, response)) response.writeHead(HOST_STATUS).end(HOST_BODY);
    });
    http.on("upgrade", (request, socket, head) => {
        if (!server.handleUpgrade(request, socket, head)) {
            socket.end(`HTTP/1.1 ${HOST_STATUS} Host\r\nconnection: close\r\n\r\n${HOST_BODY}`);
        }
    });
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
    const close = async () => {
        if (!http.listening) return;
        const stopped = new Promise<void>((resolve) => http.close(() => resolve()));
        await server.close();
        await stopped;
    };
    t.after(close);
    const { port } = http.address() as AddressInfo;
    const origin = `http://127.0.0.1:${port}`;
    const base = origin + (options.basePath ?? "");
    const request = (method: string, path: string, body?: string, headers?: Record<string, string>) =>
        fetch(base + path, { method, ...(body !== undefined ? { body } : {}), ...(headers ? { headers } : {}) });
    const upload = async (body = "pdf") =>
        ((await (await request("POST", "/documents", body)).json()) as { id: string }).id;
    return { server, udoc, origin, base, request, upload, close };
}

/** A collaboration message's kinds (docs/design/node-collaboration.md, docs/design/core-editor-opaque-part.md). */
const JOIN = 1;
const PATCH = 2;
const PRESENCE = 3;
const OPAQUE_PARTS = 4;

/** The URL a session the server opens over document `id`'s store is opened at. */
const keptUrl = (id: string, branch = "main") => `udoc-server://kept/documents/${id}/branches/${branch}/package`;

/** Where a branch's edit log is kept, in its document's directory. */
const LOG = "branches/main/crdt_delta.loro";

/** What a document is kept as once imported, beside its original: `v0` on `main`. */
const IMPORTED = { "branches/main/branch.json": "{}", "versions/v0.json": '{"branch":"main"}' };

/** The versions branch `branch` of document `id` was cut at, as its version records say. */
async function cutsOf(directory: string, id: string, branch = "main"): Promise<number[]> {
    const files = await kept(directory, id);
    return Object.entries(files)
        .flatMap(([name, record]) => {
            const version = /^versions\/v(\d+)\.json$/.exec(name)?.[1];
            if (version === undefined) return [];
            const { branch: on, cut } = JSON.parse(record) as { branch: string; cut?: true };
            return on === branch && cut ? [Number(version)] : [];
        })
        .sort((a, b) => a - b);
}

/**
 * A client of document `id`'s collaboration on the server at `base`: every
 * message it receives, as its kind and its payload's text, and how its
 * connection ended.
 */
async function collaborator(t: Context, base: string, id: string) {
    const socket = new WebSocket(`${base.replace("http:", "ws:")}/documents/${id}/collaboration`);
    socket.binaryType = "arraybuffer";
    const received: [kind: number, payload: string][] = [];
    socket.addEventListener("message", (event) => {
        const message = new Uint8Array(event.data as ArrayBuffer);
        received.push([message[0]!, text(message.subarray(1))]);
    });
    const closed = new Promise<{ code: number; reason: string }>((resolve) =>
        socket.addEventListener("close", ({ code, reason }) => resolve({ code, reason })),
    );
    t.after(async () => {
        socket.close();
        await closed;
    });
    await new Promise((resolve, reject) => {
        socket.addEventListener("open", resolve);
        socket.addEventListener("error", reject);
    });
    const send = (kind: number, payload: string | Uint8Array) => {
        const bytes = typeof payload === "string" ? bytesOf(payload) : payload;
        const message = new Uint8Array(bytes.byteLength + 1);
        message[0] = kind;
        message.set(bytes, 1);
        socket.send(message);
    };
    return { received, closed, send, socket };
}

/** How the server answers a WebSocket upgrade for `path` that it refuses. */
async function refusedUpgrade(base: string, path: string): Promise<[number, string]> {
    const request = httpRequest(base + path, {
        headers: {
            connection: "Upgrade",
            upgrade: "websocket",
            "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==",
            "sec-websocket-version": "13",
        },
    });
    request.end();
    const [response] = (await once(request, "response")) as [IncomingMessage];
    const chunks: Buffer[] = [];
    for await (const chunk of response) chunks.push(chunk as Buffer);
    return [response.statusCode!, (JSON.parse(Buffer.concat(chunks).toString()) as { error: string }).error];
}

async function errorOf(response: Response): Promise<[number, string]> {
    return [response.status, ((await response.json()) as { error: string }).error];
}

/** The files kept for document `id`, by their path in its directory. One gone
 *  between the listing and its read isn't kept: the server stages a file beside
 *  where it goes, and renames it there. A staged file left behind still shows. */
async function kept(directory: string, id: string): Promise<Record<string, string>> {
    const root = join(directory, id);
    const names = (await readdir(root, { recursive: true, withFileTypes: true }))
        .filter((entry) => entry.isFile())
        .map((entry) => relative(root, join(entry.parentPath, entry.name)))
        .sort();
    const read = async (name: string): Promise<Array<[string, string]>> => {
        try {
            return [[name, text(await readFile(join(root, name)))]];
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
            throw error;
        }
    };
    return Object.fromEntries((await Promise.all(names.map(read))).flat());
}

async function until(condition: () => boolean | Promise<boolean>): Promise<void> {
    for (let tries = 0; tries < 200 && !(await condition()); tries++) await sleep(5);
    assert.ok(await condition());
}

test("an upload is kept as its original and its first checkpoint, served, and deleted with what was kept", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request } = await serve(t, directory);

    const created = await request("POST", "/documents", "pdf");
    assert.equal(created.status, 201);
    const { id } = (await created.json()) as { id: string };
    assert.deepEqual(await kept(directory, id), {
        ...IMPORTED,
        "original.pdf": "pdf",
        "versions/v0.udoc": text(PACKAGE),
    });

    // The import's session, opened from the upload's bytes, is not kept: a
    // request opens one over what was kept.
    assert.equal(udoc.opened[0]!.session.isClosed, true);
    assert.deepEqual(await (await request("GET", `/documents/${id}/layout/page-count`)).json(), { pageCount: 3 });
    const page = await request("GET", `/documents/${id}/layout/pages/2.png?scale=1.5`);
    assert.equal(page.status, 200);
    assert.equal(page.headers.get("content-type"), "image/png");
    assert.deepEqual([...new Uint8Array(await page.arrayBuffer())], [2]);
    assert.equal(udoc.opened[1]!.bytes, keptUrl(id));
    assert.deepEqual(udoc.opened[1]!.session.renders, [{ index: 2, scale: 1.5 }]);

    assert.equal((await request("DELETE", `/documents/${id}`)).status, 204);
    assert.deepEqual(await readdir(directory), []);
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/layout/pages/0.png`)), [404, "notFound"]);
    assert.deepEqual(await errorOf(await request("DELETE", `/documents/${id}`)), [404, "notFound"]);
});

test("a page exports as an SVG, and the document as a PDF of its pages", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request } = await serve(t, directory);
    const { id } = (await (await request("POST", "/documents", "pdf")).json()) as { id: string };

    const svg = await request("GET", `/documents/${id}/layout/pages/1.svg`);
    assert.equal(svg.status, 200);
    assert.equal(svg.headers.get("content-type"), "image/svg+xml");
    assert.equal(await svg.text(), "<svg>1</svg>");
    const pdf = await request("GET", `/documents/${id}/layout/pages.pdf`);
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers.get("content-type"), "application/pdf");
    assert.equal(await pdf.text(), "%PDF");
    const { session } = udoc.opened.find(({ bytes }) => bytes === keptUrl(id))!;
    assert.deepEqual(session.svgs, [1]);
    assert.deepEqual(session.exports, ["pdf"]);
    assert.deepEqual(session.renders, [], "an SVG is no PNG render");

    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/layout/pages/1.svg?scale=2`)), [
        400,
        "invalidRequest",
    ]);
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/layout/pages/3.svg`)), [404, "notFound"]);
    assert.equal((await request("GET", `/documents/${id}/layout/pages/1.jpg`)).status, HOST_STATUS);
});

test("pages.pdf takes the sheets to print, the view of a deck or a schedule, and a schedule's paper", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request } = await serve(t, directory);
    const { id } = (await (await request("POST", "/documents", "pdf")).json()) as { id: string };

    const pdf = `/documents/${id}/layout/pages.pdf`;
    for (const query of ["", "?sheets=2,0", "?view=notesPage", "?paper=a4&view=resource"]) {
        assert.equal((await request("GET", `${pdf}${query}`)).status, 200, query);
    }
    const { session } = udoc.opened.find(({ bytes }) => bytes === keptUrl(id))!;
    const none = { sheets: undefined, view: undefined, paper: undefined };
    assert.deepEqual(session.exportOptions, [
        none,
        { ...none, sheets: [2, 0] },
        { ...none, view: "notesPage" },
        { ...none, paper: "a4", view: "resource" },
    ]);
    for (const query of ["sheets=", "sheets=1,", "sheets=-1", "paper=b5", "view=slideMaster", "view=rows"]) {
        const refused = await request("GET", `${pdf}?${query}`);
        assert.deepEqual(await errorOf(refused), [400, "invalidRequest"], query);
    }
});

test("an encrypted upload opens with the password its header sends, and nothing is kept without it", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request } = await serve(t, directory);
    const sending = (password: string) => ({ "X-UDoc-Password": encodeURIComponent(password) });

    assert.deepEqual(await errorOf(await request("POST", "/documents", "locked")), [422, "passwordRequired"]);
    assert.deepEqual(await errorOf(await request("POST", "/documents", "locked", sending("sesame"))), [
        422,
        "incorrectPassword",
    ]);
    assert.deepEqual(await errorOf(await request("POST", "/documents", "locked", { "X-UDoc-Password": "%E0%A4" })), [
        400,
        "invalidRequest",
    ]);
    assert.deepEqual(await readdir(directory), [], "a refused upload keeps nothing");

    const created = await request("POST", "/documents", "locked", sending(PASSWORD));
    assert.equal(created.status, 201);
    const { id } = (await created.json()) as { id: string };
    assert.deepEqual(await kept(directory, id), {
        ...IMPORTED,
        "original.pdf": "locked",
        "versions/v0.udoc": text(PACKAGE),
    });
    // Asked of the upload alone: every import session closed, and the one a
    // request opens over what was kept needs none.
    assert.deepEqual(
        udoc.opened.map(({ session }) => [session.passwords, session.isClosed]),
        [
            [[], true],
            [["sesame"], true],
            [[PASSWORD], true],
        ],
    );
    assert.deepEqual(await (await request("GET", `/documents/${id}/layout/page-count`)).json(), { pageCount: 3 });
    assert.equal(udoc.opened[3]!.session.needsPassword, false);
});

test("a kept package streams part by part, with no session opened for it", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory, {}, new FakeUDoc());
    const id = await upload();
    // A part or a blob comes deflated, so its body is not its content as it is.
    const body = async (response: Response) => text(inflateRawSync(new Uint8Array(await response.arrayBuffer())));

    const description = await request("GET", `/documents/${id}/package`);
    assert.deepEqual(await description.json(), { docType: "portable", sourceFormat: "pdf", baselineVersion: 0 });
    const part = await request("GET", `/documents/${id}/package/soft-masks/0-1a`);
    assert.equal(part.headers.get("content-type"), "application/octet-stream");
    assert.equal(await body(part), "soft mask");
    const blob = await request("GET", `/documents/${id}/package/blobs/${IMAGE_BLOB}`);
    assert.equal(blob.headers.get("cache-control"), "private, max-age=31536000, immutable");
    assert.equal(await body(blob), "image blob");

    assert.deepEqual(
        [
            await errorOf(await request("GET", `/documents/${id}/package/soft-mask/0-1a`)),
            await errorOf(await request("GET", `/documents/${id}/package/pages/9-9`)),
            await errorOf(await request("GET", `/documents/${id}/package/blobs/ffff`)),
            await errorOf(await request("GET", `/documents/${id}/package/pages/not-an-id`)),
            await errorOf(await request("GET", "/documents/00000000-0000-4000-8000-000000000000/package")),
            await errorOf(await request("POST", `/documents/${id}/package/pages/0-1`)),
        ],
        [
            [404, "notFound"],
            [404, "notFound"],
            [404, "notFound"],
            [404, "notFound"],
            [404, "notFound"],
            [405, "methodNotAllowed"],
        ],
    );
    // Only the upload opened a session; streaming read the store.
    assert.equal(udoc.opened.length, 1);
});

test("a batch answers each of its routes in turn, and marks the ones the package doesn't have", async (t) => {
    const directory = await temporaryDirectory(t);
    const { request, upload } = await serve(t, directory, {}, new FakeUDoc());
    const id = await upload();
    // Each entry: its 4-byte big-endian length and its deflated bytes, or the
    // absent length alone.
    const entries = async (response: Response) => {
        const bytes = Buffer.from(await response.arrayBuffer());
        const read: (string | undefined)[] = [];
        for (let at = 0; at < bytes.length; ) {
            const length = bytes.readUInt32BE(at);
            at += 4;
            if (length === 0xffff_ffff) {
                read.push(undefined);
                continue;
            }
            read.push(text(inflateRawSync(bytes.subarray(at, at + length))));
            at += length;
        }
        return read;
    };

    const batch = await request(
        "GET",
        `/documents/${id}/package/batch?p=soft-masks/0-1a&p=pages/9-9&p=blobs/${IMAGE_BLOB}&p=pages/0-1`,
    );
    assert.equal(batch.headers.get("cache-control"), null);
    assert.deepEqual(await entries(batch), ["soft mask", undefined, "image blob", "page"]);

    const tooMany = Array.from({ length: 65 }, () => "p=pages/0-1").join("&");
    assert.deepEqual(
        [
            await errorOf(await request("GET", `/documents/${id}/package/batch?${tooMany}`)),
            await errorOf(await request("GET", `/documents/${id}/package/batch?p=crdt`)),
        ],
        [
            [400, "invalidRequest"],
            [400, "invalidRequest"],
        ],
    );
});

test("a kept document outlives the server that imported it", async (t) => {
    const directory = await temporaryDirectory(t);
    const first = await serve(t, directory);
    const id = await first.upload();
    await first.close();

    const second = await serve(t, directory);
    const original = await second.request("GET", `/documents/${id}/original`);
    assert.equal(text(new Uint8Array(await original.arrayBuffer())), "pdf");
    assert.equal(second.udoc.opened.length, 0, "the original is read from the store, not a session");

    const page = await second.request("GET", `/documents/${id}/layout/pages/1.png`);
    assert.equal(page.status, 200);
    assert.deepEqual([...new Uint8Array(await page.arrayBuffer())], [1]);
    // Reopened over the kept package, not from the original.
    assert.deepEqual(
        second.udoc.opened.map(({ bytes, format }) => ({ bytes, format })),
        [{ bytes: keptUrl(id), format: undefined }],
    );
});

test("requests that arrive together for a closed document open it once", async (t) => {
    const directory = await temporaryDirectory(t);
    const first = await serve(t, directory);
    const id = await first.upload();
    await first.close();

    const second = await serve(t, directory);
    const pages = await Promise.all(
        [0, 1, 2].map((index) => second.request("GET", `/documents/${id}/layout/pages/${index}.png`)),
    );
    assert.deepEqual(
        pages.map((page) => page.status),
        [200, 200, 200],
    );
    assert.equal(second.udoc.opened.length, 1);
});

test("a session that idles out, or loses its engine, is reopened from what was kept", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory, { sessionTimeoutMs: 20 });
    const id = await upload();

    assert.equal((await request("GET", `/documents/${id}/layout/pages/0.png`)).status, 200);
    await until(() => udoc.opened[1]!.session.isClosed);
    assert.equal((await request("GET", `/documents/${id}/layout/pages/0.png`)).status, 200);
    assert.equal(udoc.opened.length, 3);

    udoc.opened[2]!.session.crash();
    await udoc.opened[2]!.session.closed;
    assert.equal((await request("GET", `/documents/${id}/layout/pages/0.png`)).status, 200);
    assert.deepEqual(
        udoc.opened.map(({ bytes }) => bytes),
        ["pdf", keptUrl(id), keptUrl(id), keptUrl(id)],
    );
});

test("past the cap the least recently used idle session closes, and never one in use", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory, { sessionPool: 1 });
    const a = await upload();
    const b = await upload();
    assert.equal((await request("GET", `/documents/${a}/layout/pages/0.png`)).status, 200);
    assert.equal((await request("GET", `/documents/${b}/layout/pages/0.png`)).status, 200);
    await until(() => udoc.opened[2]!.session.isClosed);
    assert.equal(udoc.opened[3]!.session.isClosed, false, "a, idle and older, made room for b");

    // b is in use while a is reopened: two open, one over the cap.
    const busy = udoc.opened[3]!.session;
    let release!: () => void;
    busy.hold = new Promise((resolve) => (release = resolve));
    const waiting = request("GET", `/documents/${b}/layout/pages/0.png`);
    await until(() => busy.renders.length === 2);

    assert.equal((await request("GET", `/documents/${a}/layout/pages/1.png`)).status, 200);
    await until(() => udoc.opened[4]!.session.isClosed);
    assert.equal(busy.isClosed, false, "a, idle again, is the one that can go: b's request is still using it");

    release();
    assert.equal((await waiting).status, 200);
    assert.equal(busy.isClosed, false);
});

test("a copy is saved as its own format by the strategy asked, or as a package, and nothing of it is kept", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory);
    const id = await upload();
    const body = async (response: Response) => text(new Uint8Array(await response.arrayBuffer()));

    assert.equal(await body(await request("GET", `/documents/${id}/file.pdf?strategy=rewrite`)), "%PDF");
    assert.equal(await body(await request("GET", `/documents/${id}/file.udoc`)), text(PACKAGE));
    // What the session's save refuses, the copy does, saying why — asked by
    // no strategy too, which leaves it to the engine.
    for (const query of ["", "?strategy=delta"]) {
        const refused = await request("GET", `/documents/${id}/file.pdf${query}`);
        assert.deepEqual(await refused.json(), {
            error: "invalidRequest",
            message: "this session holds no original to save over",
        });
    }
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/file.pptx`)), [400, "invalidRequest"]);
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/file.pdf?strategy=sideways`)), [
        400,
        "invalidRequest",
    ]);
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/file.udoc?strategy=rewrite`)), [
        400,
        "invalidRequest",
    ]);
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/file.exe`)), [404, "notFound"]);
    assert.deepEqual(await errorOf(await request("PUT", `/documents/${id}/file.pdf`)), [405, "methodNotAllowed"]);
    // Each reached the session by the strategy asked, none past a refused
    // request; and a copy is a flat baseline, kept nowhere.
    const session = udoc.opened[1]!.session;
    assert.deepEqual(session.saves, ["rewrite", undefined, "delta", undefined]);
    assert.deepEqual(session.packageSaves, [undefined]);
    assert.deepEqual(Object.keys(await kept(directory, id)), [
        "branches/main/branch.json",
        "original.pdf",
        "versions/v0.json",
        "versions/v0.udoc",
    ]);
});

test("a checkpoint keeps the session as the next baseline, which the package answers from, and reopens nothing", async (t) => {
    const directory = await temporaryDirectory(t);
    const first = await serve(t, directory);
    const id = await first.upload();

    const created = await first.request("POST", `/documents/${id}/checkpoints`);
    assert.equal(created.status, 201);
    assert.deepEqual(await created.json(), { version: 1 });
    // Asked together, each waits for the one before, and takes the version after.
    const together = await Promise.all([
        first.request("POST", `/documents/${id}/checkpoints`),
        first.request("POST", `/documents/${id}/checkpoints`),
    ]);
    assert.deepEqual(await Promise.all(together.map((response) => response.json())), [{ version: 2 }, { version: 3 }]);

    // Saved in the one session, which goes on; every checkpoint kept.
    assert.equal(first.udoc.opened.length, 2, "the import, and the session a checkpoint saved");
    assert.deepEqual(first.udoc.opened[1]!.session.packageSaves, [1, 2, 3]);
    assert.equal(first.udoc.opened[1]!.session.isClosed, false);
    assert.deepEqual(Object.keys(await kept(directory, id)), [
        "branches/main/branch.json",
        "original.pdf",
        ...[0, 1, 2, 3].flatMap((version) => [`versions/v${version}.json`, `versions/v${version}.udoc`]),
    ]);

    // The package is the latest's, its frontier's peer whole.
    const description = await first.request("GET", `/documents/${id}/package`);
    assert.equal(
        await description.text(),
        `{"docType":"portable","sourceFormat":"pdf","baselineVersion":3,"baselineFrontier":[[${PEER},7]]}`,
    );
    const page = await first.request("GET", `/documents/${id}/package/pages/0-1`);
    assert.equal(text(inflateRawSync(new Uint8Array(await page.arrayBuffer()))), "page v3");

    assert.deepEqual(
        [
            await errorOf(await first.request("POST", "/documents/00000000-0000-4000-8000-000000000000/checkpoints")),
            await errorOf(await first.request("PUT", `/documents/${id}/checkpoints`)),
        ],
        [
            [404, "notFound"],
            [405, "methodNotAllowed"],
        ],
    );
    await first.close();

    // A session opened later opens the latest.
    const second = await serve(t, directory);
    assert.equal((await second.request("POST", `/documents/${id}/checkpoints`)).status, 201);
    assert.deepEqual(second.udoc.opened[0]!.session.packageSaves, [4]);
});

test("one checkpoint is served as it was, with no log, and no session opened for it", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory);
    const id = await upload();
    await request("POST", `/documents/${id}/checkpoints`);
    await request("POST", `/documents/${id}/checkpoints`);
    assert.deepEqual(await (await request("GET", `/documents/${id}/checkpoints`)).json(), { versions: [0, 1, 2] });
    const opened = udoc.opened.length;

    const v1 = `/documents/${id}/checkpoints/1/package`;
    assert.equal(
        await (await request("GET", v1)).text(),
        '{"docType":"portable","sourceFormat":"pdf","baselineVersion":1}',
        "its own, with no frontier",
    );
    const inflatedBody = async (path: string) =>
        text(inflateRawSync(new Uint8Array(await (await request("GET", path)).arrayBuffer())));
    assert.equal(await inflatedBody(`${v1}/pages/0-1`), "page v1");
    assert.equal(
        await inflatedBody(`/documents/${id}/package/pages/0-1`),
        "page v2",
        "the document's stays the latest's",
    );
    assert.equal(await inflatedBody(`${v1}/blobs/e7e7e7`), "image pixels");

    // A batch answers as of it too: its page, then the mark for what it doesn't have.
    const batch = Buffer.from(await (await request("GET", `${v1}/batch?p=pages/0-1&p=pages/9-9`)).arrayBuffer());
    const pageLength = batch.readUInt32BE(0);
    assert.equal(text(inflateRawSync(batch.subarray(4, 4 + pageLength))), "page v1");
    assert.equal(batch.readUInt32BE(4 + pageLength), 0xffff_ffff);

    // No log under a checkpoint, and no checkpoint that isn't kept.
    for (const path of [`${v1}/crdt`, `${v1}/cuts`, `/documents/${id}/checkpoints/7/package`, `${v1}/pages/9-9`]) {
        assert.deepEqual(await errorOf(await request("GET", path)), [404, "notFound"], path);
    }
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/checkpoints/7/package/pages/0-1`)), [
        404,
        "notFound",
    ]);
    assert.deepEqual(
        await errorOf(await request("GET", "/documents/00000000-0000-4000-8000-000000000000/checkpoints")),
        [404, "notFound"],
    );
    assert.deepEqual(await errorOf(await request("PUT", v1)), [405, "methodNotAllowed"]);
    assert.equal(udoc.opened.length, opened);
});

test("a session over the store reads the original and what pairs with it, which no route serves", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory);
    const id = await upload();
    assert.equal((await request("GET", `/documents/${id}/file.pdf?strategy=rewrite`)).status, 200);
    const opened = udoc.opened.at(-1)!;
    assert.equal(opened.withOriginal, true);

    const read = async (route: string) => text(await opened.fetch!(`${opened.bytes}/${route}`));
    assert.equal(await read("original"), "pdf");
    assert.equal(await read("original-id-map"), "", "this package holds none");
    assert.equal(await read("modified-part-ids"), "");

    for (const route of ["original", "original-id-map", "modified-part-ids"]) {
        assert.equal((await request("GET", `/documents/${id}/package/${route}`)).status, 404, route);
        assert.equal((await request("GET", `/documents/${id}/checkpoints/0/package/${route}`)).status, 404, route);
    }
});

test("one checkpoint's copy is saved in a session of its own, closed after", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory);
    const id = await upload();
    await request("POST", `/documents/${id}/checkpoints`);
    const pooled = udoc.opened.at(-1)!;

    const copy = await request("GET", `/documents/${id}/checkpoints/1/file.pdf?strategy=rewrite`);
    assert.equal(copy.status, 200);
    assert.equal(text(new Uint8Array(await copy.arrayBuffer())), "%PDF");
    const opened = udoc.opened.at(-1)!;
    assert.notEqual(opened, pooled);
    assert.ok(opened.bytes.endsWith(`/documents/${id}/versions/1/package`), opened.bytes);
    assert.equal(opened.withOriginal, true);
    assert.deepEqual(opened.session.saves, ["rewrite"]);
    assert.equal(opened.session.isClosed, true);
    assert.equal(pooled.session.isClosed, false, "the document's session goes on");

    const opens = udoc.opened.length;
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/checkpoints/7/file.pdf`)), [404, "notFound"]);
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/checkpoints/1/file.exe`)), [404, "notFound"]);
    assert.equal(udoc.opened.length, opens, "neither opened a session");
});

test("a copy naming no strategy rewrites where the engine can't write over the original, and one naming it doesn't", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory);
    const id = await upload();
    assert.equal((await request("GET", `/documents/${id}/file.pdf?strategy=rewrite`)).status, 200);
    const { session } = udoc.opened.at(-1)!;
    for (const locked of ["unsupported", "malformed"] as const) {
        session.originalLocked = locked;
        session.saves.length = 0;

        const copy = await request("GET", `/documents/${id}/file.pdf`);
        assert.equal(text(new Uint8Array(await copy.arrayBuffer())), "%PDF");
        assert.deepEqual(session.saves, [undefined, "rewrite"]);

        assert.equal((await request("GET", `/documents/${id}/file.pdf?strategy=incremental`)).ok, false);
        assert.deepEqual(session.saves, [undefined, "rewrite", "incremental"]);
    }
});

test("a copy that would lose a PDF's signatures is refused unless told it may", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory);
    const id = await upload();
    const file = `/documents/${id}/file.pdf`;
    assert.equal((await request("GET", `${file}?strategy=rewrite`)).status, 200);
    const { session } = udoc.opened.at(-1)!;
    session.signed = true;
    session.holdsOriginal = true;

    // Appended to the original, it keeps them.
    assert.equal((await request("GET", file)).status, 200);
    const refused = [409, "signaturesWouldBreak"];
    assert.deepEqual(await errorOf(await request("GET", `${file}?strategy=rewrite`)), refused);
    assert.deepEqual(await errorOf(await request("GET", `${file}?strategy=rewrite&breakSignatures=false`)), refused);
    assert.equal((await request("GET", `${file}?strategy=rewrite&breakSignatures=true`)).status, 200);
    assert.deepEqual(await errorOf(await request("GET", `${file}?breakSignatures=yes`)), [400, "invalidRequest"]);

    // One the engine can't append to is rewritten only if it may be.
    session.originalLocked = "unsupported";
    assert.deepEqual(await errorOf(await request("GET", file)), refused);
    assert.equal((await request("GET", `${file}?breakSignatures=true`)).status, 200);
});

test("the format hint reaches the import, and a name that isn't a format is refused", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request } = await serve(t, directory);

    assert.equal((await request("POST", "/documents?format=pdf", "%PDF-ish")).status, 201);
    assert.deepEqual(await errorOf(await request("POST", "/documents?format=exe", "pdf")), [400, "invalidRequest"]);
    assert.equal((await request("POST", "/documents", "pdf")).status, 201);
    // The refused request never reached the engine.
    assert.deepEqual(
        udoc.opened.map(({ format }) => format),
        ["pdf", undefined],
    );
});

test("each failure answers its own status and code, and keeps nothing", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, request, upload } = await serve(t, directory, { maxUploadBytes: 16 });
    const id = await upload();

    const answers = [
        await errorOf(await request("POST", "/documents", "refuse")),
        await errorOf(await request("POST", "/documents", "docx?")),
        await errorOf(await request("POST", "/documents", "PK")),
        await errorOf(await request("POST", "/documents", "x".repeat(17))),
        await errorOf(await request("GET", `/documents/${id}/layout/pages/3.png`)),
        await errorOf(await request("GET", `/documents/${id}/layout/pages/0.png?scale=0`)),
        // A path no route has is the host's.
        await errorOf(await request("GET", `/documents/${id}/layout/pages/one.png`)),
        // Never minted here, so never a file name: nothing is read.
        await errorOf(await request("GET", "/documents/nobody/layout/pages/0.png")),
        await errorOf(await request("GET", "/documents/..%2F..%2Fescape/layout/page-count")),
        // Well formed, and kept nowhere.
        await errorOf(await request("GET", "/documents/00000000-0000-4000-8000-000000000000/layout/page-count")),
        await errorOf(await request("GET", "/documents/00000000-0000-4000-8000-000000000000/original")),
        await errorOf(await request("PUT", "/documents")),
        await errorOf(await request("POST", `/documents/${id}`)),
        // The document itself does not answer with the count: that costs.
        await errorOf(await request("GET", `/documents/${id}`)),
        await errorOf(await request("POST", `/documents/${id}/layout/page-count`)),
        await errorOf(await request("POST", `/documents/${id}/original`)),
        await errorOf(await request("GET", "/elsewhere")),
    ];
    assert.deepEqual(answers, [
        [503, "permitRefused"],
        [422, "unsupported"],
        [422, "cannotImportPackage"],
        [413, "payloadTooLarge"],
        [404, "notFound"],
        [400, "invalidRequest"],
        [HOST_STATUS, "host"],
        [404, "notFound"],
        [404, "notFound"],
        [404, "notFound"],
        [404, "notFound"],
        [405, "methodNotAllowed"],
        [405, "methodNotAllowed"],
        [405, "methodNotAllowed"],
        [405, "methodNotAllowed"],
        [405, "methodNotAllowed"],
        [HOST_STATUS, "host"],
    ]);
    // Only the well-formed request reached the session, the refused package's
    // session was closed, and only the one upload that opened was kept.
    assert.deepEqual(udoc.opened.find(({ bytes }) => bytes === keptUrl(id))?.session.renders, [{ index: 3, scale: 1 }]);
    assert.equal(udoc.opened.find(({ bytes }) => bytes === "PK")?.session.isClosed, true);
    assert.deepEqual(await readdir(directory), [id]);
});

test("beneath a base path the routes are the server's, and every other path is its host's", async (t) => {
    const directory = await temporaryDirectory(t);
    const { origin, base, request, upload } = await serve(t, directory, { basePath: "/udoc/" });
    const id = await upload();

    assert.deepEqual(await (await request("GET", `/documents/${id}/layout/page-count`)).json(), { pageCount: 3 });
    // Its path compared by segments, as a route's is.
    assert.equal(await (await fetch(`${origin}/udoc//documents/${id}/original/`)).text(), "pdf");
    // Taken: the client is let in.
    await collaborator(t, base, id);

    assert.deepEqual(
        [
            await errorOf(await fetch(`${origin}/documents/${id}/layout/page-count`)),
            await errorOf(await fetch(`${origin}/udocx/documents/${id}/layout/page-count`)),
            await errorOf(await fetch(`${origin}/udoc`)),
            await refusedUpgrade(origin, `/documents/${id}/collaboration`),
        ],
        [
            [HOST_STATUS, "host"],
            [HOST_STATUS, "host"],
            [HOST_STATUS, "host"],
            [HOST_STATUS, "host"],
        ],
    );
});

test("a collaboration sends each edit on to the others, keeps it as the edit log, and answers a joiner with what it lacks", async (t) => {
    const directory = await temporaryDirectory(t);
    const { base, request, upload } = await serve(t, directory, {}, new FakeUDoc());
    const id = await upload();

    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");
    await until(() => alex.received.length === 2);
    assert.deepEqual(alex.received, [
        [JOIN, "[]"],
        [PATCH, "[]"],
    ]);
    alex.send(PATCH, '["alex 1"]');
    await until(async () => (await kept(directory, id))[LOG] === '["alex 1"]');

    // A joiner that holds nothing gets what is held: the server's version and
    // the edits it lacks. No presence: the server is no peer.
    const robin = await collaborator(t, base, id);
    robin.send(JOIN, "[]");
    await until(() => robin.received.length === 2);
    assert.deepEqual(robin.received, [
        [JOIN, '["alex 1"]'],
        [PATCH, '["alex 1"]'],
    ]);

    // Each edit and presence goes on to every client but its sender.
    robin.send(PATCH, '["robin 1"]');
    alex.send(PRESENCE, '{"alex":"page 1"}');
    await until(() => alex.received.length === 3 && robin.received.length === 3);
    assert.deepEqual(alex.received[2], [PATCH, '["robin 1"]']);
    assert.deepEqual(robin.received[2], [PRESENCE, '{"alex":"page 1"}']);

    // The log is every edit, served beside the package, whose description now
    // says it has one to replay.
    await until(async () => (await kept(directory, id))[LOG] === '["alex 1","robin 1"]');
    assert.equal(
        text(
            inflateRawSync(new Uint8Array(await (await request("GET", `/documents/${id}/package/crdt`)).arrayBuffer())),
        ),
        '["alex 1","robin 1"]',
    );
    assert.deepEqual(await (await request("GET", `/documents/${id}/package`)).json(), {
        docType: "portable",
        sourceFormat: "pdf",
        baselineVersion: 0,
        baselineFrontier: [],
    });
});

test("a client's opaque parts are kept before its patch, served by route, and never sent on", async (t) => {
    const directory = await temporaryDirectory(t);
    const { base, request, upload } = await serve(t, directory, {}, new FakeUDoc());
    const id = await upload();
    const body = async (response: Response) => text(inflateRawSync(new Uint8Array(await response.arrayBuffer())));

    const alex = await collaborator(t, base, id);
    const robin = await collaborator(t, base, id);
    alex.send(JOIN, "[]");
    robin.send(JOIN, "[]");
    await until(() => alex.received.length === 2 && robin.received.length === 2);

    // An inserted picture's image, as the engine sends it: the part and its
    // blob, and the list the server doesn't keep — ahead of the patch naming it.
    alex.send(
        OPAQUE_PARTS,
        await packageZip({
            "parts/image_0-2a.json": "image part",
            "blobs/e7e7e7.png": "image pixels",
            "opaque_parts.json": "[]",
        }),
    );
    alex.send(PATCH, '["alex inserts a picture"]');
    await until(() => robin.received.length === 3);
    // The others get the patch alone, and the sender nothing: a peer loads the
    // part from here.
    assert.deepEqual(robin.received[2], [PATCH, '["alex inserts a picture"]']);
    assert.equal(alex.received.length, 2);

    assert.equal(await body(await request("GET", `/documents/${id}/package/images/0-2a`)), "image part");
    assert.equal(await body(await request("GET", `/documents/${id}/package/blobs/e7e7e7`)), "image pixels");
    assert.equal(await body(await request("GET", `/documents/${id}/package/blobs/${IMAGE_BLOB}`)), "image blob");
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/package/images/0-2b`)), [404, "notFound"]);
});

test("a collaboration holds its session while anyone is connected, and its log outlives both", async (t) => {
    const directory = await temporaryDirectory(t);
    const first = await serve(t, directory, { sessionTimeoutMs: 20 });
    const id = await first.upload();
    assert.deepEqual(await errorOf(await first.request("GET", `/documents/${id}/package/crdt`)), [404, "notFound"]);

    const alex = await collaborator(t, first.base, id);
    alex.send(JOIN, "[]");
    alex.send(PATCH, '["alex 1"]');
    await sleep(100);
    assert.equal(first.udoc.opened[1]!.session.isClosed, false, "held past its idle timeout");

    // A server that closes ends its collaborations, once their edits are kept.
    await first.close();
    assert.deepEqual(await alex.closed, { code: 1001, reason: "the server is closing" });
    assert.equal((await kept(directory, id))[LOG], '["alex 1"]');

    // Reopened, the document is its package with the log merged.
    const second = await serve(t, directory);
    assert.equal((await second.request("GET", `/documents/${id}/layout/page-count`)).status, 200);
    assert.deepEqual([...second.udoc.opened[0]!.session.edits], ["alex 1"]);
});

test("an idle session's log is cut when that saves enough, and what led up to it is served", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, base, request, upload } = await serve(t, directory, { sessionTimeoutMs: 20, cutMinSavedBytes: 100 });
    const id = await upload();
    const session = () => udoc.opened.at(-1)!.session;
    const editing = async (edit: string) => {
        const alex = await collaborator(t, base, id);
        alex.send(JOIN, "[]");
        alex.send(PATCH, JSON.stringify([edit]));
        await until(async () => (await kept(directory, id))[LOG]?.includes(edit) === true);
        return alex;
    };
    assert.deepEqual(await (await request("GET", `/documents/${id}/package/cuts`)).json(), { versions: [] });

    // Saving too little: no cut, and the session closes all the same.
    const first = await editing("alex 1");
    const small = session();
    first.socket.close();
    await until(() => small.isClosed);
    assert.equal(small.cutStarted, true);
    assert.deepEqual(
        Object.keys(await kept(directory, id)).filter((name) => name.includes("v1")),
        [],
    );

    // Saving enough: a checkpoint, noted, and the log cut there.
    const second = await editing("alex 2");
    const large = session();
    assert.notEqual(large, small);
    large.logCutSaves = 1000;
    second.socket.close();
    await until(() => large.isClosed);
    const files = await kept(directory, id);
    assert.deepEqual(await cutsOf(directory, id), [1]);
    assert.equal(files[LOG], '["cut 1"]');
    assert.ok(files["versions/v1.udoc"]);

    assert.deepEqual(await (await request("GET", `/documents/${id}/package/cuts`)).json(), { versions: [1] });
    const led = await request("GET", `/documents/${id}/package/cuts/1/crdt`);
    assert.equal(
        text(inflateRawSync(new Uint8Array(await led.arrayBuffer()))),
        '["alex 1","alex 2","cut 1"]',
        "the checkpoint's own log: what the cut dropped",
    );
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/package/cuts/2/crdt`)), [404, "notFound"]);

    // A checkpoint takes the number after the cut's, and a reopen starts at the cut.
    assert.deepEqual(await (await request("POST", `/documents/${id}/checkpoints`)).json(), { version: 2 });
    assert.deepEqual([...session().edits], ["cut 1"]);
});

test("while a log is being cut, its document's requests wait, and get the cut log", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, base, request, upload } = await serve(t, directory, { sessionTimeoutMs: 20, cutMinSavedBytes: 100 });
    const id = await upload();
    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");
    alex.send(PATCH, '["alex 1"]');
    await until(async () => (await kept(directory, id))[LOG] === '["alex 1"]');
    const session = udoc.opened.at(-1)!.session;
    session.logCutSaves = 1000;
    let release!: () => void;
    session.cutHold = new Promise((resolve) => (release = resolve));
    alex.socket.close();
    await until(() => session.cutStarted);

    let answered = false;
    const reading = request("GET", `/documents/${id}/package/crdt`).then((response) => {
        answered = true;
        return response;
    });
    let admitted = false;
    const arriving = collaborator(t, base, id).then((joining) => {
        admitted = true;
        return joining;
    });
    await sleep(50);
    assert.equal(answered, false);
    assert.equal(admitted, false);

    release();
    const log = await reading;
    assert.equal(text(inflateRawSync(new Uint8Array(await log.arrayBuffer()))), '["cut 1"]');
    const joining = await arriving;
    joining.send(JOIN, "[]");
    await until(() => joining.received.length === 2);
    assert.deepEqual(joining.received[0], [JOIN, '["cut 1"]']);
    assert.equal(session.isClosed, true);
});

test("a client behind the log's cut is closed to catch up", async (t) => {
    const directory = await temporaryDirectory(t);
    const { base, upload } = await serve(t, directory);
    const id = await upload();
    const behind = await collaborator(t, base, id);
    behind.send(JOIN, '["behind"]');
    assert.deepEqual(await behind.closed, { code: 4003, reason: "this peer is behind the log's cut" });
});

test("in its own process, a file is imported, and a session over the package is synced with its clients both ways", async (t) => {
    const directory = await temporaryDirectory(t);
    const { server, udoc, base, request } = await serve(t, directory, {}, new FakeUDoc());
    const id = await server.import(bytesOf("pdf"));
    assert.equal(udoc.opened[0]!.session.isClosed, true, "the file is opened once, to import it");
    assert.equal(await (await request("GET", `/documents/${id}/original`)).text(), "pdf");

    const agent = await server.open(id);
    const own = agent as unknown as FakeSession;
    assert.deepEqual(
        udoc.opened.map((open) => open.bytes),
        ["pdf", keptUrl(id)],
        "its own session opens the package",
    );
    own.edits.add("agent 1");
    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");
    await until(() => alex.received.length === 2);
    alex.send(PRESENCE, '{"alex":"page 1"}');
    alex.send(PATCH, '["alex 1"]');
    await until(async () => (await kept(directory, id))[LOG] === '["alex 1"]');

    // Only sending, it stays where it was read.
    assert.equal(await server.sync(agent, id, { receive: false }), false);
    assert.deepEqual([...own.edits], ["agent 1"]);
    assert.equal(await server.sync(agent, id), true);
    assert.deepEqual([...own.edits].sort(), ["agent 1", "alex 1"]);
    assert.equal(await server.sync(agent, id), false);
    assert.deepEqual(own.peers, { alex: "page 1" });
    // Sent on, and in the log by the time it resolves.
    assert.equal((await kept(directory, id))[LOG], '["alex 1","agent 1"]');
    await until(() => alex.received.length >= 3);
    assert.deepEqual(alex.received[2], [PATCH, '["agent 1"]']);

    // Its opaque parts are kept before the patch that names them.
    own.brought = await packageZip({ "parts/image_0-3b.json": "the agent's", "opaque_parts.json": "[]" });
    own.edits.add("agent inserts a picture");
    await server.sync(agent, id);
    const image = await request("GET", `/documents/${id}/package/images/0-3b`);
    assert.equal(text(inflateRawSync(new Uint8Array(await image.arrayBuffer()))), "the agent's");

    const other = await server.open(id);
    assert.deepEqual([...(other as unknown as FakeSession).edits], ["alex 1", "agent 1", "agent inserts a picture"]);

    await server.delete(id);
    assert.equal((await alex.closed).code, 4000);
    await assert.rejects(server.sync(agent, id), { code: "notFound" });
    await assert.rejects(server.open(id), { code: "notFound" });
    await assert.rejects(server.delete(id), { code: "notFound" });
});

test("a session in the server's process hears the clients' presence as a client does, and never the server's own", async (t) => {
    const directory = await temporaryDirectory(t);
    const { server, udoc, base } = await serve(t, directory, {}, new FakeUDoc());
    const id = await server.import(bytesOf("pdf"));
    const agent = await server.open(id);
    const own = agent as unknown as FakeSession;
    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");
    await until(() => alex.received.length === 2);
    // The engine gives every session a selection of its own.
    const pooled = udoc.opened.at(-1)!.session;
    assert.notEqual(pooled, own);
    pooled.peers["the server"] = "A1";

    alex.send(PRESENCE, '{"alex":"page 1"}');
    alex.send(PRESENCE, '{"alex":"page 2"}');
    await until(() => pooled.presencesMerged === 2);
    await server.sync(agent, id, { receive: false });
    assert.deepEqual([own.peers, own.refreshes], [{}, 0]);
    await server.sync(agent, id);
    assert.deepEqual(own.peers, { alex: "page 2" });
    // Each is taken once, and who went quiet is dropped every time.
    await server.sync(agent, id);
    assert.deepEqual([own.presencesMerged, own.refreshes], [2, 2]);

    // The last client's leaving is heard once its collaboration is over.
    alex.send(PRESENCE, '{"alex":null}');
    await until(() => pooled.presencesMerged === 3);
    alex.socket.close();
    await alex.closed;
    await server.sync(agent, id);
    assert.deepEqual(own.peers, { alex: null });

    // What is older than the engine keeps a peer for is let go.
    const late = (await server.open(id)) as unknown as FakeSession;
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 31_000 });
    const robin = await collaborator(t, base, id);
    robin.send(JOIN, "[]");
    robin.send(PRESENCE, '{"robin":"page 3"}');
    await until(() => pooled.presencesMerged === 4);
    await server.sync(late as unknown as typeof agent, id);
    assert.deepEqual([late.peers, late.presencesMerged], [{ robin: "page 3" }, 1]);
});

test("an import in its own process refuses as the engine does, and keeps nothing", async (t) => {
    const directory = await temporaryDirectory(t);
    const { server, udoc } = await serve(t, directory);
    await assert.rejects(server.import(bytesOf("locked")), { code: "passwordRequired" });
    await assert.rejects(server.import(bytesOf("locked"), { password: "sesame" }), { code: "passwordRequired" });
    await assert.rejects(server.import(bytesOf("PK")), { code: "invalidRequest" });
    await assert.rejects(server.import(bytesOf("nothing")), { code: "unsupported" });
    await assert.rejects(server.import(bytesOf("refuse")), { code: "permitRefused" });
    assert.deepEqual(await readdir(directory), []);
    assert.ok(udoc.opened.every(({ session }) => session.isClosed));

    const id = await server.import(bytesOf("locked"), { password: PASSWORD });
    assert.equal(text((await new DirectoryDocumentStore(directory).getOriginal(id))!.bytes), "locked");
    await server.import(bytesOf("nothing"), { format: "pdf" });
    assert.equal(udoc.opened.at(-1)!.format, "pdf");
});

test("a session synced in its own process catches up from behind the log's cut", async (t) => {
    const directory = await temporaryDirectory(t);
    const { server, udoc } = await serve(t, directory, { sessionTimeoutMs: 20, cutMinSavedBytes: 100 });
    const id = await server.import(bytesOf("pdf"));
    const agent = await server.open(id);
    const own = agent as unknown as FakeSession;
    own.edits.add("agent 1");
    await server.sync(agent, id);
    const pooled = udoc.opened.at(-1)!.session;
    pooled.logCutSaves = 1000;
    await until(() => pooled.isClosed);
    assert.deepEqual(await cutsOf(directory, id), [1]);

    own.edits.add("behind");
    const catchUp = own.catchUp.bind(own);
    own.catchUp = async (logs, version) => {
        own.edits.delete("behind");
        own.edits.add("agent 2");
        await catchUp(logs, version);
    };
    await server.sync(agent, id);
    assert.deepEqual(own.catchUps, [{ logs: ['["agent 1","cut 1"]', '["cut 1"]'], version: 1 }]);
    assert.ok((await kept(directory, id))[LOG]!.includes("agent 2"));
});

test("an embedder's server has no calls but those that answer its host", async (t) => {
    const server = createUDocServer({ store: new DirectoryDocumentStore(await temporaryDirectory(t)) });
    t.after(() => server.close());
    assert.deepEqual(Object.keys(server).sort(), ["close", "handleRequest", "handleUpgrade"]);
});

/** An id this server could have minted, for a document it doesn't keep. */
const NOT_KEPT = "00000000-0000-4000-8000-000000000000";

test("a branch starts at a version with no session opened, and merges into another as an editor's edits do", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, base, request, upload } = await serve(t, directory);
    const id = await upload();
    const body = async (response: Response) => text(inflateRawSync(new Uint8Array(await response.arrayBuffer())));
    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");
    alex.send(PATCH, '["alex 1"]');
    await until(async () => (await kept(directory, id))[LOG] === '["alex 1"]');
    assert.deepEqual(await (await request("POST", `/documents/${id}/checkpoints`)).json(), { version: 1 });

    // Started at the version, it is the document as it stood there, and nothing is opened for it.
    const opens = udoc.opened.length;
    const created = await request("POST", `/documents/${id}/versions/1/branches`);
    assert.equal(created.status, 201);
    const { branch } = (await created.json()) as { branch: string };
    assert.match(branch, /^[0-9a-f-]{36}$/);
    assert.equal(udoc.opened.length, opens);
    assert.deepEqual(await (await request("GET", `/documents/${id}/branches`)).json(), {
        branches: [{ branch: "main" }, { branch, base: 1 }],
    });
    const description = (await (await request("GET", `/documents/${id}/branches/${branch}/package`)).json()) as {
        baselineVersion: number;
    };
    assert.equal(description.baselineVersion, 1);

    // A reviewer edits the branch, a picture among the edits, and checkpoints
    // it; the document goes on being edited on main.
    const robin = await collaborator(t, base, `${id}/branches/${branch}`);
    robin.send(JOIN, "[]");
    robin.send(
        OPAQUE_PARTS,
        await packageZip({ "parts/image_0-2c.json": "image part", "blobs/c7c7c7.png": "image pixels" }),
    );
    robin.send(PATCH, '["robin inserts a picture"]');
    const branchLog = `branches/${branch}/crdt_delta.loro`;
    await until(async () => (await kept(directory, id))[branchLog] === '["robin inserts a picture"]');
    assert.deepEqual(await (await request("POST", `/documents/${id}/branches/${branch}/versions`)).json(), {
        version: 2,
    });
    alex.send(PATCH, '["alex 2"]');
    await until(async () => (await kept(directory, id))[LOG] === '["alex 1","alex 2"]');
    // The picture is the document's, every branch's.
    assert.equal(await body(await request("GET", `/documents/${id}/package/images/0-2c`)), "image part");

    // Versions are numbered across the document; the old routes are main's.
    assert.deepEqual(await (await request("GET", `/documents/${id}/versions`)).json(), {
        versions: [
            { version: 0, branch: "main" },
            { version: 1, branch: "main", parent: 0 },
            { version: 2, branch, parent: 1 },
        ],
    });
    assert.deepEqual(await (await request("GET", `/documents/${id}/checkpoints`)).json(), { versions: [0, 1] });

    // Merged into main: the branch's edits main lacks, to its editors and its
    // log, from a session opened as the branch stood where both start from.
    assert.equal((await request("POST", `/documents/${id}/branches/main/merge?from=${branch}`)).status, 204);
    assert.equal((await kept(directory, id))[LOG], '["alex 1","alex 2","robin inserts a picture"]');
    await until(() => alex.received.length === 3);
    assert.deepEqual(alex.received[2], [PATCH, '["robin inserts a picture"]']);
    assert.equal(robin.received.length, 2, "the branch's editors get nothing of it");
    const merging = udoc.opened.at(-1)!;
    assert.ok(merging.bytes.endsWith(`/documents/${id}/versions/1/opened/package`), merging.bytes);
    assert.equal(merging.session.isClosed, true);
    assert.deepEqual(merging.session.catchUps, [], "no cut to come through");
    // Nothing moved, so it can be merged again; it brings nothing more.
    assert.equal((await request("POST", `/documents/${id}/branches/main/merge?from=${branch}`)).status, 204);
    assert.equal((await kept(directory, id))[LOG], '["alex 1","alex 2","robin inserts a picture"]');

    const merge = (from: string | undefined, into = "main") =>
        request("POST", `/documents/${id}/branches/${into}/merge${from === undefined ? "" : `?from=${from}`}`);
    assert.deepEqual(await errorOf(await merge(undefined)), [400, "invalidRequest"]);
    assert.deepEqual(await errorOf(await merge("main")), [400, "invalidRequest"]);
    assert.deepEqual(await errorOf(await merge(NOT_KEPT)), [404, "notFound"]);
    assert.deepEqual(await errorOf(await request("POST", `/documents/${id}/versions/7/branches`)), [404, "notFound"]);
    assert.deepEqual(await errorOf(await request("POST", `/documents/${NOT_KEPT}/versions/0/branches`)), [
        404,
        "notFound",
    ]);
    assert.deepEqual(await errorOf(await request("DELETE", `/documents/${id}/branches/main`)), [400, "invalidRequest"]);
    assert.deepEqual(await errorOf(await request("GET", `/documents/${id}/branches/${NOT_KEPT}/package`)), [
        404,
        "notFound",
    ]);

    // Deleted, a branch's collaboration ends and its log goes; its versions stay.
    assert.equal((await request("DELETE", `/documents/${id}/branches/${branch}`)).status, 204);
    assert.deepEqual(await robin.closed, { code: 4000, reason: "the branch was deleted" });
    assert.deepEqual(await (await request("GET", `/documents/${id}/branches`)).json(), {
        branches: [{ branch: "main" }],
    });
    assert.equal((await kept(directory, id))[branchLog], undefined);
    assert.equal((await request("GET", `/documents/${id}/versions/2/package`)).status, 200);
    assert.deepEqual(await errorOf(await request("DELETE", `/documents/${id}/branches/${branch}`)), [404, "notFound"]);
});

test("a merge brings the source's edits through the cuts of either line since both start, and moved, merges no more", async (t) => {
    const directory = await temporaryDirectory(t);
    const { udoc, base, request, upload } = await serve(t, directory, { sessionTimeoutMs: 20, cutMinSavedBytes: 0 });
    const id = await upload();
    const editing = async (path: string, logOf: string, edit: string) => {
        const editor = await collaborator(t, base, path);
        editor.send(JOIN, "[]");
        editor.send(PATCH, JSON.stringify([edit]));
        await until(async () => (await kept(directory, id))[logOf]?.includes(edit) === true);
        return editor;
    };

    // main's idle session cuts its log, at v1, and the branch starts there.
    (await editing(id, LOG, "alex 1")).socket.close();
    await until(async () => (await cutsOf(directory, id)).length === 1);
    const { branch } = (await (await request("POST", `/documents/${id}/versions/1/branches`)).json()) as {
        branch: string;
    };
    const branchLog = `branches/${branch}/crdt_delta.loro`;

    // The branch's is cut as main's is, at v2, and edited past that.
    (await editing(`${id}/branches/${branch}`, branchLog, "robin 1")).socket.close();
    await until(async () => (await cutsOf(directory, id, branch)).length === 1);
    const robin = await editing(`${id}/branches/${branch}`, branchLog, "robin 2");

    // main's is cut again, at v4, past where both start.
    const alex = await editing(id, LOG, "alex 2");
    assert.deepEqual(await (await request("POST", `/documents/${id}/checkpoints`)).json(), { version: 3 });
    alex.socket.close();
    await until(async () => (await cutsOf(directory, id)).length === 2);
    assert.deepEqual(await cutsOf(directory, id), [1, 4]);

    // Merged: opened as of v1, the branch's edits come through its cut, as that
    // cut's version keeps them, and its log; then through main's cut since and
    // its log, moved onto it; and then merge.
    assert.equal((await request("POST", `/documents/${id}/branches/main/merge?from=${branch}`)).status, 204);
    const merging = udoc.opened.find(({ session }) => session.catchUps.length > 0)!.session;
    assert.deepEqual(merging.catchUps, [
        { logs: ['["alex 1","cut 1","robin 1","cut 2"]', '["cut 2","robin 2"]'], version: 2 },
        { logs: ['["cut 1","alex 2","cut 4"]', '["cut 4"]'], version: 4 },
    ]);
    assert.equal(merging.isClosed, true);
    const log = JSON.parse((await kept(directory, id))[LOG]!) as string[];
    assert.ok(log.includes("robin 1") && log.includes("robin 2"), log.join(", "));

    // Moved, the branch's edits are main's under ids of their own: merging it
    // again would add them twice.
    assert.deepEqual(await errorOf(await request("POST", `/documents/${id}/branches/main/merge?from=${branch}`)), [
        409,
        "cannotMergeAgain",
    ]);
    robin.socket.close();
});

test("what a client shouldn't send ends that client alone, and nothing of it is sent on or kept", async (t) => {
    const directory = await temporaryDirectory(t);
    const { base, upload } = await serve(t, directory);
    const id = await upload();
    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");
    await until(() => alex.received.length === 2);

    const unjoined = await collaborator(t, base, id);
    unjoined.send(PATCH, '["early"]');
    assert.deepEqual(await unjoined.closed, { code: 1002, reason: "join first" });

    const malformed = await collaborator(t, base, id);
    malformed.send(JOIN, "[]");
    malformed.send(PATCH, "not a patch");
    assert.deepEqual(await malformed.closed, { code: 1008, reason: "not a patch" });

    const texting = await collaborator(t, base, id);
    texting.socket.send("hello");
    assert.equal((await texting.closed).code, 1003);

    const unzipped = await collaborator(t, base, id);
    unzipped.send(JOIN, "[]");
    unzipped.send(OPAQUE_PARTS, "not a zip");
    assert.equal((await unzipped.closed).code, 1008);

    await sleep(20);
    assert.equal(alex.received.length, 2, "nothing was sent on");
    assert.equal((await kept(directory, id))[LOG], undefined, "nothing was kept");
    assert.equal(alex.socket.readyState, WebSocket.OPEN);
});

test("deleting a document ends its collaboration, and one not kept can't be joined", async (t) => {
    const directory = await temporaryDirectory(t);
    const { base, request, upload } = await serve(t, directory);
    const id = await upload();
    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");

    assert.equal((await request("DELETE", `/documents/${id}`)).status, 204);
    assert.deepEqual(await alex.closed, { code: 4000, reason: "the document was deleted" });
    // Refused the way a browser can read: taken, then closed.
    assert.deepEqual(await (await collaborator(t, base, id)).closed, {
        code: 4000,
        reason: `no document "${id}"`,
    });
    assert.deepEqual(await (await collaborator(t, base, "not-an-id")).closed, {
        code: 4000,
        reason: 'no document "not-an-id"',
    });
    // A path that names no collaboration is no WebSocket's to close: it is the host's.
    assert.deepEqual(await refusedUpgrade(base, `/documents/${id}/elsewhere`), [HOST_STATUS, "host"]);

    const other = await upload();
    assert.deepEqual(await errorOf(await request("GET", `/documents/${other}/collaboration`)), [
        426,
        "upgradeRequired",
    ]);
});

test("a client whose document can't be opened is closed saying why", async (t) => {
    const directory = await temporaryDirectory(t);
    const first = await serve(t, directory);
    const id = await first.upload();
    await first.close();

    // A license refusal, which a request is answered as a 503.
    const refusing = new FakeUDoc();
    refusing.refusing = true;
    const second = await serve(t, directory, {}, refusing);
    assert.deepEqual(await errorOf(await second.request("GET", `/documents/${id}/layout/page-count`)), [
        503,
        "permitRefused",
    ]);
    assert.deepEqual(await (await collaborator(t, second.base, id)).closed, {
        code: 4001,
        reason: "Permit refused: Cap reached.",
    });
    await second.close();

    // A kept edit log the engine can't take.
    await new DirectoryDocumentStore(directory).putLog(id, "main", bytesOf("not a patch"));
    const third = await serve(t, directory);
    assert.deepEqual(await (await collaborator(t, third.base, id)).closed, { code: 4002, reason: "not a patch" });
});

/** A fill's body: `{ data }`. */
const dataBody = (data: unknown) => JSON.stringify({ data });

test("a fill runs ApplyData on the branch as an editor's edit: its editors get it and its log keeps it", async (t) => {
    const directory = await temporaryDirectory(t);
    const udoc = new FakeUDoc();
    udoc.templates = true;
    const { base, request, upload } = await serve(t, directory, {}, udoc);
    const id = await upload();
    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");

    const filled = await request("POST", `/documents/${id}/fill`, dataBody({ client: "Calderwood" }));
    assert.equal(filled.status, 204);
    const edit = 'fill {"client":"Calderwood"}';
    await until(() => alex.received.some(([kind, payload]) => kind === PATCH && payload === JSON.stringify([edit])));
    assert.equal((await kept(directory, id))[LOG], JSON.stringify([edit]));
    const pooled = udoc.opened.find(({ bytes }) => bytes === keptUrl(id))!;
    assert.deepEqual(pooled.session.commands, [{ automation: { applyData: { data: { client: "Calderwood" } } } }]);

    assert.deepEqual(await errorOf(await request("POST", `/documents/${id}/fill`, "not json")), [
        400,
        "invalidRequest",
    ]);
    assert.deepEqual(await errorOf(await request("POST", `/documents/${id}/fill`, dataBody([1]))), [
        400,
        "invalidRequest",
    ]);
    assert.deepEqual(
        await errorOf(
            await request("POST", `/documents/${id}/branches/00000000-0000-4000-8000-000000000000/fill`, dataBody({})),
        ),
        [404, "notFound"],
    );
    udoc.templates = false;
    const plain = await upload();
    assert.deepEqual(await errorOf(await request("POST", `/documents/${plain}/fill`, dataBody({}))), [
        422,
        "notAutomated",
    ]);
});

test("an instance is a new document filled from the template as it is now, or at a version, which stays as it was", async (t) => {
    const directory = await temporaryDirectory(t);
    const udoc = new FakeUDoc();
    udoc.templates = true;
    udoc.originals = true;
    const { base, request, upload } = await serve(t, directory, {}, udoc);
    const id = await upload();
    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");
    alex.send(PATCH, '["alex 1"]');
    await until(async () => (await kept(directory, id))[LOG] === '["alex 1"]');

    const made = await request("POST", `/documents/${id}/instances`, dataBody({ client: "Calderwood" }));
    assert.equal(made.status, 201);
    const { id: instance } = (await made.json()) as { id: string };
    assert.match(instance, /^[0-9a-f-]{36}$/);
    assert.notEqual(instance, id);
    // Filled in a session of its own over the template as its editors left it,
    // closed after; the template's own goes on, unfilled.
    const [pooled, filler] = udoc.opened.filter(({ bytes }) => bytes === keptUrl(id));
    assert.ok(filler?.withOriginal && filler.session.isClosed);
    assert.deepEqual([...filler.session.edits], ["alex 1", 'fill {"client":"Calderwood"}']);
    assert.equal(pooled?.session.isClosed, false);
    assert.equal((await kept(directory, id))[LOG], '["alex 1"]');
    // The instance is kept as an upload is: what the fill saved, its original.
    const original = await request("GET", `/documents/${instance}/original`);
    assert.equal(text(new Uint8Array(await original.arrayBuffer())), "%PDF");
    assert.deepEqual(await (await request("GET", `/documents/${instance}/versions`)).json(), {
        versions: [{ version: 0, branch: "main" }],
    });

    await request("POST", `/documents/${id}/checkpoints`);
    assert.equal((await request("POST", `/documents/${id}/versions/1/instances`, dataBody({}))).status, 201);
    assert.ok(udoc.opened.some(({ bytes }) => bytes.endsWith(`/documents/${id}/versions/1/package`)));

    udoc.templates = false;
    const plain = await upload();
    assert.deepEqual(await errorOf(await request("POST", `/documents/${plain}/instances`, dataBody({}))), [
        422,
        "notATemplate",
    ]);
});

test("a document's automation answers its part and its bindings, or null for each a plain document lacks", async (t) => {
    const directory = await temporaryDirectory(t);
    const udoc = new FakeUDoc();
    udoc.templates = true;
    const { request, upload } = await serve(t, directory, {}, udoc);
    const id = await upload();
    assert.deepEqual(await (await request("GET", `/documents/${id}/automation`)).json(), {
        automation: { role: { template: { id: "T" } } },
        bindings: { schema: { object: { properties: {} } }, entries: [] },
    });
    udoc.templates = false;
    const plain = await upload();
    await request("POST", `/documents/${plain}/checkpoints`);
    assert.deepEqual(await (await request("GET", `/documents/${plain}/versions/1/automation`)).json(), {
        automation: null,
        bindings: null,
    });
});

/** A branch's id this server could have minted. */
const BRANCH = "11111111-1111-4111-8111-111111111111";

/** What each request asks the host, by the ids the server acts on. */
const ASKED: [method: string, path: string, asked: Access[]][] = (() => {
    const document = NOT_KEPT;
    const at = `/documents/${document}`;
    const main: Access = { action: "read", document, branch: "main" };
    const branch: Access = { action: "read", document, branch: BRANCH };
    const v3: Access = { action: "read", document, version: 3 };
    const whole: Access = { action: "read", document };
    const editsMain: Access = { action: "edit", document, branch: "main" };
    const editsBranch: Access = { action: "edit", document, branch: BRANCH };
    return [
        ["POST", "/documents", [{ action: "create" }]],
        ["DELETE", at, [{ action: "delete", document }]],
        ["GET", `${at}/original`, [whole]],
        ["GET", `${at}/branches`, [whole]],
        ["GET", `${at}/versions`, [whole]],
        ["GET", `${at}/checkpoints`, [whole]],
        ["GET", `${at}/package`, [main]],
        ["GET", `${at}/package/batch?p=pages/0-1`, [main]],
        ["GET", `${at}/package/cuts/3/crdt`, [main]],
        ["GET", `${at}/layout/page-count`, [main]],
        ["GET", `${at}/layout/pages.pdf`, [main]],
        ["GET", `${at}/layout/pages/0.png`, [main]],
        ["GET", `${at}/file.pdf`, [main]],
        ["GET", `${at}/automation`, [main]],
        ["GET", `${at}/branches/main/package`, [main]],
        ["GET", `${at}/branches/${BRANCH}/package/crdt`, [branch]],
        // The route's own reading of the path, however it is written.
        ["GET", `${at}//branches//${BRANCH}/file.pdf/`, [branch]],
        ["GET", `${at}/versions/3/package`, [v3]],
        ["GET", `${at}/checkpoints/3/package/pages/0-1`, [v3]],
        ["GET", `${at}/versions/3/file.pdf`, [v3]],
        ["GET", `${at}/versions/3/automation`, [v3]],
        ["GET", `${at}/collaboration`, [editsMain]],
        ["POST", `${at}/fill`, [editsMain]],
        ["POST", `${at}/branches/${BRANCH}/fill`, [editsBranch]],
        ["POST", `${at}/checkpoints`, [editsMain]],
        ["POST", `${at}/branches/${BRANCH}/versions`, [editsBranch]],
        ["POST", `${at}/branches/${BRANCH}/merge?from=main`, [main, editsBranch]],
        ["POST", `${at}/versions/3/branches`, [v3, { action: "create", document }]],
        ["POST", `${at}/instances`, [main, { action: "create" }]],
        ["POST", `${at}/checkpoints/3/instances`, [v3, { action: "create" }]],
        ["DELETE", `${at}/branches/${BRANCH}`, [{ action: "delete", document, branch: BRANCH }]],
    ];
})();

test("each route asks the host for what it does, by the ids it acts on, and does nothing it isn't allowed", async (t) => {
    const directory = await temporaryDirectory(t);
    const asked: [Access, user: string | undefined][] = [];
    let answer: Authorization = { effect: "allow" };
    const { udoc, request } = await serve(t, directory, {
        authorize: async (access, { headers }) => {
            asked.push([access, headers["x-user"] as string | undefined]);
            return answer;
        },
    });
    const ask = async (method: string, path: string) => {
        asked.length = 0;
        return request(method, path, method === "POST" ? "pdf" : undefined, { "x-user": "alex" });
    };

    for (const [method, path, accesses] of ASKED) {
        await (await ask(method, path)).arrayBuffer();
        assert.deepEqual(
            asked,
            accesses.map((access) => [access, "alex"]),
            `${method} ${path}`,
        );
    }

    // Denied, it is told so and nothing more: no session opened, nothing kept,
    // and nothing further asked.
    const [opened, keptBefore] = [udoc.opened.length, await readdir(directory)];
    answer = { effect: "deny", code: "forbidden" };
    for (const [method, path, accesses] of ASKED) {
        assert.deepEqual(await errorOf(await ask(method, path)), [403, "forbidden"], `${method} ${path}`);
        assert.deepEqual(asked, [[accesses[0], "alex"]], `${method} ${path}`);
    }
    assert.equal(udoc.opened.length, opened);
    assert.deepEqual(await readdir(directory), keptBefore);

    // What names nothing to ask about is answered without asking.
    for (const [method, path, expected] of [
        ["GET", "/documents/not-an-id/original", [404, "notFound"]],
        ["PUT", "/documents", [405, "methodNotAllowed"]],
        ["GET", "/elsewhere", [HOST_STATUS, "host"]],
        ["POST", `/documents/${NOT_KEPT}/branches/main/merge`, [400, "invalidRequest"]],
    ] as const) {
        assert.deepEqual(await errorOf(await ask(method, path)), expected, `${method} ${path}`);
        assert.deepEqual(asked, [], `${method} ${path}`);
    }
});

test("a denial answers its own status and code, whichever access it is for", async (t) => {
    const directory = await temporaryDirectory(t);
    const denied = new Map<Access["action"], Authorization>();
    const { base, request, upload } = await serve(t, directory, {
        authorize: ({ action }) => denied.get(action) ?? { effect: "allow" },
    });
    const id = await upload();
    const created = await request("POST", `/documents/${id}/versions/0/branches`);
    const { branch } = (await created.json()) as { branch: string };
    const original = async () => {
        const response = await request("GET", `/documents/${id}/original`);
        return [response.status, await response.json()];
    };

    denied.set("read", { effect: "deny", code: "unauthenticated" });
    assert.deepEqual(await original(), [
        401,
        { error: "unauthenticated", message: "the request doesn't say who is asking" },
    ]);
    denied.set("read", { effect: "deny", code: "forbidden" });
    assert.deepEqual(await original(), [403, { error: "forbidden", message: "the request isn't allowed" }]);
    // As a document that isn't kept is answered.
    denied.set("read", { effect: "deny", code: "notFound" });
    assert.deepEqual(await original(), [404, { error: "notFound", message: `no document "${id}"` }]);

    // Reading the source isn't enough to merge it.
    denied.clear();
    denied.set("edit", { effect: "deny", code: "forbidden" });
    const robin = await request("POST", `/documents/${id}/branches/main/merge?from=${branch}`);
    assert.deepEqual(await errorOf(robin), [403, "forbidden"]);
    assert.equal((await kept(directory, id))[`branches/main/merges/${branch}.json`], undefined);

    // A collaboration is refused the way a browser can read: taken, then closed.
    const refusals: unknown[] = [];
    for (const code of ["unauthenticated", "forbidden", "notFound"] as const) {
        denied.set("edit", { effect: "deny", code });
        refusals.push(await (await collaborator(t, base, id)).closed);
    }
    assert.deepEqual(refusals, [
        { code: 4004, reason: "the request doesn't say who is asking" },
        { code: 4005, reason: "the request isn't allowed" },
        { code: 4000, reason: `no document "${id}"` },
    ]);

    denied.clear();
    const alex = await collaborator(t, base, id);
    alex.send(JOIN, "[]");
    alex.send(PATCH, '["alex 1"]');
    await until(async () => (await kept(directory, id))[LOG] === '["alex 1"]');
});

test("an answer the server doesn't wholly understand is no access, and its host's to read about", async (t) => {
    const directory = await temporaryDirectory(t);
    const logged = t.mock.method(console, "error", () => {});
    let authorize: () => unknown = () => ({ effect: "allow" });
    const { base, request, upload } = await serve(t, directory, {
        authorize: () => authorize() as Authorization,
    });
    const id = await upload();
    const answers: [answer: () => unknown, logged: RegExp][] = [
        [() => true, /true is no Authorization/],
        [() => undefined, /undefined is no Authorization/],
        [() => ({}), /\{\} is no Authorization/],
        // A limit a later release may know: ignored, it would serve everything.
        [() => ({ effect: "allow", redact: ["page 3"] }), /redact/],
        [() => ({ effect: "redact" }), /redact/],
        [() => ({ effect: "deny" }), /deny/],
        [() => ({ effect: "deny", code: "toString" }), /toString/],
        [() => Promise.reject(new Error("the database is away")), /the database is away/],
        [
            () => {
                throw new Error("a bug");
            },
            /a bug/,
        ],
    ];
    for (const [answer, reason] of answers) {
        authorize = answer;
        const response = await request("GET", `/documents/${id}/original`);
        assert.deepEqual(
            [response.status, await response.json()],
            [500, { error: "internal", message: "the request couldn't be authorized" }],
        );
        assert.match(String(logged.mock.calls.at(-1)?.arguments[0]), reason);
    }
    assert.equal(logged.mock.callCount(), answers.length);
    // One a joined client rejoins after: the host may be back by then.
    assert.deepEqual(await (await collaborator(t, base, id)).closed, {
        code: 1011,
        reason: "the request couldn't be authorized",
    });
});

test("a client gone before it is let in ends nothing and leaves nothing held", async (t) => {
    const directory = await temporaryDirectory(t);
    let allow: (() => void) | undefined;
    const { udoc, base, request, upload } = await serve(t, directory, {
        sessionTimeoutMs: 20,
        authorize: ({ action }) =>
            action === "edit"
                ? new Promise((resolve) => (allow = () => resolve({ effect: "allow" })))
                : { effect: "allow" },
    });
    const id = await upload();
    const upgrade =
        `GET /documents/${id}/collaboration HTTP/1.1\r\nhost: udoc.test\r\nconnection: Upgrade\r\n` +
        "upgrade: websocket\r\nsec-websocket-version: 13\r\nsec-websocket-key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n";
    for (const leave of ["resetAndDestroy", "destroy"] as const) {
        allow = undefined;
        const client = connect(Number(new URL(base).port), "127.0.0.1", () => client.write(upgrade));
        await until(() => allow !== undefined);
        client[leave]();
        await sleep(20);
        allow!();
        // Held by no one, a session over the document idles out.
        assert.equal((await request("GET", `/documents/${id}/layout/page-count`)).status, 200);
        await until(() => udoc.opened.every(({ session }) => session.isClosed));
    }
});

test("the command's server lets no page of another origin write, its own told by Host or by name", async (t) => {
    const directory = await temporaryDirectory(t);
    const logged = t.mock.method(console, "error", () => {});
    /** How a server whose origin is `named` answers an upload, a read and a join from a page of each origin. */
    const answers = async (named: string, from: (origin: string) => (string | undefined)[]) => {
        const { origin, base, request, upload, close } = await serve(t, directory, {
            authorize: ownOriginWrites(named),
        });
        const id = await upload();
        const answered: unknown[] = [];
        for (const page of from(origin)) {
            const headers = page === undefined ? undefined : { origin: page };
            const socket = new WebSocket(
                `${base.replace("http:", "ws:")}/documents/${id}/collaboration`,
                (headers ? { headers } : undefined) as unknown as string[],
            );
            const joined = new Promise((resolve) => {
                socket.addEventListener("close", ({ code }) => resolve(code));
                // Let in, it is there to be heard; refused, it is closed at once.
                socket.addEventListener("open", () => {
                    socket.send(new Uint8Array([JOIN, ...bytesOf("[]")]));
                });
                socket.addEventListener("message", () => resolve("joined"));
            });
            answered.push([
                (await request("POST", "/documents", "pdf", headers)).status,
                (await request("GET", `/documents/${id}/original`, undefined, headers)).status,
                await joined,
            ]);
            socket.close();
        }
        await close();
        return answered;
    };
    const allowed = [201, 200, "joined"];
    const denied = [403, 200, 4005];

    assert.deepEqual(
        await answers("", (own) => [undefined, own, "https://elsewhere.test", own.replace(/\d+$/, "1"), "null"]),
        [allowed, allowed, denied, denied, denied],
    );
    assert.match(String(logged.mock.calls[0]?.arguments[0]), /"https:\/\/elsewhere\.test".*give --origin/);
    // Named, it is that one alone: a proxy's, whatever Host it sends on.
    assert.deepEqual(await answers("https://docs.example.com", (own) => [undefined, "https://docs.example.com", own]), [
        allowed,
        allowed,
        denied,
    ]);
});
