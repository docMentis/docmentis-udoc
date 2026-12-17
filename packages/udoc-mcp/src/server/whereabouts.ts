// Finding the document a call is about. It's open here, or in another copy of
// this server (copies.ts), which then answers the call; or it's kept from
// before (kept-documents.ts), and is opened again here. So a document is open
// in one place, for the person and the agent alike, whichever copy their
// client asks.

import { ToolError, UDocError } from "@docmentis/udoc-node";

import type { Copies, CopyAnswer } from "./copies.ts";
import type { Documents } from "./documents.ts";

/** How long to go on looking for a document that another copy is opening. */
const LOOKING_MS = 30_000;

/** How long to wait before asking again: longer or shorter each time, for two that are both claiming it to part. */
const AGAIN_MS = 100;

/** Another copy has the document, or is opening it. */
const BUSY = Symbol("busy");

/** Makes the call on the other copies. */
type Ask = () => Promise<CopyAnswer | undefined>;

/** Where a document is: elsewhere, with the answer from there, or open here. */
export type Found = { readonly answer: object } | { readonly answer?: undefined; readonly here: string };

/** What's kept of a file beside the document it opens as now, under `document`, and `why` where that doesn't open. */
export interface Earlier {
    readonly document: string;
    readonly why?: string;
}

export interface FindOptions {
    /** Open it again where it's open nowhere: as it was left, where its package is kept, or else from its file too. */
    readonly again?: "kept" | "file";
    /** Open it again even where it was closed. */
    readonly closed?: boolean;
}

export class Whereabouts {
    readonly #documents: Documents;
    readonly #copies: Pick<Copies, "ask" | "claim" | "release"> | undefined;
    /** The documents being opened again, for two calls on one at once to wait for the same. */
    readonly #opening = new Map<string, Promise<string | undefined | typeof BUSY>>();

    constructor(documents: Documents, copies?: Pick<Copies, "ask" | "claim" | "release">) {
        this.#documents = documents;
        this.#copies = copies;
    }

    /** Make the call `name` with `input` on the other copies (see {@link Copies.ask}). */
    ask(name: string, input: object, signal: AbortSignal): Promise<CopyAnswer | undefined> {
        return this.#copies?.ask(name, input, signal) ?? Promise.resolve(undefined);
    }

    /**
     * Find the document `handle` names: where another copy has it, with what
     * `ask` answers there. `here` is the handle it has in this one, which is
     * another where it was opened again from a file that's open already; and
     * it's `handle` too where there's no such document, for the call to say so.
     */
    async find(handle: string, ask: Ask | undefined, { again, closed = false }: FindOptions = {}): Promise<Found> {
        for (const until = Date.now() + LOOKING_MS; ; await wait(AGAIN_MS * (1 + Math.random()))) {
            const { status } = this.#documents.state(handle);
            if (status === "open") return { here: handle };
            const asked = await ask?.();
            if (asked?.open) return { answer: asked.answer };
            const isClosed = status === "closed" || asked !== undefined;
            if (!again || (isClosed && !closed) || !(await this.#documents.isKept(handle, again === "file"))) {
                return status === "gone" && asked ? { answer: asked.answer } : { here: handle };
            }
            const opened = await this.#open(handle, again === "file");
            if (opened !== BUSY) return { here: opened ?? handle };
            if (!ask || Date.now() > until) {
                throw new ToolError(
                    "busy",
                    "This document is open in another copy of docMentis, which doesn't answer.",
                );
            }
        }
    }

    /**
     * Find the document of the file at `path`: where another copy has it open,
     * with what `ask` answers there. Otherwise it's for this one to open, and
     * has been already where what's kept of it was from the file as it is.
     * Where the file has changed since, or that doesn't open, `earlier` is what's
     * kept, which the file then opens beside.
     */
    async findFile(path: string, ask: Ask | undefined): Promise<{ answer?: object; earlier?: Earlier }> {
        if (await this.#documents.hasFile(path)) return {};
        const kept = await this.#documents.keptFrom(path);
        let why: string | undefined;
        if (kept?.current) {
            try {
                const found = await this.find(kept.document, ask, { again: "kept" });
                return found.answer ? { answer: found.answer } : {};
            } catch (error) {
                // Kept by a release this one can't follow, say: the file opens all the same.
                if (!(error instanceof ToolError || error instanceof UDocError)) throw error;
                why = error.message;
            }
        } else {
            const asked = await ask?.();
            if (asked?.open) return { answer: asked.answer };
        }
        return kept ? { earlier: { document: kept.document, ...(why !== undefined ? { why } : {}) } } : {};
    }

    /** Open the document again here, if it's no other's: the handle it's open under, if there's anything to open. */
    async #open(handle: string, file: boolean): Promise<string | undefined | typeof BUSY> {
        // By another call, while this one asked around.
        if (this.#documents.isOpen(handle)) return handle;
        let opening = this.#opening.get(handle);
        if (!opening) {
            opening = this.#claimAndOpen(handle, file).finally(() => this.#opening.delete(handle));
            this.#opening.set(handle, opening);
        }
        return opening;
    }

    async #claimAndOpen(handle: string, file: boolean): Promise<string | undefined | typeof BUSY> {
        if (this.#copies && !(await this.#copies.claim(handle))) return BUSY;
        try {
            return await this.#documents.openAgain(handle, file);
        } finally {
            this.#copies?.release(handle);
        }
    }
}

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
