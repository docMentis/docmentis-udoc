// The documents an agent has open, each a session of its own on a thread of
// its own, named by a handle.
//
// MCP has no session a server may keep a "current document" in: since its
// 2026-07-28 revision, what spans calls is named by a handle the client
// passes in each. So opening a document gives one, and everything else takes
// it.
//
// An agent works on a person's files here, with no one to ask "replace it?".
// So a save or an export never replaces a file it wasn't told to, a save back
// notices a file someone else changed since, and a close says what it would
// lose.

import { randomBytes } from "node:crypto";
import { chmod, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";

import { ToolError, UDocError } from "@docmentis/udoc-node";
import type { ExportOptions, UDocNode, UDocSession, UDocType } from "@docmentis/udoc-node";
import { savedFormat, signaturelessFormat } from "@docmentis/udoc-node/internal";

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
}

/** What {@link Documents.open} gives. */
export interface Opened extends DocumentInfo {
    /** Its file was open here already, and this is that document, edits and all. */
    readonly alreadyOpen?: true;
    /** Its file has changed since it was opened, which an open one with edits of its own doesn't show. */
    readonly fileChangedSince?: true;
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

interface OpenDocument {
    readonly handle: string;
    readonly session: UDocSession;
    readonly docType: UDocType;
    readonly tools: ReadonlyMap<string, DocumentTool>;
    file?: DocumentFile;
    /** The state of the document the last call answered with, the token udoc-tools gives. */
    version?: string;
    /** The state its file holds. */
    savedVersion?: string;
}

/** The extension a document of each doc type saves under, where its own format doesn't save. */
const USUAL_EXTENSION: Readonly<Partial<Record<UDocType, string>>> = {
    presentation: ".pptx",
    wordprocessing: ".docx",
    spreadsheet: ".xlsx",
    portable: ".pdf",
};

export class Documents {
    readonly #engine: () => Promise<Pick<UDocNode, "open">>;
    readonly #open = new Map<string, OpenDocument>();
    /** The documents whose engine crashed, by handle, for the next call on one to say so. */
    readonly #crashed = new Map<string, string>();

    /** `engine` gives the engine the documents open on, asked at each open. */
    constructor(engine: () => Promise<Pick<UDocNode, "open">>) {
        this.#engine = engine;
    }

    /** Open the file at `path`: the document already open from it, if there is one. */
    async open(path: string, options: { password?: string; delimiter?: string } = {}): Promise<Opened> {
        const absolute = absolutePath(path);
        const file = await fileAt(absolute);
        if (!file) throw new ToolError("no_file", `There is no file at ${absolute}.`);
        const existing = [...this.#open.values()].find((document) => document.file?.real === file.real);
        if (existing) {
            const changed = existing.file!.stamp !== file.stamp;
            if (!changed || hasUnsavedChanges(existing)) {
                return { ...infoOf(existing), alreadyOpen: true, ...(changed ? { fileChangedSince: true } : {}) };
            }
            // Nothing of its own to lose, and out of date: open it afresh.
            await this.#end(existing);
        }
        const bytes = await fileIo(readFile(file.real));
        const format = signaturelessFormat(absolute);
        const session = await (
            await this.#engine()
        ).open(bytes, {
            ...(format !== undefined ? { format } : {}),
            ...(options.delimiter !== undefined ? { delimiter: options.delimiter } : {}),
        });
        try {
            if (session.needsPassword) await unlock(session, options.password);
            return infoOf(await this.#add(session, file));
        } catch (error) {
            await session.close();
            throw error;
        }
    }

    /** Open a new, blank document, which has no file until it's saved to one. */
    async create(format: BlankFormat): Promise<DocumentInfo> {
        const bytes = await readFile(new URL(`../../assets/blank.${format}`, import.meta.url));
        const session = await (await this.#engine()).open(bytes);
        try {
            return infoOf(await this.#add(session));
        } catch (error) {
            await session.close();
            throw error;
        }
    }

    /**
     * The documents open, in the order they were opened. The one way back to a
     * new document whose handle the agent has lost: one with a file, it can
     * open again.
     */
    list(): DocumentInfo[] {
        return [...this.#open.values()].map(infoOf);
    }

    /** The tools of the document `handle` names. */
    tools(handle: string): ReadonlyMap<string, DocumentTool> {
        return this.#get(handle).tools;
    }

    /**
     * Run the document's tool `name` with `input`, for an agent called
     * `agentName`. With `reading`, only a tool that only reads runs.
     */
    async call(
        handle: string,
        name: string,
        input: unknown,
        { agentName, reading }: { agentName?: string; reading: boolean },
    ): Promise<unknown> {
        const document = this.#get(handle);
        const tool = this.tool(handle, name);
        if (reading && !tool.readOnly) {
            throw new ToolError("edits", `\`${name}\` edits the document: call it with edit_document.`);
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
        return output;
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
        const document = this.#get(handle);
        const { session, docType } = document;
        const absolute = path === undefined ? document.file?.path : absolutePath(path);
        if (absolute === undefined) {
            throw new ToolError("no_path", "This document is new and has no file yet: give `path`, where to save it.");
        }
        const format = savedFormat(absolute);
        if (format === undefined || format === "udoc") {
            const usual = USUAL_EXTENSION[docType];
            throw new ToolError(
                "unsaveable_format",
                `A document can't be saved as ${extname(absolute) || "a file with no extension"}. Give a \`path\`` +
                    `${usual ? ` ending in ${usual}` : " ending in the format to save it in"}.`,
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
        const bytes = await session.saveToBytes({
            format,
            // Only the format it came from saves over the original; any other is rewritten.
            ...(format === session.sourceFormat ? {} : { strategy: "rewrite" as const }),
        });
        // The session answers in order, so this is the state just saved, whatever edits follow.
        const { version } = document;
        await write(absolute, bytes);
        document.file = (await fileAt(absolute))!;
        if (version !== undefined) document.savedVersion = version;
        return infoOf(document);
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
        const { session, file } = this.#get(handle);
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
        if (!discard && hasUnsavedChanges(document)) {
            throw new ToolError(
                "unsaved_changes",
                "This document has edits that aren't saved: save it with save_document, or close it with `discard` to " +
                    "lose them.",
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

    async #add(session: UDocSession, file?: DocumentFile): Promise<OpenDocument> {
        const docType = session.docType!;
        const tools = new Map((await session.listTools()).map((tool) => [tool.name, tool]));
        // What it opened as, which any edit moves on from.
        const version = tools.has("get_editor_state")
            ? versionOf(await session.callTool("get_editor_state", {}))
            : undefined;
        const document: OpenDocument = {
            handle: `doc_${randomBytes(5).toString("hex")}`,
            session,
            docType,
            tools,
            ...(file ? { file } : {}),
            ...(version !== undefined ? { version, savedVersion: version } : {}),
        };
        this.#open.set(document.handle, document);
        void session.closed.then((reason) => {
            // Closed here, it's gone already: otherwise its engine went on its own.
            if (this.#open.delete(document.handle)) this.#crashed.set(document.handle, reason.message);
        });
        return document;
    }

    async #end(document: OpenDocument): Promise<void> {
        this.#open.delete(document.handle);
        await document.session.close();
    }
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

async function unlock(session: UDocSession, password: string | undefined): Promise<void> {
    if (password === undefined) {
        throw new ToolError("password", "This document needs a password: ask the person for it, and give `password`.");
    }
    if (!(await session.authenticate(password))) {
        throw new ToolError("password", "That password doesn't open this document.");
    }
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
