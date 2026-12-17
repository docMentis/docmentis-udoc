// The person's views of the documents the agent has open: the server's side of
// the app (src/app), which a client shows in the chat, or the person in a tab
// of their browser.
//
// A view is an editor, joined to the document where the server shares it
// (document-server.ts), and asks here only for what isn't the document's:
// where the last edit was, its name, that it's closed, and to save it. One
// whose sandbox can't reach that holds a copy opened from the document's udoc
// package, and asks here for the edits it lacks, each time there are some.
// Where the sandbox can't run the engine either, it shows the pages as this
// end renders them.

import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { userInfo } from "node:os";

import { ToolError } from "@docmentis/udoc-node";
import type { UDocSession } from "@docmentis/udoc-node";
import { signaturelessFormat } from "@docmentis/udoc-node/internal";

import type {
    ViewBytes,
    ViewChanges,
    ViewLicense,
    ViewOpened,
    ViewPage,
    ViewPlace,
    ViewSaved,
    ViewStamp,
} from "../protocol.ts";
import type { DocumentState, Documents } from "./documents.ts";

/**
 * The most bytes one call carries. Claude takes 100,000 characters of a tool's
 * result to an app, and base64 makes 96,000 of these.
 */
const CHUNK = 72_000;

/** How long a view waits for a change before it's told there's none: Claude gives an app's call 45 seconds. */
const WAIT_MS = 25_000;

/** How long what's left of some bytes is kept for a view that has stopped asking for them. */
const KEPT_MS = 120_000;

/** A page's picture's pixels to the point: sharp on a screen of twice the density, as wide as a chat. */
const PICTURE_SCALE = 2;

/**
 * The number of a view the person opens themselves, in a tab of their browser or
 * from a file: no later one takes its place, as they have as many as they like.
 */
export const PERSONS_OWN = Number.MAX_SAFE_INTEGER;

/** Who the person is, as their own programs sign what they write: the name they're signed in under. */
export const PERSON = personName();

/** What a call asks of: one of these. */
export interface Asked {
    readonly document?: string;
    readonly id?: string;
    readonly path?: string;
}

export interface ViewsOptions {
    /** What the views' engines run on, as the server's does: free mode with none. */
    readonly licensed?: ViewLicense | undefined;
    /** How long a view waits for a change, for a test to wait less. */
    readonly waitMs?: number;
}

export class Views {
    readonly #documents: Documents;
    readonly #licensed: { licensed?: ViewLicense };
    readonly #waitMs: number;
    /** The latest view of each document shown here, and the place it was asked to show. */
    readonly #latest = new Map<string, { view: number; place?: ViewPlace }>();
    /** What views are still taking, by id, the rest of it a call at a time. */
    readonly #bytes = new Map<string, { bytes: Uint8Array; expiry: NodeJS.Timeout }>();
    /** The views waiting for a change, each woken by its document's handle. */
    readonly #waiting = new Set<(handle: string) => void>();
    #count = 0;

    constructor(documents: Documents, { licensed, waitMs = WAIT_MS }: ViewsOptions = {}) {
        this.#documents = documents;
        this.#licensed = licensed ? { licensed } : {};
        this.#waitMs = waitMs;
        documents.onChange((handle) => this.#wake(handle));
    }

    /** Give the document a new view, at `place` where it's given, in place of any it has. */
    show(handle: string, place?: ViewPlace): ViewStamp {
        // After those it had before this process started, too.
        const view = (this.#count = Math.max(this.#count, this.#documents.viewOf(handle) ?? 0) + 1);
        this.#latest.set(handle, { view, ...(place ? { place } : {}) });
        this.#documents.shown(handle, view);
        this.#wake(handle);
        return { document: handle, view };
    }

    /** Whether the person has been shown the document. */
    shows(handle: string): boolean {
        return this.#documents.viewOf(handle) !== undefined;
    }

    /** The document of the file at `path`, which the person opens themselves, and a view of it of their own. */
    async file(path: string): Promise<ViewStamp> {
        return { document: await this.#documents.openShown(path), view: PERSONS_OWN };
    }

    /**
     * The document, for a view that has none of it: where to join it, or, for
     * one that couldn't or a document that isn't shared, `packed`, whole.
     */
    async open(handle: string, view: number, packed = false): Promise<ViewOpened> {
        if (this.#superseded(handle, view)) return { status: "superseded" };
        const state = this.#documents.state(handle);
        if (state.status === "gone") return { status: "gone" };
        if (state.status === "closed") return this.#file(state);
        const { session, docType, name, change } = state;
        try {
            const place = this.#latest.get(handle)?.place ?? (await numbered(session, state.place));
            const base = {
                status: "open",
                name,
                docType,
                change,
                ...(place ? { place } : {}),
                ...this.#licensed,
            } as const;
            if (!this.#follows(session)) return { ...base, pictures: true };
            const shared = packed ? undefined : await this.#documents.share(handle);
            if (shared) {
                return { ...base, ...(await this.#saved(handle, session)), remote: { ...shared, person: PERSON } };
            }
            // A checkpoint, which any version makes it, holds which edits are in it. A flat package doesn't, so
            // the view would ask for those again, and show them twice.
            return { ...base, package: this.#send(await session.saveToPackage({ version: 1 })) };
        } catch (error) {
            // Closed meanwhile.
            if (this.#isOpen(handle)) throw error;
            return this.open(handle, view, packed);
        }
    }

    /** Save the document to its file for the person, over one that has changed since only with `overwrite`. */
    async save(handle: string, view: number, overwrite: boolean): Promise<ViewSaved> {
        if (this.#superseded(handle, view)) return { status: "superseded" };
        const { status } = this.#documents.state(handle);
        if (status !== "open") return { status };
        try {
            return { status: "saved", held: base64(await this.#documents.saveShown(handle, overwrite)) };
        } catch (error) {
            const code = error instanceof ToolError ? error.code : undefined;
            if (code === "no_path" || code === "file_changed" || code === "unsaveable_format") return { status: code };
            throw error;
        }
    }

    /**
     * What has changed since the state `change` of the document, for a view
     * that holds the edits `held` names, or with none, for one that shows
     * pictures. Answers once something has, or after a while with the same
     * state; and at once when the view has no more to show, or is to open the
     * document again, as this has.
     */
    async changes(
        handle: string,
        view: number,
        { change, held }: { change: number; held?: Uint8Array },
        signal?: AbortSignal,
    ): Promise<ViewChanges> {
        const deadline = AbortSignal.timeout(this.#waitMs);
        const ended = signal ? AbortSignal.any([signal, deadline]) : deadline;
        for (;;) {
            if (this.#superseded(handle, view)) return { status: "superseded" };
            const state = this.#documents.state(handle);
            if (state.status === "gone") return { status: "gone" };
            if (state.status === "closed") return { status: "closed", change: state.change };
            // The view is joined to the document as it was open before that, where nothing it's told reaches it.
            if (change < state.first || change > state.change) return { status: "gone" };
            if (state.change === change && !ended.aborted) {
                await this.#change(handle, ended);
                continue;
            }
            const base = { status: "open", name: state.name, change: state.change } as const;
            if (state.change === change) return base;
            try {
                // None for a view that shows pictures, which saves nothing.
                const saved = held ? await this.#saved(handle, state.session) : {};
                const pointed = state.pointed !== undefined && state.pointed > change;
                return {
                    ...base,
                    ...saved,
                    ...(await this.#since(state, held)),
                    ...(pointed ? { pointed } : {}),
                };
            } catch (error) {
                // Closed meanwhile.
                if (this.#isOpen(handle)) throw error;
            }
        }
    }

    /**
     * Whether what a call asks of is here: its `document`, the bytes of the
     * `id` a view was given for the rest of them, or the document open from the
     * file at `path`. One that's closed was here.
     */
    async knows({ document, id, path }: Asked): Promise<"open" | "closed" | undefined> {
        if (document !== undefined) {
            const { status } = this.#documents.state(document);
            return status === "gone" ? undefined : status;
        }
        const here = path !== undefined ? await this.#documents.hasFile(path) : id !== undefined && this.#bytes.has(id);
        return here ? "open" : undefined;
    }

    /** Whether the person can edit the document in a view that reaches it, rather than only watch. */
    edits(handle: string): boolean {
        const state = this.#documents.state(handle);
        return (
            state.status === "open" &&
            this.#follows(state.session) &&
            this.#documents.tools(handle).has("get_editor_state")
        );
    }

    /** Whether a view has a copy of the document, not pictures: no license without `collaboration` lets a session say what one lacks. */
    #follows({ entitlements }: UDocSession): boolean {
        return entitlements?.features.includes("collaboration") === true;
    }

    /** Which edits the document's file holds, where it has every one the session has. */
    async #saved(handle: string, session: UDocSession): Promise<{ saved?: string }> {
        const held = await session.versionVector();
        return this.#documents.unsaved(handle) ? {} : { saved: base64(held) };
    }

    /** What a view that holds the edits `held` names lacks of the document, and where the last edit of it was. */
    async #since({ session, place }: Extract<DocumentState, { status: "open" }>, held: Uint8Array | undefined) {
        const at = await numbered(session, place);
        const where = at ? { place: at } : {};
        if (!held) return where;
        // The parts are read after the patch, so they hold every one it names.
        const patch = await session.patchSince(held);
        const parts = await session.opaquePartsSince(held);
        return {
            ...where,
            patch: this.#send(patch),
            ...(parts.length > 0 ? { parts: this.#send(parts) } : {}),
        };
    }

    /** Page `page` of the document, from 1, as a picture: a workbook's is a sheet that shows. */
    async page(handle: string, view: number, page: number): Promise<ViewPage> {
        if (this.#superseded(handle, view)) return { status: "superseded" };
        const state = this.#documents.state(handle);
        if (state.status !== "open") return { status: state.status };
        try {
            return { status: "open", ...(await this.#picture(state, page)) };
        } catch (error) {
            // Closed meanwhile.
            if (this.#isOpen(handle)) throw error;
            return this.page(handle, view, page);
        }
    }

    async #picture({ session, docType }: Extract<DocumentState, { status: "open" }>, page: number) {
        if (docType !== "spreadsheet") {
            const png = await session.exportPageToBytes(page - 1, { png: { scale: PICTURE_SCALE } });
            return { pages: await session.pageCount(), png: this.#send(png) };
        }
        const { sheets } = await structure(session);
        const shown = sheets?.filter(({ hidden }) => !hidden) ?? [];
        const sheet = shown[page - 1];
        if (!sheet) throw new ToolError("no_page", `There is no sheet ${page}: ${shown.length} show.`);
        const { pictures } = (await session.callTool("render_range", { sheet: sheet.name })) as {
            pictures: { image: { data: string } }[];
        };
        const png = Buffer.from(pictures[0]?.image.data ?? "", "base64");
        return { pages: shown.length, name: sheet.name, png: this.#send(png) };
    }

    /** The bytes `id` names from `offset` on, base64, as many as a call may carry. */
    bytes(id: string, offset: number): { data: string } {
        const kept = this.#bytes.get(id);
        if (!kept) throw new ToolError("no_bytes", "These bytes are no longer kept: ask for them afresh.");
        kept.expiry.refresh();
        return { data: base64(kept.bytes.subarray(offset, offset + CHUNK)) };
    }

    /** A closed document's file as it was saved, which is what the view was following. */
    async #file({ path, name }: Extract<DocumentState, { status: "closed" }>): Promise<ViewOpened> {
        const bytes = path === undefined ? undefined : await readFile(path).catch(() => undefined);
        if (!bytes) return { status: "gone" };
        const format = signaturelessFormat(path!);
        return {
            status: "closed",
            name,
            ...(format !== undefined ? { format } : {}),
            file: this.#send(bytes),
            ...this.#licensed,
        };
    }

    /** The first of `bytes`, the rest kept for the view to ask for. */
    #send(bytes: Uint8Array): ViewBytes {
        const size = bytes.length;
        const data = base64(bytes.subarray(0, CHUNK));
        if (size <= CHUNK) return { size, data };
        const id = randomBytes(8).toString("hex");
        const expiry = setTimeout(() => this.#bytes.delete(id), KEPT_MS).unref();
        this.#bytes.set(id, { bytes, expiry });
        return { size, data, id };
    }

    #isOpen(handle: string): boolean {
        return this.#documents.state(handle).status === "open";
    }

    #superseded(handle: string, view: number): boolean {
        const latest = this.#latest.get(handle)?.view ?? this.#documents.viewOf(handle);
        return latest !== undefined && latest > view;
    }

    #wake(handle: string): void {
        for (const woken of [...this.#waiting]) woken(handle);
    }

    /** Resolves at the next change of the document, or once `signal` aborts. */
    #change(handle: string, signal: AbortSignal): Promise<void> {
        return new Promise((resolve) => {
            const done = () => {
                this.#waiting.delete(woken);
                signal.removeEventListener("abort", done);
                resolve();
            };
            const woken = (changed: string) => {
                if (changed === handle) done();
            };
            this.#waiting.add(woken);
            signal.addEventListener("abort", done);
        });
    }
}

/** `place` as the app goes to it, a slide by the number it has now: none for one that's been deleted since. */
async function numbered(session: UDocSession, place: Extract<DocumentState, { status: "open" }>["place"]) {
    if (!place || !("slide" in place)) return place;
    const { slides } = await structure(session);
    const slide = slides?.find(({ id }) => id === place.slide);
    return slide ? { page: slide.n, slide: slide.id } : undefined;
}

/** What get_structure says of a deck's slides and a workbook's sheets. */
async function structure(session: UDocSession) {
    return (await session.callTool("get_structure", {})) as {
        slides?: { n: number; id: string }[];
        sheets?: { name: string; hidden?: unknown }[];
    };
}

function personName(): string {
    try {
        return userInfo().username;
    } catch {
        // Run as a user the system has no entry for.
        return "Person";
    }
}

function base64(bytes: Uint8Array): string {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
}
