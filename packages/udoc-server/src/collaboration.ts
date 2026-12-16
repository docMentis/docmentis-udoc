// Clients editing a branch of a kept document together
// (docs/design/node-collaboration.md): a collaboration is the branch's pooled
// session, held open while any client is connected; each client's edits are
// merged into it, sent on to every other client, and kept in the store as the
// branch's edit log. The engine does
// the merging, and the server only carries its bytes, over a WebSocket.

import type { UDocSession } from "@docmentis/udoc-node";
import { WebSocketServer } from "ws";
import type { RawData, WebSocket } from "ws";

import { Lines, branchKey } from "./branch.ts";
import { HttpFailure, LICENSE_CODES, failureOf, messageOf } from "./http.ts";
import type { Upgrade } from "./http.ts";
import type { SessionPool } from "./session-pool.ts";
import type { DocumentStore } from "./store.ts";

/**
 * A collaboration message is a binary frame: one byte saying what it is, then
 * its payload — the engine's own bytes, crossed as they are.
 */
const JOIN = 1;
const PATCH = 2;
const PRESENCE = 3;
/** The content of opaque parts a client's next patch names — kept before that patch is merged. */
const OPAQUE_PARTS = 4;

/**
 * Why the server ends a client's connection: the WebSocket close codes it
 * sends — WebSocket's own where it defines the meaning, and this server's from
 * 4000.
 */
const CLOSE_SERVER_CLOSING = 1001;
const CLOSE_PROTOCOL_ERROR = 1002;
const CLOSE_NOT_BINARY = 1003;
const CLOSE_DID_NOT_MERGE = 1008;
const CLOSE_SESSION_ENDED = 1011;
const CLOSE_NO_DOCUMENT = 4000;
const CLOSE_LICENSE_REFUSED = 4001;
const CLOSE_CANNOT_OPEN = 4002;
/** The client is behind the document's log cut: it catches up, and joins again. */
const CLOSE_BEHIND_CUT = 4003;
/** The host's denials. */
const CLOSE_UNAUTHENTICATED = 4004;
const CLOSE_FORBIDDEN = 4005;

/** How long the engine keeps a peer that has gone quiet; a joined client refreshes its presence well inside it. */
const PRESENCE_TIMEOUT_MS = 30_000;

/** The collaboration on each branch being edited now, and the clients arriving at them. */
export class Collaborations {
    readonly #store: DocumentStore;
    readonly #sessions: SessionPool;
    readonly #collaborations = new Map<string, Collaboration>();
    readonly #sockets: WebSocketServer;
    #closing = false;

    /** Over the documents `store` keeps and the sessions `sessions` holds open; no message larger than `maxPayload` bytes. */
    constructor(store: DocumentStore, sessions: SessionPool, maxPayload: number) {
        this.#store = store;
        this.#sessions = sessions;
        this.#sockets = new WebSocketServer({ noServer: true, maxPayload });
    }

    /**
     * Take `upgrade` into the collaboration of branch `branch` of document
     * `id`, once its session is open. What refuses it — the server closing, a session that can't be
     * opened — takes the upgrade and closes it with the code saying why.
     */
    async join(id: string, branch: string, upgrade: Upgrade): Promise<void> {
        if (this.#closing) {
            this.#refuse(upgrade, CLOSE_SERVER_CLOSING, "the server is closing");
            return;
        }
        const collaboration = this.#collaborationOf(id, branch);
        const arrival = collaboration.arrive();
        // A client that goes before it is admitted leaves nothing held.
        upgrade.socket.once("close", () => arrival.leave());
        try {
            await collaboration.session;
        } catch (error) {
            arrival.leave();
            this.#refuse(upgrade, ...closeOf(error, true));
            return;
        }
        this.#sockets.handleUpgrade(upgrade.request, upgrade.socket, upgrade.head, (client) => arrival.admit(client));
    }

    /**
     * Take `upgrade`, which joins no collaboration, and close it with the code
     * `error` calls for: no such document, the host's denial, or its failing
     * to answer.
     */
    refuse(upgrade: Upgrade, error: unknown): void {
        this.#refuse(upgrade, ...closeOf(error, false));
    }

    /**
     * Merge edits into branch `branch` of document `id` that come from no
     * client: `patchOf`, given the branch's session, answers with them as a patch. It is merged as a
     * client's is: sent on to every client joined, and in the kept log before
     * this settles. The collaboration is held for the whole of it, so its
     * session is neither closed nor cut meanwhile. The opaque parts the patch
     * names are kept already.
     */
    async merge(id: string, branch: string, patchOf: (session: UDocSession) => Promise<Uint8Array>): Promise<void> {
        if (this.#closing) throw new HttpFailure(503, "serverClosing", "the server is closing");
        const collaboration = this.#collaborationOf(id, branch);
        const arrival = collaboration.arrive();
        try {
            await collaboration.mergePatch(patchOf);
        } finally {
            arrival.leave();
        }
    }

    /**
     * Bring `session`, an embedder's own on branch `branch` of document `id`,
     * level with the collaboration, both ways, as a client's join and its
     * messages do (docs/design/tools-mcp.md). The collaboration is held for the
     * whole of it, and not after: between two of these the session is as far
     * behind as a client that has paused. Without `receive` it only sends the
     * session's edits on; with it, the session also learns who is there, and
     * forgets who has gone. Resolves with whether it took in others' edits.
     */
    async sync(id: string, branch: string, session: UDocSession, receive: boolean): Promise<boolean> {
        if (this.#closing) throw new HttpFailure(503, "serverClosing", "the server is closing");
        const collaboration = this.#collaborationOf(id, branch);
        const arrival = collaboration.arrive();
        try {
            return await collaboration.sync(session, receive);
        } finally {
            arrival.leave();
        }
    }

    /** Settles once every edit merged into the collaboration of branch `branch` of document `id` so far is in its kept log. */
    async kept(id: string, branch: string): Promise<void> {
        await this.#collaborations.get(branchKey(id, branch))?.kept();
    }

    /** End the collaboration of branch `branch` of document `id`, if one is under way: it is no longer kept, for `reason`. */
    end(id: string, branch: string, reason: string): void {
        this.#collaborations.get(branchKey(id, branch))?.end(CLOSE_NO_DOCUMENT, reason);
    }

    /** Refuse every client arriving from now on, and end every collaboration once its log is kept. */
    async close(): Promise<void> {
        this.#closing = true;
        const ending = [...this.#collaborations.values()];
        for (const collaboration of ending) collaboration.end(CLOSE_SERVER_CLOSING, "the server is closing");
        await Promise.all(ending.map((collaboration) => collaboration.done));
        this.#sockets.close();
    }

    /** The collaboration of branch `branch` of document `id`: the one under way, or a new one. */
    #collaborationOf(id: string, branch: string): Collaboration {
        const key = branchKey(id, branch);
        let collaboration = this.#collaborations.get(key);
        if (!collaboration || collaboration.ended) {
            collaboration = new Collaboration(id, branch, this.#store, this.#sessions, (ended) => {
                if (this.#collaborations.get(key) === ended) this.#collaborations.delete(key);
            });
            this.#collaborations.set(key, collaboration);
        }
        return collaboration;
    }

    /** Take `upgrade` and close it at once with `code` and `reason`. */
    #refuse({ request, socket, head }: Upgrade, code: number, reason: string): void {
        this.#sockets.handleUpgrade(request, socket, head, (client) => client.close(code, truncateReason(reason)));
    }
}

/** A client arriving at a collaboration, until it is admitted or leaves first. */
interface Arrival {
    /** It is connected: from now its connection's close is its leaving. */
    admit(client: WebSocket): void;
    /** It went without being admitted. Does nothing once admitted. */
    leave(): void;
}

/**
 * A branch's collaboration: the clients editing it together over its pooled
 * session, which it holds busy — so neither idled out nor evicted — for as long
 * as any client is connected or arriving. A client's edits are merged into the
 * session, sent on to every other client, and kept as the branch's edit log;
 * its presence is merged and sent on, and never kept.
 *
 * The log is the session's whole editing state, written after every merge —
 * one write at a time, the next taking in everything merged meanwhile — and
 * once more before the session is let go.
 */
class Collaboration {
    /** The session, once the pool has it open; rejects when it can't be opened. */
    readonly session: Promise<UDocSession>;
    /** Settles once the collaboration is over and its log is kept. */
    readonly done: Promise<void>;
    readonly #id: string;
    readonly #branch: string;
    readonly #store: DocumentStore;
    readonly #onEnd: (collaboration: Collaboration) => void;
    /** Every connected client; the joined ones are those edits are sent on to. */
    readonly #clients = new Set<WebSocket>();
    readonly #joined = new Set<WebSocket>();
    #arriving = 0;
    #ended = false;
    #finish!: () => void;
    /** Whether something merged since the log was last written. */
    #logBehind = false;
    #logWriting: Promise<void> | undefined;

    constructor(
        id: string,
        branch: string,
        store: DocumentStore,
        sessions: SessionPool,
        onEnd: (collaboration: Collaboration) => void,
    ) {
        this.#id = id;
        this.#branch = branch;
        this.#store = store;
        this.#onEnd = onEnd;
        this.done = new Promise((resolve) => (this.#finish = resolve));
        this.session = new Promise((resolve, reject) => {
            // The collaboration is one long use of the pooled session.
            sessions
                .use(branchKey(id, branch), (session) => {
                    resolve(session);
                    // However it goes — closed, or its engine gone — the
                    // clients can't go on with it.
                    void session.closed.then((reason) =>
                        this.end(CLOSE_SESSION_ENDED, `the document's session ended: ${reason.message}`),
                    );
                    return this.done;
                })
                .catch((error: unknown) => {
                    reject(error);
                    this.#ended = true;
                    this.#finish();
                    this.#onEnd(this);
                });
        });
        // Its failure is each arrival's to answer, not an unhandled rejection.
        this.session.catch(() => {});
    }

    /** Whether it is over, so an arriving client needs a new one. */
    get ended(): boolean {
        return this.#ended;
    }

    /** Count a client arriving, so the collaboration lasts until it is admitted or leaves. */
    arrive(): Arrival {
        this.#arriving++;
        let settled = false;
        const settle = () => {
            if (settled) return false;
            settled = true;
            this.#arriving--;
            return true;
        };
        return {
            admit: (client) => {
                if (!settle()) {
                    client.close(CLOSE_SESSION_ENDED, "the collaboration ended");
                    return;
                }
                if (this.#ended) {
                    client.close(CLOSE_SESSION_ENDED, "the collaboration ended");
                    this.#settleIfEmpty();
                    return;
                }
                this.#admit(client);
            },
            leave: () => {
                if (settle()) this.#settleIfEmpty();
            },
        };
    }

    /** End it now: close every client with `code` and `reason`, keep the log, let the session go. */
    end(code: number, reason: string): void {
        if (this.#ended) return;
        this.#ended = true;
        this.#onEnd(this);
        for (const client of this.#clients) client.close(code, reason);
        void this.#logKept().then(() => this.#finish());
    }

    #admit(client: WebSocket): void {
        this.#clients.add(client);
        // One message at a time per client, in the order it sent them.
        let received = Promise.resolve();
        client.on("message", (data: RawData, isBinary: boolean) => {
            received = received.then(() => this.#receive(client, data, isBinary));
        });
        client.on("close", () => {
            this.#clients.delete(client);
            this.#joined.delete(client);
            this.#settleIfEmpty();
        });
    }

    async #receive(client: WebSocket, data: RawData, isBinary: boolean): Promise<void> {
        const message = isBinary && Buffer.isBuffer(data) ? data : undefined;
        if (!message || message.byteLength === 0) {
            client.close(CLOSE_NOT_BINARY, "a message is a binary frame: its kind's byte, then its payload");
            return;
        }
        const kind = message[0];
        const payload = new Uint8Array(message.subarray(1));
        const joined = this.#joined.has(client);
        if (kind !== JOIN && !joined) {
            client.close(CLOSE_PROTOCOL_ERROR, "join first");
            return;
        }
        const session = await this.session;
        try {
            switch (kind) {
                case JOIN: {
                    if (joined) {
                        client.close(CLOSE_PROTOCOL_ERROR, "already joined");
                        return;
                    }
                    // Joined before it is answered, so an edit merged while the
                    // answer is made is sent on to it too: it may get one
                    // twice, which merging makes harmless, but never not at all.
                    this.#joined.add(client);
                    // No presence: the server is no peer, and a joiner learns
                    // the peers from their own, each sent whole on its refresh.
                    const missing = await session.patchSince(payload);
                    const held = await session.versionVector();
                    send(client, JOIN, held);
                    send(client, PATCH, missing);
                    return;
                }
                case OPAQUE_PARTS:
                    // Kept before the patch that names them is merged or sent on,
                    // so no client learns of a part it can't load.
                    await this.#store.putOpaqueParts(this.#id, payload);
                    return;
                case PATCH:
                    await session.merge(payload);
                    this.#sendOn(client, PATCH, payload);
                    this.#keepLog();
                    return;
                case PRESENCE:
                    await session.mergePresence(payload);
                    Heard.by(session).add(payload);
                    this.#sendOn(client, PRESENCE, payload);
                    return;
                default:
                    client.close(CLOSE_PROTOCOL_ERROR, `no message is of kind ${kind}`);
            }
        } catch (error) {
            // What a client sent that the engine can't take ends that client
            // alone; nothing of it was sent on or kept.
            if (this.#ended) return;
            const [code, reason] = closeOf(error, false);
            client.close(code, truncateReason(reason));
        }
    }

    /** Merge the patch `patchOf` answers with, from no client (see {@link Collaborations.merge}). */
    async mergePatch(patchOf: (session: UDocSession) => Promise<Uint8Array>): Promise<void> {
        const session = await this.session;
        const patch = await patchOf(session);
        await session.merge(patch);
        this.#sendOn(undefined, PATCH, patch);
        this.#keepLog();
        await this.#logKept();
    }

    /** Bring `session` level (see {@link Collaborations.sync}). */
    async sync(session: UDocSession, receive: boolean): Promise<boolean> {
        const own = await this.session;
        let received = false;
        let held = await session.versionVector();
        let missing: Uint8Array;
        try {
            missing = await own.patchSince(held);
        } catch (error) {
            if (failureOf(error).code !== "behindCut") throw error;
            // Its edits can't be sent on from behind a cut either.
            await this.#catchUp(session, own);
            received = true;
            held = await session.versionVector();
            missing = await own.patchSince(held);
        }
        if (receive) {
            if (!same(held, await own.versionVector())) {
                await session.merge(missing);
                received ||= !same(held, await session.versionVector());
            }
            // What the clients sent, as each of them is sent the others', and
            // not `own`'s presence, which holds its own selection too.
            await Promise.all(
                Heard.by(own)
                    .next(session)
                    .map((presence) => session.mergePresence(presence)),
            );
            await session.refreshPresence();
        }

        const reached = await own.versionVector();
        if (same(reached, await session.versionVector())) return received;
        // Kept before the patch that names them, as a client's are.
        const parts = await session.opaquePartsSince(reached);
        if (parts.byteLength > 0) await this.#store.putOpaqueParts(this.#id, parts);
        await this.mergePatch(() => session.patchSince(reached));
        return received;
    }

    /**
     * Bring `session` back from behind a cut of the branch's log: through the
     * log each cut since the version it opened at dropped, and then the current
     * one, as an editor's catches up.
     */
    async #catchUp(session: UDocSession, own: UDocSession): Promise<void> {
        const lines = new Lines(await this.#store.getVersions(this.#id), await this.#store.getBranches(this.#id));
        const cuts = lines.cutsSince(this.#branch, (await session.baselineVersion()) ?? 0);
        const logs = await Promise.all(cuts.map((cut) => this.#store.getVersionLog(this.#id, cut)));
        await session.catchUp([...logs.map((log) => log!), await own.snapshot()], cuts.at(-1)!);
    }

    /** Settles once every merge so far is in the kept log. */
    kept(): Promise<void> {
        return this.#logKept();
    }

    /** Send `payload` as `kind` to every joined client but `from`, if it came from one. */
    #sendOn(from: WebSocket | undefined, kind: number, payload: Uint8Array): void {
        for (const client of this.#joined) if (client !== from) send(client, kind, payload);
    }

    /** Once no client is connected or arriving, end it — unless one arrives while its log is written. */
    #settleIfEmpty(): void {
        if (this.#ended || this.#clients.size > 0 || this.#arriving > 0) return;
        void this.#logKept().then(() => {
            if (this.#ended || this.#clients.size > 0 || this.#arriving > 0) return;
            this.#ended = true;
            this.#onEnd(this);
            this.#finish();
        });
    }

    /** Write the log, now or after the write under way, which then takes this merge in too. */
    #keepLog(): void {
        this.#logBehind = true;
        this.#logWriting ??= this.#writeLog().finally(() => (this.#logWriting = undefined));
    }

    async #writeLog(): Promise<void> {
        const session = await this.session;
        while (this.#logBehind) {
            this.#logBehind = false;
            try {
                await this.#store.putLog(this.#id, this.#branch, await session.snapshot());
            } catch (error) {
                // A document deleted meanwhile has nothing to keep it for.
                if (!this.#ended) {
                    console.error(
                        `udoc-server: document ${this.#id}'s edits on ${this.#branch} could not be kept: ${messageOf(error)}`,
                    );
                }
            }
        }
    }

    /** Settles once every merge so far is in the kept log. */
    async #logKept(): Promise<void> {
        while (this.#logWriting) await this.#logWriting;
    }
}

/**
 * The presences a branch's clients sent within the engine's timeout, for the
 * sessions brought level with it between messages ({@link Collaborations.sync}).
 * Every client still there has sent its whole presence within that time. They
 * are kept by the branch's pooled session, which outlasts a collaboration, so a
 * last client's leaving is heard too.
 */
class Heard {
    static readonly #bySession = new WeakMap<UDocSession, Heard>();

    /** What `session`'s clients sent. */
    static by(session: UDocSession): Heard {
        let heard = Heard.#bySession.get(session);
        if (!heard) Heard.#bySession.set(session, (heard = new Heard()));
        return heard;
    }

    /** The presences still kept, oldest first. */
    #kept: { at: number; presence: Uint8Array }[] = [];
    /** How many were heard before the first one kept. */
    #dropped = 0;
    /** How many had been heard when each session last took them. */
    readonly #taken = new WeakMap<UDocSession, number>();

    add(presence: Uint8Array): void {
        const now = Date.now();
        const live = this.#kept.findIndex(({ at }) => now - at <= PRESENCE_TIMEOUT_MS);
        const outdated = live < 0 ? this.#kept.length : live;
        this.#kept.splice(0, outdated);
        this.#dropped += outdated;
        this.#kept.push({ at: now, presence });
    }

    /** The presences `session` hasn't taken yet, oldest first. */
    next(session: UDocSession): Uint8Array[] {
        const from = Math.max((this.#taken.get(session) ?? 0) - this.#dropped, 0);
        this.#taken.set(session, this.#dropped + this.#kept.length);
        return this.#kept.slice(from).map(({ presence }) => presence);
    }
}

/**
 * Whether two version vectors are the same bytes. The same edits may be written
 * in another order, so `false` says only that they may differ.
 */
function same(one: Uint8Array, other: Uint8Array): boolean {
    return Buffer.compare(one, other) === 0;
}

/** Send `payload` to `client` as a message of `kind`. */
function send(client: WebSocket, kind: number, payload: Uint8Array): void {
    const message = new Uint8Array(payload.byteLength + 1);
    message[0] = kind;
    message.set(payload, 1);
    client.send(message);
}

/** A close reason fits in a control frame: at most 123 bytes of UTF-8. */
function truncateReason(reason: string): string {
    const bytes = new TextEncoder().encode(reason);
    return bytes.byteLength <= 123 ? reason : `${new TextDecoder().decode(bytes.subarray(0, 120))}...`;
}

/**
 * The close code and reason `error` calls for, picked by its code: a license
 * refusal, no such document, or the host's denial; a client behind the log's
 * cut; then, for one from `opening` the document, that it couldn't be opened; and
 * for any other, the server failing, the document's session or its host —
 * `internal` or `crashed` — or else a payload the engine couldn't merge.
 */
function closeOf(error: unknown, opening: boolean): [code: number, reason: string] {
    const { code, message } = failureOf(error);
    if (LICENSE_CODES.has(code)) return [CLOSE_LICENSE_REFUSED, message];
    if (code === "notFound") return [CLOSE_NO_DOCUMENT, message];
    if (code === "unauthenticated") return [CLOSE_UNAUTHENTICATED, message];
    if (code === "forbidden") return [CLOSE_FORBIDDEN, message];
    if (code === "behindCut") return [CLOSE_BEHIND_CUT, message];
    if (opening) return [CLOSE_CANNOT_OPEN, message];
    if (code === "internal" || code === "crashed") return [CLOSE_SESSION_ENDED, message];
    return [CLOSE_DID_NOT_MERGE, message];
}
