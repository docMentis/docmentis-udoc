/**
 * A stand-in for the document server, and for the engine beside it: sessions
 * that open any bytes as text, whose one edit appends to it, so a test says
 * what the server does with a document without a document engine to start.
 */

import process from "node:process";

import { ToolError, UDocError } from "@docmentis/udoc-node";
import type { UDocNode, UDocSession, UDocType } from "@docmentis/udoc-node";

import type { ServerOfDocuments } from "../src/server/documents.ts";

/** The password a file whose text starts with `locked` opens with. */
export const PASSWORD = "secret";

/** What a stand-in session was asked, for a test to look at. */
export interface StandIn {
    readonly session: UDocSession;
    /** The context of each tool call. */
    readonly contexts: {
        fileName?: string;
        agentName?: string;
        readFile?: (path: string) => Promise<Uint8Array>;
    }[];
    /** The options of each save. */
    readonly saves: unknown[];
    /** The options of each PDF. */
    readonly exports: unknown[];
    /** Takes in an edit of someone else's, as a merge does, which no answer of a tool's tells of. */
    merge(text: string): void;
    /** What each edit of it appended, in order. */
    edits(): readonly string[];
    /** Ends the session as a crash of its engine does. */
    crash(message: string): void;
}

/** What a server keeps of a document: its file, the edits made since, and which of those are the person's that nobody has taken in. */
interface Package {
    readonly bytes: Uint8Array;
    readonly log: string[];
    waiting: number;
    edits: number;
    /** Kept by a release whose packages this one doesn't open. */
    foreign?: boolean;
}

/** What servers keep of their documents, for one to have those of another that has ended. */
export type Packages = Map<string, Package>;

/** What the stand-in documents are kept in and opened with, and where the person edits them too. */
export interface StandInServer {
    readonly server: ServerOfDocuments;
    /** Opens a file where the server has no session on it. */
    readonly engine: () => Promise<Pick<UDocNode, "open">>;
    /** The server's sessions, and then the engine's, each in the order they were opened. */
    readonly sessions: StandIn[];
    readonly files: StandIn[];
    /** The options of each import. */
    readonly imports: unknown[];
    /** The person appends `text` to the document `from` is a session on. */
    edit(from: StandIn, text: string): void;
    /** The person's editor joins the document `from` is a session on, which sends on what it has: nothing new. */
    join(from: StandIn): void;
    /** What was asked of the server for the person's sake, in order, and each document deleted. */
    readonly asked: ("address" | "sync" | "send" | "delete")[];
    /** Makes the next of what's asked of it fail. */
    failing: boolean;
}

/** How many documents every server here has imported. */
let count = 0;

const tool = (name: string, readOnly: boolean) => ({
    name,
    description: `${name}, described.`,
    inputSchema: { type: "object", properties: { text: { type: "string" } } },
    outputSchema: { type: "object" },
    readOnly,
});

/** A server of stand-ins, whose documents are all of `docType`, kept in `kept`. */
export function standInServer(
    docType: UDocType = "wordprocessing",
    features = ["editing", "collaboration"],
    kept: Packages = new Map(),
): StandInServer {
    const open = (into: StandIn[], bytes: Uint8Array, log?: readonly string[]): UDocSession => {
        const packaged = log !== undefined;
        let text = new TextDecoder().decode(bytes);
        let locked = !packaged && text.startsWith("locked");
        let edits = 0;
        /** What each edit appended, for a patch to carry. */
        const appended: string[] = [];
        let end!: (error: UDocError) => void;
        const closed = new Promise<UDocError>((resolve) => (end = resolve));
        const edit = (added: string) => {
            text += added;
            appended.push(added);
            edits++;
        };
        const standIn: Omit<StandIn, "session" | "edits"> = {
            contexts: [],
            saves: [],
            exports: [],
            merge: edit,
            crash: (message) => end(new UDocError("crashed", message)),
        };
        const session = {
            closed,
            docType,
            entitlements: { features },
            sourceFormat: "docx",
            get needsPassword() {
                return locked;
            },
            authenticate: async (password: string) => !(locked = password !== PASSWORD),
            listTools: async () => [
                tool("get_editor_state", true),
                tool("read_text", true),
                tool("render_pages", true),
                tool("insert_text", false),
                tool("copy_of", false),
            ],
            callTool: async (name: string, input: { text?: unknown }, context: StandIn["contexts"][number] = {}) => {
                standIn.contexts.push(context);
                const version = () => String(edits);
                switch (name) {
                    case "insert_text":
                        if (typeof input.text !== "string")
                            throw new UDocError("invalidRequest", "text: expected string");
                        if (input.text === "stale") throw new ToolError("stale", "The text has changed.");
                        edit(input.text);
                        return { at: { page: 1 }, version: version() };
                    case "read_text":
                        return { text, source: "udoc:text?page=1", version: version() };
                    case "render_pages":
                        return { image: { type: "image", mimeType: "image/png", data: "AAA" }, version: version() };
                    default:
                        return { version: version() };
                }
            },
            saveToBytes: async (options: unknown) => {
                standIn.saves.push(options);
                return new TextEncoder().encode(text);
            },
            exportToBytes: async (_format: string, options: unknown) => {
                standIn.exports.push(options);
                return new TextEncoder().encode(`pdf of ${text}`);
            },
            // Without a version, a package doesn't say which edits it holds, so no copy of it can follow the document.
            saveToPackage: async (options?: { version?: number }) =>
                new TextEncoder().encode(`${options?.version === undefined ? "flat " : ""}package of ${text}`),
            // A copy of it holds as many of its edits as its version vector says.
            patchSince: async (held: Uint8Array) =>
                new TextEncoder().encode(appended.slice(Number(new TextDecoder().decode(held))).join("")),
            opaquePartsSince: async () => new Uint8Array(),
            mergeOpaqueParts: async () => {},
            merge: async (patch: Uint8Array) => edit(new TextDecoder().decode(patch)),
            versionVector: async () => new TextEncoder().encode(String(edits)),
            pageCount: async () => 1,
            exportPageToBytes: async (index: number) => {
                if (index > 0) throw new UDocError("notFound", "the document has 1 page(s)");
                return new TextEncoder().encode(`page of ${text}`);
            },
            close: async () => end(new UDocError("invalidRequest", "the session is closed")),
        } as unknown as UDocSession;
        for (const added of log ?? []) edit(added);
        into.push(Object.assign(standIn, { session, edits: () => appended }));
        return session;
    };

    const document = (id: string) => {
        const found = kept.get(id) ?? passing.get(id);
        if (!found) throw new UDocError("notFound", `no document ${id}`);
        return found;
    };
    const ids = new Map<StandIn, string>();
    /** Those that go with this server. */
    const passing: Packages = new Map();
    const ask = (what: StandInServer["asked"][number]) => {
        standIn.asked.push(what);
        if (!standIn.failing) return;
        standIn.failing = false;
        throw new Error("no answer");
    };
    const standIn: StandInServer = {
        sessions: [],
        files: [],
        imports: [],
        asked: [],
        failing: false,
        edit: (from, text) => {
            const of = document(ids.get(from)!);
            of.log.push(text);
            of.waiting++;
            of.edits++;
        },
        join: (from) => void document(ids.get(from)!).edits++,
        engine: async () =>
            ({
                open: async (bytes: Uint8Array) => open(standIn.files, bytes),
            }) as unknown as Pick<UDocNode, "open">,
        server: {
            import: async (bytes, options) => {
                standIn.imports.push(options);
                const locked = new TextDecoder().decode(bytes).startsWith("locked");
                if (locked && options?.password !== PASSWORD) throw new UDocError("passwordRequired", "no password");
                const id = `${process.pid}-${++count}`;
                const into = options?.password === undefined ? kept : passing;
                into.set(id, { bytes, log: [], waiting: 0, edits: 0 });
                return id;
            },
            open: async (id) => {
                const of = document(id);
                if (of.foreign) throw new UDocError("unsupported", "this package is of another version");
                const session = open(standIn.sessions, of.bytes, of.log);
                of.waiting = 0;
                ids.set(standIn.sessions.at(-1)!, id);
                return session;
            },
            address: async (id) => {
                ask("address");
                return {
                    package: `http://127.0.0.1:1/secret/documents/${id}/package`,
                    collaboration: `http://127.0.0.1:1/secret/documents/${id}/collaboration`,
                    engine: "http://127.0.0.1:1/secret/engine/",
                };
            },
            sync: async (session, id, { receive = true } = {}) => {
                ask(receive ? "sync" : "send");
                const from = standIn.sessions.find((each) => each.session === session)!;
                const of = document(id);
                // Those of the session's own that aren't kept go ahead of the person's it hasn't got.
                const theirs = of.log.slice(of.log.length - of.waiting);
                const own = from.edits().slice(of.log.length - of.waiting);
                if (own.length > 0) {
                    of.log.splice(of.log.length - of.waiting, 0, ...own);
                    of.edits++;
                }
                if (!receive) return false;
                for (const text of theirs) from.merge(text);
                of.waiting = 0;
                return theirs.length > 0;
            },
            delete: async (id) => {
                ask("delete");
                document(id);
                (passing.has(id) ? passing : kept).delete(id);
            },
            lasts: (id) => !passing.has(id),
            edits: (id) => document(id).edits,
            remove: (id) => void kept.delete(id),
        },
    };
    return standIn;
}
