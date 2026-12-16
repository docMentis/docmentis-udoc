// What a docMentis package built on this one asks of the server in its own
// process, past no route: to import a document, to open a session on one, to
// keep that session level with everyone editing the document, and to forget
// one. Internal (`internal.ts`): an embedder isn't offered these. udoc-mcp works
// through them (docs/design/tools-mcp.md), its agent a collaborator with no
// connection: its session opens the document's package and loads of it what it
// needs, as an editor's does.
//
// The host is the one asking, so it isn't asked what it allows.

import { UDocError } from "@docmentis/udoc-node";
import type { UDocErrorCode, UDocSession } from "@docmentis/udoc-node";

import { branchKey } from "./branch.ts";
import type { Collaborations } from "./collaboration.ts";
import type { Engine } from "./engine.ts";
import { HttpFailure, noDocument } from "./http.ts";
import { importDocument } from "./import.ts";
import type { ImportOptions } from "./import.ts";
import type { SessionPool } from "./session-pool.ts";
import { MAIN_BRANCH } from "./store.ts";
import type { At, DocumentStore } from "./store.ts";

/** Options for {@link InProcess.sync}. */
export interface SyncOptions {
    /** The branch. Defaults to `main`. */
    branch?: string;
    /**
     * Whether the session takes in what others have edited, the default.
     * `false` only sends its own edits on, so that what its caller last read of
     * the document still stands, a position in its text say: the edits merge
     * with the others' where they were made.
     */
    receive?: boolean;
}

/** The calls made on the server in its own process. */
export interface InProcess {
    /**
     * Import the file `bytes` as a new document, and resolve with its id, as
     * `POST /documents` does. Rejects with a `UDocError`: `passwordRequired` for
     * a file that needs a password that isn't given or that isn't it,
     * `invalidRequest` for a udoc package, which is a document already
     * imported, or the engine's own for one that doesn't open.
     */
    import(bytes: Uint8Array, options?: ImportOptions): Promise<string>;
    /**
     * Open a session of the caller's own on branch `branch` of document `id`,
     * `main` if absent, as it is now: for {@link sync} to keep level, and the
     * caller to close. It opens the document's package, as an editor does, and
     * loads each part as it needs it. It is authorized as any open is.
     */
    open(id: string, branch?: string): Promise<UDocSession>;
    /**
     * Bring `session`, one that {@link open} gave, level with document `id`: it
     * takes in the edits others have made and what each has selected, and its
     * own edits are sent on to every client and are in the kept log before this
     * resolves. Call it before reading the document and after editing it.
     * Resolves with whether it took in any edit of others'.
     */
    sync(session: UDocSession, id: string, options?: SyncOptions): Promise<boolean>;
    /** Forget document `id`, ending its collaborations, as `DELETE /documents/:id` does. */
    delete(id: string): Promise<void>;
}

export interface InProcessOptions {
    store: DocumentStore;
    sessions: SessionPool;
    collaborations: Collaborations;
    /** Opens each file imported. */
    udoc: Pick<Engine, "open">;
    /** Opens a session over what is kept of a document. */
    openKept: (id: string, at: At) => Promise<UDocSession>;
}

/** The {@link InProcess} calls over one server's pieces. */
export function inProcess({ udoc, store, sessions, collaborations, openKept }: InProcessOptions): InProcess {
    return {
        import: (bytes, options) => asUDocError(() => importDocument({ udoc, store }, bytes, options)),
        open: (id, branch = MAIN_BRANCH) =>
            asUDocError(async () => {
                // As it is now: a log being cut whole, and every edit sent in it.
                await sessions.retired(branchKey(id, branch));
                await collaborations.kept(id, branch);
                return openKept(id, { branch });
            }),
        sync: (session, id, { branch = MAIN_BRANCH, receive = true } = {}) =>
            asUDocError(() => collaborations.sync(id, branch, session, receive)),
        delete: (id) => asUDocError(() => forget(id, { store, sessions, collaborations })),
    };
}

/** Forget document `id`, ending the collaboration and closing the session of each of its branches. */
export async function forget(
    id: string,
    { store, sessions, collaborations }: Omit<InProcessOptions, "openKept" | "udoc">,
): Promise<void> {
    const branches = await store.getBranches(id);
    // Forgotten before its sessions close, so no request in between
    // can reopen what is being deleted.
    const kept = await store.delete(id);
    for (const { branch } of branches) {
        collaborations.end(id, branch, "the document was deleted");
        await sessions.close(branchKey(id, branch));
    }
    if (!kept) throw noDocument(id);
}

/** What `run` resolves with, a route's failure said as the engine's: this caller reads no status. */
async function asUDocError<T>(run: () => Promise<T>): Promise<T> {
    try {
        return await run();
    } catch (error) {
        if (!(error instanceof HttpFailure)) throw error;
        const code: UDocErrorCode =
            error.code === "notFound"
                ? "notFound"
                : error.code === "passwordRequired" || error.code === "incorrectPassword"
                  ? "passwordRequired"
                  : "invalidRequest";
        throw new UDocError(code, error.message, undefined, { cause: error });
    }
}
