// The documents an agent has open, each a session of its own on a thread of
// its own, named by a handle.
//
// A file opened is imported to the udoc-server here, and the session opens the
// package it keeps, as the person's editor does (document-server.ts).
//
// MCP has no session a server may keep a "current document" in: since its
// 2026-07-28 revision, what spans calls is named by a handle the client
// passes in each. So opening a document gives one, and everything else takes
// it. A document the person has been shown outlasts this process, handle and
// all, until its file has everything that's in it (kept-documents.ts).
//
// An agent works on a person's files here, with no one to ask "replace it?".
// So a save or an export never replaces a file it wasn't told to, a save back
// notices a file someone else changed since, and a close says what it would
// lose.

import { randomBytes } from "node:crypto";
import { chmod, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import process from "node:process";

import { ToolError, UDocError } from "@docmentis/udoc-node";
import type { ExportOptions, FileFormat, UDocNode, UDocSession, UDocType } from "@docmentis/udoc-node";
import { savedFormat, signaturelessFormat } from "@docmentis/udoc-node/internal";

import type { DocumentAddress, DocumentServer } from "./document-server.ts";
import type { KeptDocument, KeptDocuments } from "./kept-documents.ts";
import { placeOf } from "./place.ts";
import type { Place } from "./place.ts";

/** A tool of a document's, as its session lists it. */
export type DocumentTool = Awaited<ReturnType<UDocSession["listTools"]>>[number];

/** A document the agent has open, as it's told of it. */
export interface DocumentInfo {
    /** The handle every other tool takes. */
    readonly document: string;
    /** Its file: absent for a new one not saved yet. */
    readonly path?: string;
    readonly docType: UDocType;
    /** Whether it has edits its file doesn't. */
    readonly unsavedChanges: boolean;
    /** The person has edited it since the agent last read it. */
    readonly personEdited?: true;
    /** It has been opened again since the agent last worked on it, as this started afresh. */
    readonly reopened?: true;
}

/** A document that's kept, and isn't open here, as the agent is told of it. */
export interface OtherDocument extends Pick<DocumentInfo, "document" | "path"> {
    readonly docType: UDocType;
}

/** What {@link Documents.open} gives. */
export interface Opened extends DocumentInfo {
    /** Its file was open here already, and this is that document, edits and all. */
    readonly alreadyOpen?: true;
    /** Its file has changed since it was opened, which an open one with edits of its own doesn't show. */
    readonly fileChangedSince?: true;
}

/** What a file may need to open. */
interface OpenOptions {
    readonly password?: string;
    readonly delimiter?: string;
}

/** The formats {@link Documents.create} makes a document in, and the doc type of each. */
export const BLANK_FORMATS = ["docx", "pptx", "xlsx"] as const;
export type BlankFormat = (typeof BLANK_FORMATS)[number];

/** The file a document was opened from or last saved to. */
interface DocumentFile {
    /** Where it is, as the agent is told. */
    readonly path: string;
    /** Where it really is, past any symbolic link. */
    readonly real: string;
    /** What the file was then, to tell whether someone has changed it since. */
    readonly stamp: string;
}

/**
 * What {@link Documents.call} gives: the tool's output, whether the person has
 * edited since the agent last read, and whether the document has been opened
 * again since.
 */
export interface Called {
    readonly output: unknown;
    readonly personEdited: boolean;
    readonly reopened: boolean;
}

/** A file that needs a password, and the one that opens it. */
interface ProtectedFile {
    readonly bytes: Uint8Array;
    readonly password: string;
}

interface OpenDocument {
    readonly handle: string;
    /** What the document server knows it by. */
    readonly id: string;
    readonly session: UDocSession;
    readonly docType: UDocType;
    readonly tools: ReadonlyMap<string, DocumentTool>;
    file?: DocumentFile;
    /** The state of the document the last call answered with, the token udoc-tools gives. */
    version?: string;
    /** The state its file holds. */
    savedVersion?: string;
    /** The file it was opened from, where that needs a password, which its saves keep. */
    readonly protectedFile?: ProtectedFile;
    /** Where the person's editor joins it, once a view has asked for that. */
    shared?: Promise<DocumentAddress | undefined>;
    /** Whether the session has taken in edits of the person's that the agent hasn't been told of. */
    personEdited: boolean;
    /** Whether it has been opened again, which the agent hasn't been told. */
    reopened: boolean;
    /** The number of its latest view: none where nobody has been shown it. */
    view?: number;
    /** How often its edits had been kept (document-server.ts) when its file last had them all, for all that was known. */
    savedEdits: number;
    /** How many times it has been edited, or its file become another: what a view of it follows. */
    change: number;
    /** The {@link change} it was opened at: a view that names an earlier one is from before that. */
    readonly first: number;
    /** Where the last edit of it was made, where the edit says, or where the agent has since pointed the person. */
    place?: Place;
    /** The {@link change} at which the agent pointed there, until it edits elsewhere. */
    pointed?: number;
}

/** The document a file opened as, and how. */
interface OpenedFile extends Pick<Opened, "alreadyOpen" | "fileChangedSince"> {
    readonly document: OpenDocument;
}

/** A document, as a view of it finds it. */
export type DocumentState =
    | {
          status: "open";
          session: UDocSession;
          docType: UDocType;
          name: string;
          change: number;
          first: number;
          place?: Place;
          pointed?: number;
      }
    /** Closed, its last file there to be read yet, where it had one. */
    | { status: "closed"; path?: string; name: string; change: number }
    /** Crashed, or never known here. */
    | { status: "gone" };

/** The format a document of each doc type saves in, where its own doesn't save. */
const USUAL_FORMAT: Readonly<Partial<Record<UDocType, FileFormat>>> = {
    presentation: "pptx",
    wordprocessing: "docx",
    spreadsheet: "xlsx",
    portable: "pdf",
};

/** How many of the documents that are kept the agent is told of. */
const OTHERS = 20;

/** What a document with no file yet is called, by its doc type. */
const NEW_NAME: Readonly<Partial<Record<UDocType, string>>> = {
    presentation: "New presentation",
    spreadsheet: "New workbook",
};

/** What a document is opened as, beside what's in it. */
interface OpenedAs {
    readonly file?: DocumentFile;
    readonly protectedFile?: ProtectedFile;
    /** What it was known by before, where it's opened again, and what it was then. */
    readonly again?: Pick<OpenDocument, "handle" | "view">;
    /** The state of it its file holds, where that isn't the one it opens in. */
    readonly savedVersion?: string;
}

/** What {@link Documents} asks of the document server. */
export type ServerOfDocuments = Pick<
    DocumentServer,
    "import" | "open" | "sync" | "delete" | "address" | "lasts" | "edits" | "remove"
>;

export class Documents {
    readonly #server: ServerOfDocuments;
    readonly #engine: () => Promise<Pick<UDocNode, "open">>;
    readonly #kept: KeptDocuments | undefined;
    readonly #open = new Map<string, OpenDocument>();
    /** The documents whose engine crashed, by handle, for the next call on one to say so. */
    readonly #crashed = new Map<string, string>();
    /** The documents closed, by handle, for a view that still shows one. */
    readonly #closed = new Map<string, Extract<DocumentState, { status: "closed" }>>();
    readonly #listeners = new Set<(handle: string) => void>();
    /** The files being opened, by where they really are, for a file opened twice at once to be one document. */
    readonly #opening = new Map<string, Promise<unknown>>();

    /**
     * `server` keeps the documents, and opens them. `engine` opens the files it
     * has no session on: one that needs a password, to save over, and a udoc
     * package. `kept` is where those the person has been shown are kept past
     * the end of this process: without it, they go with it.
     */
    constructor(server: ServerOfDocuments, engine: () => Promise<Pick<UDocNode, "open">>, kept?: KeptDocuments) {
        this.#server = server;
        this.#engine = engine;
        this.#kept = kept;
    }

    /** Open the file at `path`: the document already open from it, if there is one. */
    async open(path: string, options: OpenOptions = {}): Promise<Opened> {
        const { document, ...how } = await this.#openFile(path, options);
        return { ...(how.alreadyOpen ? this.#told(document) : infoOf(document)), ...how };
    }

    /**
     * Open the file at `path` for the person, as {@link open} does for the
     * agent, which is still to be told of any edits of theirs: gives its handle.
     */
    async openShown(path: string): Promise<string> {
        const { document } = await this.#openFile(path);
        this.shown(document.handle);
        return document.handle;
    }

    /**
     * Open the document `handle` named before again, under the same handle: as
     * it was left, where its package is kept, or with `file`, from its file.
     * Gives the handle it's open under, which is another where its file is open
     * already as that; or nothing, where nothing is kept of it to open. It's
     * for no one else to have open meanwhile (whereabouts.ts).
     */
    async openAgain(handle: string, file: boolean): Promise<string | undefined> {
        const kept = await this.#kept?.of(handle);
        if (!kept) return undefined;
        const again = { handle, ...(kept.view !== undefined ? { view: kept.view } : {}) };
        if (kept.id !== undefined) {
            const { id, savedVersion } = kept;
            try {
                const document = await this.#openKept(id, {
                    again,
                    ...(kept.file ? { file: kept.file } : {}),
                    // With no file, it has nothing saved, whatever it opens as.
                    savedVersion: savedVersion ?? "",
                });
                const now = kept.file && !hasUnsavedChanges(document) ? await fileAt(kept.file.path) : undefined;
                if (!now || now.stamp === kept.file!.stamp) return handle;
                // Nothing of its own to lose, and out of date.
                await this.#end(document);
            } catch (error) {
                // What's left is its file.
                if (!(error instanceof UDocError && error.code === "notFound")) throw error;
            }
        }
        if (!file) return undefined;
        if (!kept.file) throw new ToolError("never_saved", "This document was never saved to a file.");
        return (await this.#openFile(kept.file.path, {}, again)).document.handle;
    }

    /** Whether {@link openAgain} has anything to open. */
    async isKept(handle: string, file: boolean): Promise<boolean> {
        const kept = await this.#kept?.of(handle);
        return kept !== undefined && (file || kept.id !== undefined);
    }

    /**
     * The document kept from the file at `path`, which may have edits that were
     * never saved, and whether the file is still as it was then.
     */
    async keptFrom(path: string): Promise<{ document: string; current: boolean } | undefined> {
        const file = await fileAt(absolutePath(path));
        if (!file) return undefined;
        const shown = (await this.#kept?.shown()) ?? [];
        const [document, kept] = shown.find(([, { file: from }]) => from?.real === file.real) ?? [];
        if (document === undefined || this.isOpen(document)) return undefined;
        return { document, current: kept!.file!.stamp === file.stamp };
    }

    /** The documents the person has been shown that are kept, and aren't open here, the last of them first. */
    async others(): Promise<OtherDocument[]> {
        const shown = (await this.#kept?.shown()) ?? [];
        return shown
            .filter(([document]) => !this.isOpen(document))
            .slice(0, OTHERS)
            .map(([document, { file, docType }]) => ({ document, ...(file ? { path: file.path } : {}), docType }));
    }

    isOpen(handle: string): boolean {
        return this.#open.has(handle);
    }

    /** Whether a document is open from the file at `path`. */
    async hasFile(path: string): Promise<boolean> {
        const file = await fileAt(absolutePath(path));
        return file !== undefined && this.#from(file) !== undefined;
    }

    #from(file: DocumentFile): OpenDocument | undefined {
        return [...this.#open.values()].find((document) => document.file?.real === file.real);
    }

    async #openFile(path: string, options: OpenOptions = {}, again?: OpenedAs["again"]): Promise<OpenedFile> {
        const absolute = absolutePath(path);
        const file = await fileAt(absolute);
        if (!file) throw new ToolError("no_file", `There is no file at ${absolute}.`);
        const { real } = file;
        while (this.#opening.has(real)) await this.#opening.get(real)!.catch(() => {});
        const opening = this.#openAt(absolute, file, options, again);
        this.#opening.set(real, opening);
        try {
            return await opening;
        } finally {
            this.#opening.delete(real);
        }
    }

    async #openAt(
        absolute: string,
        file: DocumentFile,
        { password, delimiter }: OpenOptions,
        again?: OpenedAs["again"],
    ): Promise<OpenedFile> {
        const existing = this.#from(file);
        if (existing) {
            await this.#receive(existing);
            const changed = existing.file!.stamp !== file.stamp;
            if (!changed || hasUnsavedChanges(existing)) {
                return { document: existing, alreadyOpen: true, ...(changed ? { fileChangedSince: true } : {}) };
            }
            // Nothing of its own to lose, and out of date: open it afresh.
            await this.#end(existing);
        }
        const read = await fileIo(readFile(file.real));
        const packaged = extname(absolute).toLowerCase() === ".udoc";
        const { bytes, format } = packaged
            ? await this.#unpacked(read)
            : { bytes: read, format: signaturelessFormat(absolute) };
        const id = await this.#server
            .import(bytes, {
                ...(format !== undefined ? { format } : {}),
                ...(delimiter !== undefined ? { delimiter } : {}),
                ...(password !== undefined ? { password } : {}),
            })
            .catch((error: unknown) => {
                if (!(error instanceof UDocError && error.code === "passwordRequired")) throw error;
                throw new ToolError(
                    "password",
                    password === undefined
                        ? "This document needs a password: ask the person for it, and give `password`."
                        : "That password doesn't open this document.",
                );
            });
        const protectedFile = password !== undefined ? { bytes, password } : undefined;
        return {
            document: await this.#add(id, {
                file,
                ...(protectedFile ? { protectedFile } : {}),
                ...(again ? { again } : {}),
            }),
        };
    }

    /** Open a new, blank document, which has no file until it's saved to one. */
    async create(format: BlankFormat): Promise<DocumentInfo> {
        const bytes = await readFile(new URL(`../../assets/blank.${format}`, import.meta.url));
        return infoOf(await this.#add(await this.#server.import(bytes)));
    }

    /**
     * The documents open, in the order they were opened. The one way back to a
     * new document whose handle the agent has lost: one with a file, it can
     * open again.
     */
    async list(): Promise<DocumentInfo[]> {
        const documents = [...this.#open.values()];
        await Promise.all(documents.map((document) => this.#receive(document)));
        return documents.map((document) => this.#told(document));
    }

    /** The document `handle` names, as the agent is told of it. */
    async info(handle: string): Promise<DocumentInfo> {
        const document = this.#get(handle);
        await this.#receive(document);
        return this.#told(document);
    }

    /**
     * Where the person's editor can join the document `handle` names, with
     * every edit of the agent's so far in it: nothing where it can't be shared.
     */
    async share(handle: string): Promise<DocumentAddress | undefined> {
        const document = this.#open.get(handle);
        // One of a type with no tools to edit it, such as a picture, is one to look at.
        if (!document?.tools.has("get_editor_state")) return undefined;
        if (!document.shared) return (document.shared = this.#shared(document));
        const address = await document.shared;
        if (address) await this.#server.sync(document.session, document.id, { receive: false });
        return address;
    }

    /** The document `handle` names, for a view of it. */
    state(handle: string): DocumentState {
        const document = this.#open.get(handle);
        if (!document) return this.#closed.get(handle) ?? { status: "gone" };
        const { session, docType, change, first, place, pointed } = document;
        return {
            status: "open",
            session,
            docType,
            name: nameOf(document),
            change,
            first,
            ...(place ? { place } : {}),
            ...(pointed !== undefined ? { pointed } : {}),
        };
    }

    /** Whether the document `handle` names has edits its file doesn't, as far as the agent's session holds them. */
    unsaved(handle: string): boolean {
        const document = this.#open.get(handle);
        return document !== undefined && hasUnsavedChanges(document);
    }

    /**
     * Take in that the person has been shown the document, in view `view` of it
     * where it's numbered: so it's kept from here on, with every edit.
     */
    shown(handle: string, view = 0): void {
        const document = this.#get(handle);
        const before = document.view;
        document.view = Math.max(view, before ?? 0);
        if (document.view === before) return;
        this.#keep(document);
        // What the agent did before anyone looked.
        if (before === undefined && document.change > document.first) void this.#sendOn(document);
    }

    /** The number of the latest view of the document `handle` names: none where it isn't open, or nobody was shown it. */
    viewOf(handle: string): number | undefined {
        return this.#open.get(handle)?.view;
    }

    /** Have the views of the document `handle` names go to `place`, wherever the person is in them. */
    point(handle: string, place: Place): void {
        const document = this.#get(handle);
        document.place = place;
        document.pointed = document.change + 1;
        this.#change(document);
    }

    /** Hear of each document edited, saved as another file, closed or lost, by its handle; returns the end of it. */
    onChange(listener: (handle: string) => void): () => void {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    }

    /** The tools of the document `handle` names. */
    tools(handle: string): ReadonlyMap<string, DocumentTool> {
        return this.#get(handle).tools;
    }

    /**
     * Run the document's tool `name` with `input`, for an agent called
     * `agentName`. With `reading`, only a tool that only reads runs.
     *
     * The person's edits are taken in before a read, and never before an edit:
     * an edit is made on the document as the agent last read it, where the
     * positions it was given still stand, and the two merge.
     */
    async call(
        handle: string,
        name: string,
        input: unknown,
        { agentName, reading }: { agentName?: string; reading: boolean },
    ): Promise<Called> {
        const document = this.#get(handle);
        const tool = this.tool(handle, name);
        if (reading && !tool.readOnly) {
            throw new ToolError("edits", `\`${name}\` edits the document: call it with edit_document.`);
        }
        if (tool.readOnly) await this.#receive(document);
        else if (document.reopened) {
            document.reopened = document.personEdited = false;
            throw new ToolError(
                "reopened",
                "Nothing was changed: this document has been opened again since you last worked on it, as it was left, " +
                    "and what you read then may have moved or gone. Read the part you mean to edit again, then call this.",
            );
        } else if (document.personEdited) {
            // Taken in as it was saved, say, so what the agent read has moved.
            document.personEdited = false;
            throw new ToolError(
                "person_edited",
                "Nothing was changed: the person has edited this document since you last read it, so what you read " +
                    "may have moved or gone. Read the part you mean to edit again, then call this.",
            );
        }
        let output: unknown;
        try {
            output = await document.session.callTool(name, input, {
                ...(document.file ? { fileName: basename(document.file.path) } : {}),
                ...(agentName !== undefined ? { agentName } : {}),
                // What a tool puts in from a file, such as a picture, by a path as open_document takes one.
                readFile: async (path) => readFile(absolutePath(path)),
            });
        } catch (error) {
            // An edit made whose answer then failed, its layout not settled in
            // time, say, is there for a view to show.
            if (!tool.readOnly && (await this.#refresh(document).catch(() => false))) await this.#send(document);
            // Input the tool's schema rejects: the agent guessed at it. The
            // schema goes with the refusal, so the next call can be right.
            if (error instanceof UDocError && error.code === "invalidRequest") {
                throw new ToolError(
                    "invalid_input",
                    `${error.message}\n\nThe input \`${name}\` takes: ${JSON.stringify(tool.inputSchema)}`,
                );
            }
            throw error;
        }
        const version = versionOf(output);
        if (version !== undefined) document.version = version;
        if (!tool.readOnly) {
            const place = placeOf(document.docType, input, output);
            if (place) {
                document.place = place;
                delete document.pointed;
            }
            await this.#send(document);
        }
        const { personEdited, reopened } = document;
        document.personEdited = document.reopened = false;
        return { output, personEdited: personEdited && !reopened, reopened };
    }

    /** The tool `name` of the document `handle` names. */
    tool(handle: string, name: string): DocumentTool {
        const { tools } = this.#get(handle);
        const tool = tools.get(name);
        if (tool) return tool;
        const offered = tools.size === 0 ? "It has none." : `Its tools: ${[...tools.keys()].join(", ")}.`;
        throw new ToolError("no_tool", `There is no tool \`${name}\` for this document. ${offered}`);
    }

    /**
     * Save the document to `path`, whose extension names the format, and which
     * is its file from then on, or back to its own file. Refuses, unless told
     * to `overwrite`, another file that's there already, and its own where
     * that has changed since it was read.
     */
    async save(handle: string, path?: string, overwrite = false): Promise<DocumentInfo> {
        return this.#told(await this.#save(handle, path, overwrite));
    }

    /**
     * Save the document to its file for the person, who sees it, and answer
     * with which edits that saved, as a version vector.
     */
    async saveShown(handle: string, overwrite = false): Promise<Uint8Array> {
        const { session } = await this.#save(handle, undefined, overwrite);
        return session.versionVector();
    }

    async #save(handle: string, path: string | undefined, overwrite: boolean): Promise<OpenDocument> {
        const document = this.#get(handle);
        await this.#receive(document);
        const { docType } = document;
        const absolute = path === undefined ? document.file?.path : absolutePath(path);
        if (absolute === undefined) {
            throw new ToolError("no_path", "This document is new and has no file yet: give `path`, where to save it.");
        }
        const format = savedFormat(absolute);
        if (format === undefined || format === "udoc") {
            const usual = USUAL_FORMAT[docType];
            throw new ToolError(
                "unsaveable_format",
                `A document can't be saved as ${extname(absolute) || "a file with no extension"}. Give a \`path\`` +
                    `${usual ? ` ending in .${usual}` : " ending in the format to save it in"}.`,
            );
        }
        if (format === "pdf" && docType !== "portable") {
            throw new ToolError("unsaveable_format", "A PDF of this document is an export: use export_document.");
        }
        const there = await fileAt(absolute);
        const own = there !== undefined && there.real === document.file?.real;
        if (there && !overwrite) {
            if (!own) throw fileExists(absolute);
            if (there.stamp !== document.file!.stamp) {
                throw new ToolError(
                    "file_changed",
                    `${absolute} has changed since it was opened here, and saving would lose that change. Ask the ` +
                        "person whether to: then save with `overwrite`, or to another `path`.",
                );
            }
        }
        const edits = this.#server.edits(document.id);
        const { bytes, version } = await this.#savedAs(document, format);
        await write(absolute, bytes);
        document.file = (await fileAt(absolute))!;
        if (version !== undefined) document.savedVersion = version;
        document.savedEdits = edits;
        this.#keep(document);
        this.#change(document);
        return document;
    }

    /** The document as a file of `format`, and the state of it that holds. */
    async #savedAs(
        document: OpenDocument,
        format: FileFormat,
    ): Promise<{ bytes: Uint8Array; version: string | undefined }> {
        const { session, protectedFile } = document;
        // Only the format it came from saves over the original; any other is rewritten.
        const options = { format, ...(format === session.sourceFormat ? {} : { strategy: "rewrite" as const }) };
        if (!protectedFile) {
            const bytes = await session.saveToBytes(options);
            // The session answers in order, so this is the state just saved, whatever edits follow.
            return { bytes, version: document.version };
        }
        // The package holds the document without its password. So it's the file, which has it, that's saved, with
        // every edit since: the ids an import mints are the same each time, so the edits are to the same document.
        const saved = await (await this.#engine()).open(protectedFile.bytes);
        try {
            if (saved.needsPassword) await saved.authenticate(protectedFile.password);
            const held = await saved.versionVector();
            const patch = await session.patchSince(held);
            const { version } = document;
            // Read after the patch, so they hold every one it names.
            await saved.mergeOpaqueParts(await session.opaquePartsSince(held));
            await saved.merge(patch);
            return { bytes: await saved.saveToBytes(options), version };
        } finally {
            await saved.close();
        }
    }

    /**
     * Write the document to `path` as it's laid out: all of it as a `.pdf`, or
     * what `sheets`, from 1, `view` and `paper` have an export print, or one
     * `page`, from 1, as a `.png`, at `scale` pixels to the point, or an `.svg`.
     * Refuses a file that's there already, unless told to `overwrite`.
     */
    async export(
        handle: string,
        path: string,
        {
            page,
            scale,
            overwrite = false,
            sheets,
            view,
            paper,
        }: { page?: number; scale?: number; overwrite?: boolean } & ExportOptions = {},
    ): Promise<{ path: string; bytes: number }> {
        const document = this.#get(handle);
        await this.#receive(document);
        const { session, file } = document;
        const absolute = absolutePath(path);
        const extension = extname(absolute).toLowerCase();
        if (extension !== ".pdf" && extension !== ".png" && extension !== ".svg") {
            throw new ToolError("unexportable_format", "Give a `path` ending in .pdf, .png or .svg.");
        }
        if (extension === ".pdf" ? page !== undefined : page === undefined) {
            throw new ToolError(
                "page",
                extension === ".pdf"
                    ? "A .pdf holds every page: leave `page` out."
                    : `A ${extension} holds one page: give \`page\`.`,
            );
        }
        if (extension !== ".pdf" && (sheets ?? view ?? paper) !== undefined) {
            throw new ToolError(
                "print_options",
                `\`sheets\`, \`view\` and \`paper\` are for a .pdf: a ${extension} holds a page as the document opens.`,
            );
        }
        const there = await fileAt(absolute);
        if (there && there.real === file?.real) {
            throw new ToolError("own_file", `${absolute} is the document's own file: export it to another.`);
        }
        if (there && !overwrite) throw fileExists(absolute);
        const bytes =
            page === undefined
                ? await session.exportToBytes("pdf", { sheets: sheets?.map((sheet) => sheet - 1), view, paper })
                : await session
                      .exportPageToBytes(page - 1, extension === ".svg" ? "svg" : { png: { scale: scale ?? 2 } })
                      .catch((error: unknown) => {
                          throw error instanceof UDocError && error.code === "notFound"
                              ? new ToolError("no_page", `There is no page ${page}: ${error.message}.`)
                              : error;
                      });
        await write(absolute, bytes);
        return { path: absolute, bytes: bytes.length };
    }

    /** Close the document. Refuses one with edits its file doesn't have, unless told to `discard` them. */
    async close(handle: string, discard = false): Promise<void> {
        const document = this.#get(handle);
        await this.#receive(document);
        if (!discard && hasUnsavedChanges(document)) {
            throw new ToolError(
                "unsaved_changes",
                `This document has edits that aren't saved${document.personEdited ? ", the person's among them" : ""}: ` +
                    "save it with save_document, or close it with `discard` to lose them.",
            );
        }
        await this.#end(document);
    }

    #get(handle: string): OpenDocument {
        const document = this.#open.get(handle);
        if (document) return document;
        const crashed = this.#crashed.get(handle);
        throw new ToolError(
            "no_document",
            crashed !== undefined
                ? `The document's engine crashed, and its edits since it was last saved are lost: ${crashed}. Open it again.`
                : `No document \`${handle}\` is open: it was closed, or the server has started again since. Open it ` +
                      "with open_document. list_documents gives those that are open.",
        );
    }

    /** Take in what the person has edited, and send on what the agent has, where the document is shared. */
    async #receive(document: OpenDocument): Promise<void> {
        if (!(await document.shared)) return;
        const edits = this.#server.edits(document.id);
        if ((await this.#server.sync(document.session, document.id)) && (await this.#refresh(document))) {
            document.personEdited = true;
        }
        // An editor that joins sends on what it has, which may be nothing new.
        if (!hasUnsavedChanges(document)) document.savedEdits = edits;
    }

    /** Send the agent's edit on to the person's editor, and tell the views of it. */
    async #send(document: OpenDocument): Promise<void> {
        if (document.view !== undefined || (await document.shared)) await this.#sendOn(document);
        this.#change(document);
    }

    /** Have the document server keep what the agent has edited, which sends it on to the person's editor too. */
    async #sendOn(document: OpenDocument): Promise<void> {
        try {
            await this.#server.sync(document.session, document.id, { receive: false });
        } catch (error) {
            // The edit is made, which a failure would deny: it goes with the next.
            console.error("[udoc-mcp] an edit hasn't reached the person's view:", error);
        }
    }

    /** Ask the document for its state, for what moved it on with no answer that says so; answers whether it did move. */
    async #refresh(document: OpenDocument): Promise<boolean> {
        if (!document.tools.has("get_editor_state")) return true;
        const version = versionOf(await document.session.callTool("get_editor_state", {}));
        const moved = version !== document.version;
        if (version !== undefined) document.version = version;
        return moved;
    }

    /** The document as the agent is told of it, which tells it of the person's edits, and that it was opened again. */
    #told(document: OpenDocument): DocumentInfo {
        const { personEdited, reopened } = document;
        document.personEdited = document.reopened = false;
        return {
            ...infoOf(document),
            ...(reopened ? { reopened } : personEdited ? { personEdited } : {}),
        };
    }

    async #shared({ id, session }: OpenDocument): Promise<DocumentAddress | undefined> {
        try {
            const address = await this.#server.address(id);
            if (address) await this.#server.sync(session, id, { receive: false });
            return address;
        } catch (error) {
            // The person watches, then, and can't edit.
            console.error("[udoc-mcp] a document can't be shared:", error);
            return undefined;
        }
    }

    /**
     * The document of the udoc package `bytes`, as a file of its own format,
     * which is what the server imports.
     */
    async #unpacked(bytes: Uint8Array): Promise<{ bytes: Uint8Array; format: FileFormat }> {
        const session = await (await this.#engine()).open(bytes);
        try {
            const own = session.sourceFormat;
            const saves = own !== undefined && savedFormat(`document.${own}`) === own;
            const format = saves ? own : USUAL_FORMAT[session.docType!];
            if (!format) throw new UDocError("unsupported", "this udoc package holds no document that saves as a file");
            // A package holds none of the bytes a PDF's signatures sign, and stays
            // as it is, so the file made of it here is without them.
            const options = { format, strategy: "rewrite", breakSignatures: true } as const;
            return { bytes: await session.saveToBytes(options), format };
        } finally {
            await session.close();
        }
    }

    /** Open the document just imported as `id`, or else have the server keep it no more. */
    async #add(id: string, as: OpenedAs = {}): Promise<OpenDocument> {
        try {
            return await this.#openKept(id, as);
        } catch (error) {
            await this.#forget(id);
            throw error;
        }
    }

    /** Open the document the server keeps as `id`. */
    async #openKept(id: string, as: OpenedAs): Promise<OpenDocument> {
        const session = await this.#server.open(id);
        try {
            return await this.#opened(id, session, as);
        } catch (error) {
            await session.close();
            throw error;
        }
    }

    async #opened(id: string, session: UDocSession, { again, savedVersion, ...from }: OpenedAs): Promise<OpenDocument> {
        const docType = session.docType!;
        const tools = new Map((await session.listTools()).map((tool) => [tool.name, tool]));
        // What it opened as, which any edit moves on from.
        const version = tools.has("get_editor_state")
            ? versionOf(await session.callTool("get_editor_state", {}))
            : undefined;
        // Past every change of it before: none is made in under a millisecond.
        const first = again ? Date.now() : 0;
        const document: OpenDocument = {
            handle: again?.handle ?? `doc_${randomBytes(5).toString("hex")}`,
            id,
            session,
            docType,
            tools,
            change: first,
            first,
            personEdited: false,
            reopened: again !== undefined,
            savedEdits: this.#server.edits(id),
            ...(again?.view !== undefined ? { view: again.view } : {}),
            ...from,
            ...(version !== undefined ? { version, savedVersion: savedVersion ?? version } : {}),
        };
        const { handle } = document;
        this.#closed.delete(handle);
        this.#crashed.delete(handle);
        this.#open.set(handle, document);
        this.#keep(document);
        void session.closed.then((reason) => {
            // Closed here, it's gone already: otherwise its engine went on its own.
            if (this.#open.get(handle) !== document) return;
            this.#open.delete(handle);
            // With its package kept, it's there to open again.
            const lasts = this.#keptOf(document).id !== undefined && document.view !== undefined;
            if (!lasts) {
                this.#crashed.set(handle, reason.message);
                this.#keepFile(document);
                void this.#forget(id);
            }
            this.#tell(handle);
        });
        return document;
    }

    /** Keep what there is of the document for it to be opened again. */
    #keep(document: OpenDocument): void {
        this.#kept?.keep(document.handle, this.#keptOf(document));
    }

    /** Keep which file the document was of, for a view of it in an older chat to open that again, and no more. */
    #keepFile(document: OpenDocument): void {
        const { handle, view } = document;
        if (view !== undefined) this.#kept?.keep(handle, this.#keptOf(document, false));
        else this.#kept?.drop(handle);
    }

    /** What's kept of the document, without its package where that isn't to last. */
    #keptOf(
        { id, docType, file, savedVersion, view }: OpenDocument,
        lasts = this.#kept !== undefined && this.#server.lasts(id),
    ): KeptDocument {
        return {
            ...(lasts ? { id } : {}),
            docType,
            ...(file ? { file } : {}),
            // A new document's first state is no file's.
            ...(file && savedVersion !== undefined ? { savedVersion } : {}),
            ...(view !== undefined ? { view } : {}),
            pid: process.pid,
        };
    }

    /** Resolves once what the person has edited is taken in, for {@link leave} to know what each file lacks. */
    async settle(): Promise<void> {
        await Promise.allSettled([...this.#open.values()].map((document) => this.#receive(document)));
    }

    /**
     * Leave the documents as this process ends, at once: each that the person
     * was shown is kept as it is, where its file doesn't have all that's in it,
     * for all that's known here; and the others go.
     */
    leave(): void {
        for (const document of this.#open.values()) {
            const { handle, id, view, savedEdits } = document;
            const saved = !hasUnsavedChanges(document) && this.#server.edits(id) === savedEdits;
            const stays = view !== undefined && !saved;
            this.#kept?.end(
                handle,
                view !== undefined ? this.#keptOf(document, stays && this.#server.lasts(id)) : undefined,
            );
            if (!stays) this.#server.remove(id);
        }
    }

    /** Have the server keep the document `id` no more, which ends the person's editor's connection to it. */
    async #forget(id: string): Promise<void> {
        await this.#server.delete(id).catch((error: unknown) => console.error("[udoc-mcp]", error));
    }

    async #end(document: OpenDocument): Promise<void> {
        const { handle, file, change } = document;
        this.#open.delete(handle);
        this.#closed.set(handle, {
            status: "closed",
            ...(file ? { path: file.path } : {}),
            name: nameOf(document),
            change,
        });
        this.#tell(handle);
        this.#keepFile(document);
        await this.#forget(document.id);
        await document.session.close();
    }

    #change(document: OpenDocument): void {
        document.change++;
        this.#tell(document.handle);
    }

    #tell(handle: string): void {
        for (const listener of [...this.#listeners]) listener(handle);
    }
}

/** What the person knows the document by: its file's name, or that it's new. */
function nameOf({ file, docType }: OpenDocument): string {
    return file ? basename(file.path) : (NEW_NAME[docType] ?? "New document");
}

function infoOf(document: OpenDocument): DocumentInfo {
    return {
        document: document.handle,
        ...(document.file ? { path: document.file.path } : {}),
        docType: document.docType,
        unsavedChanges: hasUnsavedChanges(document),
    };
}

function hasUnsavedChanges({ version, savedVersion }: OpenDocument): boolean {
    return version !== savedVersion;
}

/** The state of the document a tool's answer reflects, which every one carries. */
function versionOf(output: unknown): string | undefined {
    const { version } = output as { version?: unknown };
    return typeof version === "string" ? version : undefined;
}

/** `path` from the server's working directory, `~` the person's home. */
function absolutePath(path: string): string {
    return path === "~" || path.startsWith("~/") ? join(homedir(), path.slice(1)) : resolve(path);
}

/** The file at `path`, `undefined` where there's none. */
async function fileAt(path: string): Promise<DocumentFile | undefined> {
    try {
        const real = await realpath(path);
        const { mtimeMs, size } = await stat(real);
        return { path, real, stamp: `${mtimeMs}:${size}` };
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
        throw ioError(error);
    }
}

function fileExists(path: string): ToolError {
    return new ToolError(
        "file_exists",
        `There is a file at ${path} already. Give another \`path\`, or \`overwrite\` to replace it, if the person ` +
            "wants it replaced.",
    );
}

/**
 * Write `bytes` to `path`, whole or not at all: to a file beside it that then
 * takes its place, so a write that fails halfway leaves the person's file as
 * it was. A file replaced keeps its permissions, and a link to it stays one.
 */
async function write(path: string, bytes: Uint8Array): Promise<void> {
    const replaced = await fileAt(path);
    const target = replaced?.real ?? path;
    const partial = join(dirname(target), `.${basename(target)}.${randomBytes(4).toString("hex")}.tmp`);
    try {
        await writeFile(partial, bytes, { flag: "wx" });
        if (replaced) await chmod(partial, (await stat(target)).mode);
        await rename(partial, target);
    } catch (error) {
        await rm(partial, { force: true });
        throw ioError(error);
    }
}

/** `done`, a file read: its failure is `io`. */
function fileIo<T>(done: Promise<T>): Promise<T> {
    return done.catch((error: unknown) => {
        throw ioError(error);
    });
}

function ioError(error: unknown): UDocError {
    return new UDocError("io", error instanceof Error ? error.message : String(error), undefined, { cause: error });
}
