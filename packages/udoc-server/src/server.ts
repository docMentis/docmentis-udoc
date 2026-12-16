// The udoc server: keeps documents, and serves them over HTTP through sessions
// opened over what it keeps.
//
// A document is imported once — the upload opened, its ids minted — and kept in
// a `DocumentStore` as its original, the upload as it arrived, its branches and
// their versions, the udoc packages a later session reopens a branch's latest
// of: `v0` from the import, on `main`, then one more each time a branch is
// checkpointed (docs/design/node-branches.md). What is kept is the document; a
// session is a cache over one branch of it, on a thread of its own (see
// `@docmentis/udoc-node`): opened when a request needs it, kept while requests
// keep coming, closed once idle or once too many are open, and reopened from
// the store the next time. That is what lets a document outlive the process,
// and what bounds how much the process holds. Streaming a branch's parts reads
// the store alone. Co-editing it is a collaboration: the clients editing it
// together over its pooled session, held open while any is connected, and
// every edit kept in the store as the branch's edit log.
//
// Each piece is a file of its own: the store (`store.ts`), the session pool
// over it (`session-pool.ts`), the collaborations over the pool
// (`collaboration.ts`), and the routes — each family a table of its own, the
// document routes (`document.ts`) and the package routes beneath them
// (`package.ts`), matched by `route.ts`. Here they are built over one store,
// opening documents on the server's own engine (`engine.ts`).
//
// Who may ask for what is the host's to say: it is asked before a route does
// anything (`authorize.ts`).
//
// The server answers requests and WebSocket upgrades; it doesn't listen. Its
// host hands it each one — `main.ts` from an HTTP server of its own, an
// embedder from theirs — and answers itself any whose path no route has.

import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";

import { UDocError } from "@docmentis/udoc-node";
import type { UDocNodeOptions, UDocSession } from "@docmentis/udoc-node";

import type { Authorize } from "./authorize.ts";
import { VersionNumbers, branchOfKey } from "./branch.ts";
import { Collaborations } from "./collaboration.ts";
import { documentRoutes } from "./document.ts";
import { serverEngine } from "./engine.ts";
import type { Engine } from "./engine.ts";
import { HttpFailure, LICENSE_CODES, noDocument, notFound } from "./http.ts";
import { inProcess } from "./in-process.ts";
import type { InProcess } from "./in-process.ts";
import { logCutter } from "./log-cut.ts";
import { readPackage } from "./package.ts";
import { answerRequest, answerUpgrade, has, targetOf } from "./route.ts";
import type { ServedRoute } from "./route.ts";
import { SessionPool } from "./session-pool.ts";
import type { At, DocumentStore } from "./store.ts";

/**
 * Options for {@link createUDocServer}: where the documents are kept, how the
 * server keeps sessions over them, and the engine's, as a `UDocNode` takes
 * them — the license, and whether usage is reported, among them. The server
 * opens each document on an engine of its own, built from these. Only `store`
 * is required; every other field says its default.
 */
export interface UDocServerOptions extends UDocNodeOptions {
    /** Where each document is kept between sessions. */
    store: DocumentStore;
    /** Whether a request may do what it asks, asked before the server does any
     *  of it. Absent, every request may, so whatever reaches the server has to
     *  be let through by what is in front of it. */
    authorize?: Authorize;
    /** The largest document accepted, in bytes. Defaults to 256 MiB. */
    maxUploadBytes?: number;
    /** How long a session stays open with no request for it, in milliseconds.
     *  Defaults to 5 minutes. */
    sessionTimeoutMs?: number;
    /** The session pool's size: how many sessions stay open once their
     *  requests finish. Past it, the least recently used idle ones close.
     *  Defaults to 32. */
    sessionPool?: number;
    /** The smallest saving worth cutting a document's edit log for, in bytes,
     *  when its idle session closes: the cut drops the history before a new
     *  checkpoint, so later opens hold less. Defaults to 128 KiB. */
    cutMinSavedBytes?: number;
    /** The path the routes sit beneath: `"/udoc"` serves `/udoc/documents/…`.
     *  Defaults to `""`, the root. */
    basePath?: string;
}

/** The server: what answers its host's requests and WebSocket upgrades. */
export interface UDocServer {
    /**
     * Answer `request` if a route has its path, for any method, and return
     * true; return false, leaving it untouched, if none does.
     */
    handleRequest(request: IncomingMessage, response: ServerResponse): boolean;
    /**
     * Take the WebSocket upgrade of `request` if a route takes upgrades at its
     * path, for any method, and return true; return false, leaving `socket`
     * untouched, if none does.
     */
    handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): boolean;
    /**
     * End every collaboration once its edits are kept, and close every open
     * session. What is kept stays kept. The host's HTTP server is the host's
     * to close.
     */
    close(): Promise<void>;
}

const DEFAULT_MAX_UPLOAD_BYTES = 256 * 1024 * 1024;
const DEFAULT_SESSION_TIMEOUT_MS = 5 * 60 * 1000;
const DEFAULT_SESSION_POOL = 32;
const DEFAULT_CUT_MIN_SAVED_BYTES = 128 * 1024;

/**
 * The base a session this server opens over its store fetches its package
 * from. It names no host: every URL under it is answered in-process, from the
 * store, by the same code that answers the package routes.
 */
const KEPT_ORIGIN = "udoc-server://kept";

/**
 * Build the server over `options.store`: its routes are the document routes
 * (see `documentRoutes`), beneath `options.basePath`. It opens each document on
 * an engine of its own, under the license `options` gives, and the engine is
 * told udoc-server is running it.
 *
 * The store keeps each version as a `.udoc` file, a format in beta that is
 * still changing: a later release may not open what an earlier one kept (see
 * {@link DocumentStore}).
 */
export function createUDocServer(options: UDocServerOptions): UDocServer {
    // Without the calls for its own process, which are internal.
    const { handleRequest, handleUpgrade, close } = serverOn(serverEngine(options), options);
    return { handleRequest, handleUpgrade, close };
}

/**
 * The server {@link createUDocServer} builds, with the calls made on it in its
 * own process, opening each document on `udoc`: the server's own engine, or a
 * test's fake. Not exported from the package.
 */
export function serverOn(udoc: Engine, options: UDocServerOptions): UDocServer & InProcess {
    const { store, authorize, basePath = "" } = options;
    const maxUploadBytes = options.maxUploadBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
    const numbers = new VersionNumbers(store);
    // A pooled session is one branch's, by its key.
    const sessions = new SessionPool(
        (key) => {
            const { id, branch } = branchOfKey(key);
            return reopen(udoc, store, id, { branch });
        },
        options.sessionTimeoutMs ?? DEFAULT_SESSION_TIMEOUT_MS,
        options.sessionPool ?? DEFAULT_SESSION_POOL,
        logCutter(store, numbers, options.cutMinSavedBytes ?? DEFAULT_CUT_MIN_SAVED_BYTES),
    );
    const collaborations = new Collaborations(store, sessions, maxUploadBytes);
    /** Every route the server answers: each family's, in turn. */
    const routes: ServedRoute[] = [
        ...documentRoutes({
            udoc,
            store,
            sessions,
            collaborations,
            maxUploadBytes,
            numbers,
            openKept: (id, at) => reopen(udoc, store, id, at),
        }),
    ];
    const upgradeRoutes = routes.filter((route) => route.upgrade !== undefined);

    return {
        ...inProcess({ udoc, store, sessions, collaborations, openKept: (id, at) => reopen(udoc, store, id, at) }),
        handleRequest(request, response) {
            const target = targetOf(request, basePath);
            if (!target || !has(routes, target.path)) return false;
            void answerRequest(routes, target, request, response, authorize);
            return true;
        },
        handleUpgrade(request, socket, head) {
            const target = targetOf(request, basePath);
            if (!target || !has(upgradeRoutes, target.path)) return false;
            answerUpgrade(routes, target, { request, socket, head }, authorize).catch(() => socket.destroy());
            return true;
        },
        async close() {
            await collaborations.close();
            await sessions.closeAll();
        },
    };
}

/**
 * Open document `id` again from what is kept of it in `store`, at `at`: a
 * branch's package, over the store — its head's parts and blobs read as the
 * document needs them, the way a browser streams it, and its edit log applied by
 * the open; or one version as it was, with no log, or, `withLog`, with its own.
 * Either way the original is kept behind it, for a save that writes over it to
 * read.
 */
async function reopen(
    udoc: Pick<Engine, "openRemote">,
    store: DocumentStore,
    id: string,
    at: At,
): Promise<UDocSession> {
    try {
        if (!(await store.getDescription(id, at))) {
            if ((await store.getVersions(id)).length === 0) throw noDocument(id);
            throw notFound(
                "branch" in at ? `document ${id} has no branch ${at.branch}` : `document ${id} has no v${at.version}`,
            );
        }
        return await udoc.openRemote(`${KEPT_ORIGIN}${keptPackage(id, at)}`, {
            fetch: (url) => kept(store, id, url, at),
            withOriginal: true,
        });
    } catch (error) {
        if (error instanceof HttpFailure) throw error;
        const failure = UDocError.from(error);
        if (LICENSE_CODES.has(failure.code)) throw failure;
        // It opened once to be kept, so a failure now is this server's,
        // not the caller's: it answers as one.
        throw new UDocError("internal", failure.message, undefined, { cause: failure });
    }
}

/** The path a session over document `id` at `at` reads its package beneath: one of its own, which no route serves. */
function keptPackage(id: string, at: At): string {
    if ("branch" in at) return `/documents/${id}/branches/${at.branch}/package`;
    return `/documents/${id}/versions/${at.version}/${at.withLog ? "opened/" : ""}package`;
}

/**
 * What a session this server opened over document `id`'s store asks for at `url`,
 * read from the store. Beyond the package's routes, what only this session reads,
 * to write over the original, as the engine's `with_original` loader asks for it:
 * the original, and the three records that pair with it, empty for none.
 */
async function kept(store: DocumentStore, id: string, url: string, at: At): Promise<Uint8Array> {
    const base = keptPackage(id, at);
    const { pathname, searchParams } = new URL(url);
    if (pathname !== base && !pathname.startsWith(`${base}/`)) throw notFound();
    const route = pathname.slice(base.length);
    if (route === "/original") {
        const original = await store.getOriginal(id);
        if (!original) throw noDocument(id);
        return original.bytes;
    }
    if (route === "/original-id-map") return (await store.getOriginalIdMap(id, at)) ?? new Uint8Array();
    if (route === "/modified-part-ids") return (await store.getModifiedPartIds(id, at)) ?? new Uint8Array();
    if (route === "/removed-part-ids") return (await store.getRemovedPartIds(id, at)) ?? new Uint8Array();
    return (await readPackage(store, id, route, searchParams, at)).body;
}
