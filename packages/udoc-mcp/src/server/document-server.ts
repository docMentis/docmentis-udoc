// The udoc-server the documents are kept in, in this process: each file is
// imported to it, as a udoc package, and the agent's session and the person's
// editor both open that package, loading of it what they need, and join one
// collaboration on it (docs/design/tools-mcp.md). Its store is a temporary
// directory that goes with the process: what lasts is the person's file, when
// it's saved.
//
// The agent's session reaches it without a connection. For the person's editor
// it listens on loopback, which any page in the person's browser reaches as
// well, and any program on their computer. So every path begins with a secret,
// made afresh each time, which only the app is told. The app's page is served
// from its client's origin, so the answers are for any.

import { randomBytes } from "node:crypto";
import { createReadStream, rmSync } from "node:fs";
import { mkdtemp, stat } from "node:fs/promises";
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

/** A file of the engine's, as its page asks for one: no name in it begins with a dot. */
const ENGINE_FILE = /^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/;

/**
 * The log is never cut: a cut spares later opens of a document its history, and
 * the documents here last as long as the process. The most the engine counts to.
 */
const NEVER_CUT = 0xffff_ffff;

/** This computer's own address, which no other reaches. */
export const LOOPBACK = "127.0.0.1";

export class DocumentServer {
    readonly #options: UDocNodeOptions;
    /** The path all of it is beneath. */
    readonly #base = `/${randomBytes(24).toString("base64url")}`;
    /** The server, and where it keeps the documents: made for the first, as most conversations open none. */
    #keeping: Promise<UDocServer & InProcess> | undefined;
    #server: (UDocServer & InProcess) | undefined;
    #directory: string | undefined;
    #listening: Promise<string | undefined> | undefined;
    #http: Server | undefined;
    /** Answers what else is asked for where this listens. */
    #beside: ((request: IncomingMessage, response: ServerResponse) => boolean) | undefined;

    /** Where the engine's files are, as a path at the address {@link listen} gives. */
    get engine(): string {
        return this.#base + ENGINE_PATH;
    }

    /** Documents open on an engine built from `options`, which reports udoc-mcp. */
    constructor(options: UDocNodeOptions) {
        this.#options = options;
    }

    /** Keep the file `bytes` as a document, and give its id (see udoc-server's `import`). */
    async import(bytes: Uint8Array, options?: ImportOptions): Promise<string> {
        return (await this.#kept()).import(bytes, options);
    }

    /** Open a session of the caller's own on the document `id`'s package. */
    async open(id: string): Promise<UDocSession> {
        return (await this.#kept()).open(id);
    }

    /** Bring `session` level with the document `id` (see udoc-server's `sync`). */
    async sync(session: UDocSession, id: string, options?: Pick<SyncOptions, "receive">): Promise<boolean> {
        return (await this.#kept()).sync(session, id, options);
    }

    /** Keep the document `id` no more, ending every editor's connection to it. */
    async delete(id: string): Promise<void> {
        await (await this.#kept()).delete(id);
    }

    /** Where an editor joins the document `id`: nothing where this can't listen. */
    async address(id: string): Promise<DocumentAddress | undefined> {
        const origin = await this.listen();
        if (origin === undefined) return undefined;
        const at = origin + this.#base;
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

    /** Stop, and forget every document: at once, for a process that is ending. */
    close(): void {
        this.#http?.close();
        this.#http?.closeAllConnections();
        void this.#server?.close().catch(() => {});
        if (this.#directory !== undefined) rmSync(this.#directory, { recursive: true, force: true });
    }

    async #listen(ports: readonly number[]): Promise<string> {
        const http = createServer((request, response) => {
            if (!this.#beside?.(request, response)) void answer(this.#server, this.#base, request, response);
        });
        http.on("upgrade", (request, socket, head) => {
            if (!this.#server?.handleUpgrade(request, socket, head)) socket.destroy();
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

    #kept(): Promise<UDocServer & InProcess> {
        return (this.#keeping ??= this.#keep());
    }

    async #keep(): Promise<UDocServer & InProcess> {
        const directory = await mkdtemp(join(tmpdir(), "udoc-mcp-"));
        this.#directory = directory;
        this.#server = createUDocServerAs(
            {
                ...this.#options,
                store: new DirectoryDocumentStore(directory),
                cutMinSavedBytes: NEVER_CUT,
                basePath: this.#base,
                // An editor's page reads and edits the documents it's told of, and no more.
                authorize: ({ action }) =>
                    action === "read" || action === "edit"
                        ? { effect: "allow" }
                        : { effect: "deny", code: "forbidden" },
            },
            { name: "udoc-mcp", version: WRAPPER_VERSION },
        );
        return this.#server;
    }
}

/** Answer `request`: the engine's files beneath `base`, and udoc-server's routes there; to any origin. */
async function answer(
    server: UDocServer | undefined,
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
    if (!server?.handleRequest(request, response)) response.writeHead(404).end();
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
