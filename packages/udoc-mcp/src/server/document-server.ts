// The udoc-server the documents are kept in, in this process: each file is
// imported to it, as a udoc package, and the agent's session and the person's
// editor both open that package, loading of it what they need, and join one
// collaboration on it (docs/design/tools-mcp.md). Its store is a directory of
// the user's own, so that what the person and the agent have edited outlasts
// the process, saved or not (kept-documents.ts). A document whose file takes a
// password isn't put there, as its package opens without one: it's in a
// temporary directory, which goes with the process.
//
// The agent's session reaches it without a connection. For the person's editor
// it listens on loopback, which any page in the person's browser reaches as
// well, and any program on their computer. So every path begins with a secret,
// made afresh each time, which only the app is told. The app's page is served
// from its client's origin, so the answers are for any.

import { randomBytes } from "node:crypto";
import { createReadStream, rmSync } from "node:fs";
import { mkdir, mkdtemp, stat } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { UDocNodeOptions, UDocSession } from "@docmentis/udoc-node";
import { DirectoryDocumentStore } from "@docmentis/udoc-server";
import type { UDocServer } from "@docmentis/udoc-server";
import { createUDocServerAs } from "@docmentis/udoc-server/internal";
import type { ImportOptions, InProcess, SyncOptions } from "@docmentis/udoc-server/internal";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

import { WRAPPER_VERSION } from "./version.ts";

/** Where the person's editor opens and joins a document. */
export interface DocumentAddress {
    /** Its package and its collaboration, as udoc-ui's `openRemote` and `joinRemoteCollaboration` take them. */
    readonly package: string;
    readonly collaboration: string;
    /** The engine's files, laid out as `@docmentis/udoc-wasm`'s `dist/`. */
    readonly engine: string;
}

/** The engine's files, where the server serves them from, and the path it does so at. */
const ENGINE = fileURLToPath(new URL("..", bundledWasmUrl));
const ENGINE_PATH = "/engine/";

/** The paths of the documents that outlast the process, and of those that don't. */
const LASTING = "/kept";
const PASSING = "/passing";

/** A file of the engine's, as its page asks for one: no name in it begins with a dot. */
const ENGINE_FILE = /^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/;

/**
 * The log is never cut: a cut spares later opens of a document its history, and
 * the documents here are opened again few times, if any. The most the engine
 * counts to.
 */
const NEVER_CUT = 0xffff_ffff;

/** This computer's own address, which no other reaches. */
export const LOOPBACK = "127.0.0.1";

/** A server, and the store it keeps its documents in. */
interface Keeping {
    readonly server: UDocServer & InProcess;
    readonly store: CountingStore;
}

/** A directory of documents that counts how often the edits of each are written to it. */
class CountingStore extends DirectoryDocumentStore {
    readonly directory: string;
    readonly edits = new Map<string, number>();

    constructor(directory: string) {
        super(directory);
        this.directory = directory;
    }

    override putLog(id: string, branch: string, log: Uint8Array): Promise<void> {
        this.edits.set(id, (this.edits.get(id) ?? 0) + 1);
        return super.putLog(id, branch, log);
    }
}

export class DocumentServer {
    readonly #options: UDocNodeOptions;
    /** Where the documents that outlast this are kept: none where they aren't to. */
    readonly #packages: string | undefined;
    /** The path all of it is beneath. */
    readonly #base = `/${randomBytes(24).toString("base64url")}`;
    /** What keeps them there, and what keeps the others: each made for its first, as most conversations open none. */
    #lasting: Promise<Keeping | undefined> | undefined;
    #passing: Promise<Keeping> | undefined;
    /** Each of the two that's made. */
    readonly #made: Keeping[] = [];
    /** Where the others are, which goes with this. */
    #temporary: string | undefined;
    /** The ids of those. */
    readonly #ids = new Set<string>();
    #listening: Promise<string | undefined> | undefined;
    #http: Server | undefined;
    /** Answers what else is asked for where this listens. */
    #beside: ((request: IncomingMessage, response: ServerResponse) => boolean) | undefined;

    /** Where the engine's files are, as a path at the address {@link listen} gives. */
    get engine(): string {
        return this.#base + ENGINE_PATH;
    }

    /**
     * Documents open on an engine built from `options`, which reports udoc-mcp.
     * Those whose package may outlast this have it in the directory `packages`,
     * where there's one given.
     */
    constructor(options: UDocNodeOptions, packages?: string) {
        this.#options = options;
        this.#packages = packages;
    }

    /** Keep the file `bytes` as a document, and give its id (see udoc-server's `import`). */
    async import(bytes: Uint8Array, options?: ImportOptions): Promise<string> {
        // A package says what its file does without the password that takes.
        const lasting = options?.password === undefined ? await this.#last() : undefined;
        const id = await (lasting ?? (await this.#pass())).server.import(bytes, options);
        if (!lasting) this.#ids.add(id);
        return id;
    }

    /** Whether the document `id`'s package outlasts this. */
    lasts(id: string): boolean {
        return this.#packages !== undefined && !this.#ids.has(id);
    }

    /** Open a session of the caller's own on the document `id`'s package, which may be from before this started. */
    async open(id: string): Promise<UDocSession> {
        return (await this.#of(id)).server.open(id);
    }

    /** Bring `session` level with the document `id` (see udoc-server's `sync`). */
    async sync(session: UDocSession, id: string, options?: Pick<SyncOptions, "receive">): Promise<boolean> {
        return (await this.#of(id)).server.sync(session, id, options);
    }

    /** Keep the document `id` no more, ending every editor's connection to it. */
    async delete(id: string): Promise<void> {
        await (await this.#of(id)).server.delete(id);
    }

    /** How often the edits of the document `id` have been kept here: more than before, once there's another. */
    edits(id: string): number {
        return this.#made.reduce((edits, { store }) => edits + (store.edits.get(id) ?? 0), 0);
    }

    /** Keep the document `id` no more, at once: for a process that is ending. */
    remove(id: string): void {
        for (const { store } of this.#made) rmSync(join(store.directory, id), { recursive: true, force: true });
    }

    /** Where an editor joins the document `id`: nothing where this can't listen. */
    async address(id: string): Promise<DocumentAddress | undefined> {
        const origin = await this.listen();
        if (origin === undefined) return undefined;
        const at = origin + this.#base + (this.#ids.has(id) ? PASSING : LASTING);
        return {
            package: `${at}/documents/${id}/package`,
            collaboration: `${at}/documents/${id}/collaboration`,
            engine: origin + this.engine,
        };
    }

    /**
     * Listen for the person's editors, from the first call on, at the first of
     * `ports` that's free, or else at any, and give where, as a page's policy
     * names it, `http://127.0.0.1:47831`: nothing where this can't.
     */
    listen(ports: readonly number[] = []): Promise<string | undefined> {
        return (this.#listening ??= this.#listen([...ports, 0]).catch((error: unknown) => {
            // The views follow through their tools, then, for the person to watch.
            console.error("[udoc-mcp] the person can't edit, as nothing can listen here:", error);
            return undefined;
        }));
    }

    /** Have `answer` answer what it will of what's asked for where this listens, before this does. */
    serve(answer: (request: IncomingMessage, response: ServerResponse) => boolean): void {
        this.#beside = answer;
    }

    /** Resolves once every edit that has reached this is kept, and takes no more. */
    async settle(): Promise<void> {
        await Promise.all(this.#made.map(({ server }) => server.close()));
    }

    /** Stop, and forget every document that isn't to last: at once, for a process that is ending. */
    close(): void {
        this.#http?.close();
        this.#http?.closeAllConnections();
        for (const { server } of this.#made) void server.close().catch(() => {});
        if (this.#temporary !== undefined) rmSync(this.#temporary, { recursive: true, force: true });
    }

    async #listen(ports: readonly number[]): Promise<string> {
        const http = createServer((request, response) => {
            if (!this.#beside?.(request, response)) void answer(this.#made, this.#base, request, response);
        });
        http.on("upgrade", (request, socket, head) => {
            if (!this.#made.some(({ server }) => server.handleUpgrade(request, socket, head))) socket.destroy();
        });
        // Neither it nor an editor joined to it keeps the process up: that's the client's to.
        http.on("connection", (socket) => socket.unref());
        for (const port of ports) {
            const listening = new Promise<boolean>((resolve, reject) => {
                const failed = (error: NodeJS.ErrnoException) => {
                    // Another program's, or another copy of this one's.
                    if (port !== 0 && (error.code === "EADDRINUSE" || error.code === "EACCES")) resolve(false);
                    else reject(error);
                };
                http.once("error", failed);
                http.listen(port, LOOPBACK, () => {
                    http.off("error", failed);
                    resolve(true);
                });
            });
            if (await listening) break;
        }
        http.unref();
        this.#http = http;
        return `http://${LOOPBACK}:${(http.address() as AddressInfo).port}`;
    }

    /** What has the document `id`. */
    async #of(id: string): Promise<Keeping> {
        return (this.#ids.has(id) ? undefined : await this.#last()) ?? this.#pass();
    }

    /** What keeps the documents that outlast this: nothing where there's nowhere to. */
    #last(): Promise<Keeping | undefined> {
        return (this.#lasting ??= (async () => {
            if (this.#packages === undefined) return undefined;
            try {
                await mkdir(this.#packages, { recursive: true, mode: 0o700 });
            } catch (error) {
                console.error("[udoc-mcp] documents last only as long as this server does:", error);
                return undefined;
            }
            return this.#keep(this.#packages, LASTING);
        })());
    }

    #pass(): Promise<Keeping> {
        return (this.#passing ??= (async () => {
            this.#temporary = await mkdtemp(join(tmpdir(), "udoc-mcp-"));
            return this.#keep(this.#temporary, PASSING);
        })());
    }

    /** A server on the documents in `directory`, at `path` beneath the base. */
    #keep(directory: string, path: string): Keeping {
        const store = new CountingStore(directory);
        const server = createUDocServerAs(
            {
                ...this.#options,
                store,
                cutMinSavedBytes: NEVER_CUT,
                basePath: this.#base + path,
                // An editor's page reads and edits the documents it's told of, and no more.
                authorize: ({ action }) =>
                    action === "read" || action === "edit"
                        ? { effect: "allow" }
                        : { effect: "deny", code: "forbidden" },
            },
            { name: "udoc-mcp", version: WRAPPER_VERSION },
        );
        const keeping = { server, store };
        this.#made.push(keeping);
        return keeping;
    }
}

/** Answer `request`: the engine's files beneath `base`, and the routes of `made` there; to any origin. */
async function answer(
    made: readonly Keeping[],
    base: string,
    request: IncomingMessage,
    response: ServerResponse,
): Promise<void> {
    const path = (request.url ?? "/").split("?", 1)[0]!;
    if (!path.startsWith(`${base}/`)) {
        response.writeHead(404).end();
        return;
    }
    response.setHeader("access-control-allow-origin", "*");
    if (request.method === "OPTIONS") {
        response
            .writeHead(204, {
                "access-control-allow-methods": "GET, POST",
                "access-control-allow-headers": "content-type",
                // Asked by a browser before a page of a public origin reaches a private address.
                "access-control-allow-private-network": "true",
                "access-control-max-age": "600",
            })
            .end();
        return;
    }
    if (path.startsWith(base + ENGINE_PATH)) {
        await answerEngineFile(path.slice(base.length + ENGINE_PATH.length), request, response);
        return;
    }
    if (!made.some(({ server }) => server.handleRequest(request, response))) response.writeHead(404).end();
}

/** Answer with the engine's file `name`. */
async function answerEngineFile(name: string, request: IncomingMessage, response: ServerResponse): Promise<void> {
    const file = join(ENGINE, name);
    const size =
        request.method === "GET" && ENGINE_FILE.test(name)
            ? await stat(file).then(
                  (stats) => (stats.isFile() ? stats.size : undefined),
                  () => undefined,
              )
            : undefined;
    if (size === undefined) {
        response.writeHead(404).end();
        return;
    }
    response.writeHead(200, {
        // Compiled as it arrives, which a browser does only for this type.
        "content-type": extname(name) === ".wasm" ? "application/wasm" : "application/octet-stream",
        "content-length": size,
        // Beneath the secret, so for as long as this server is the one there.
        "cache-control": "private, max-age=86400, immutable",
    });
    createReadStream(file)
        .on("error", () => response.destroy())
        .pipe(response);
}
