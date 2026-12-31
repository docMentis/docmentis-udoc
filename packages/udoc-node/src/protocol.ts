// Messages between a session and the worker thread that runs it.

import type { MessagePort } from "node:worker_threads";

import type { ExportOptions } from "./paper.js";
import type { ViewAsked } from "./view.js";
import type { ToolContext, ToolDefinition, ToolListOptions } from "@docmentis/udoc-tools";
import type {
    Automation,
    BindingReport,
    Entitlements,
    ExportFormat,
    FileFormat,
    GoogleFontFamily,
    LogCut,
    PageExportFormat,
    PresentationBindingEntry,
    SaveImpact,
    SaveStrategy,
    SessionConfig,
    UDocCommand,
    UDocOutcome,
    UDocError,
    UDocType,
    UrlFont,
    Watermark,
    WordprocessingBindingEntry,
} from "@docmentis/udoc-wasm";

/**
 * What a session's worker is started with.
 *
 * @internal Kept out of the published declarations: `WebAssembly` is declared
 * only by the DOM lib, which a Node project need not load.
 */
export interface WorkerInit {
    /** The compiled engine; see `compileEngine`. */
    module: WebAssembly.Module;
    /** Who is starting the session, and under what license. */
    config: SessionConfig;
    /** The host's own fonts, each a font file's bytes or offered by URL. */
    fonts: ReadonlyArray<Uint8Array | UrlFont>;
    /** The Google font families offered in place of the catalog `startSession`
     *  offers — `[]` with Google Fonts off. Absent keeps that catalog. */
    googleFontFamilies?: GoogleFontFamily[];
    /** Where css2 is asked for a Google family's faces. */
    googleFontEndpoint: string;
}

/**
 * What a remote document's parts come to its worker over. The engine asks for a
 * part the moment it needs one, and waits for it, and Node has no synchronous
 * HTTP: so the worker posts the part's URL on `port` and blocks until the
 * session's side has fetched it, posted a {@link FetchAnswer} back, and counted
 * it in `answered[0]`.
 */
export interface FetchChannel {
    port: MessagePort;
    answered: Int32Array;
}

/** The session side's answer to one URL posted on a {@link FetchChannel}. */
export type FetchAnswer = { ok: true; body: ArrayBuffer } | { ok: false; message: string };

/**
 * A font file a worker asks its session's side for, on the port its open
 * carried, from the cache every session of its `UDocNode` shares. `id` pairs it
 * with its {@link FontFileAnswer}: the worker asks for several at once.
 */
export interface FontFileRequest {
    id: number;
    url: string;
}

/** The session side's answer to a {@link FontFileRequest}: the file, or why it didn't come. */
export type FontFileAnswer = { id: number; ok: true; body: ArrayBuffer } | { id: number; ok: false; message: string };

/**
 * A file a tool asks the host for by its path, on the port its call carried,
 * where the host gave a `readFile`. `id` pairs it with its {@link FileAnswer}.
 */
export interface FileRequest {
    id: number;
    path: string;
}

/** The host's answer to a {@link FileRequest}: the file, or why it wasn't read. */
export type FileAnswer = { id: number; ok: true; body: ArrayBuffer } | { id: number; ok: false; message: string };

/** What a tool's call carries of its context: what crosses as data. */
export type CallContext = Omit<ToolContext, "settle" | "readFile">;

/** A request to the worker. `id` pairs it with its {@link WorkerReply}. */
export type WorkerRequest =
    | { id: number; type: "open"; bytes: Uint8Array; format?: FileFormat; delimiter?: string; fontFiles: MessagePort }
    | {
          id: number;
          type: "openRemote";
          url: string;
          withOriginal: boolean;
          fetches: FetchChannel;
          fontFiles: MessagePort;
      }
    | { id: number; type: "authenticate"; password: string }
    | { id: number; type: "goToSheet"; sheet: number }
    | { id: number; type: "setView"; asked: ViewAsked }
    | { id: number; type: "pageCount" }
    | {
          id: number;
          type: "saveToBytes";
          format: FileFormat;
          strategy?: SaveStrategy;
          delimiter?: string;
          breakSignatures?: boolean;
      }
    | { id: number; type: "saveImpact"; format: FileFormat; strategy?: SaveStrategy }
    | { id: number; type: "saveToPackage"; version?: number }
    | { id: number; type: "exportToBytes"; format: ExportFormat; options?: ExportOptions | undefined }
    | { id: number; type: "exportPageToBytes"; index: number; format: PageExportFormat }
    | { id: number; type: "setWatermarks"; watermarks: Watermark[] }
    | { id: number; type: "snapshot" }
    | { id: number; type: "cutLog"; version: number; minSavedBytes: number }
    | { id: number; type: "catchUp"; logs: Uint8Array[]; version: number }
    | { id: number; type: "baselineVersion" }
    | { id: number; type: "versionVector" }
    | { id: number; type: "patchSince"; peer: Uint8Array }
    | { id: number; type: "merge"; patch: Uint8Array }
    | { id: number; type: "opaquePartsSince"; peer: Uint8Array }
    | { id: number; type: "mergeOpaqueParts"; parts: Uint8Array }
    | { id: number; type: "presence" }
    | { id: number; type: "mergePresence"; presence: Uint8Array }
    | { id: number; type: "refreshPresence" }
    | { id: number; type: "execute"; command: UDocCommand }
    | { id: number; type: "listTools"; options: ToolListOptions }
    | { id: number; type: "callTool"; name: string; input: unknown; context: CallContext; files?: MessagePort }
    | { id: number; type: "automation" }
    | { id: number; type: "bindings" };

/**
 * What the document opened as: its doc type, the format it came from, whether
 * it came as a package, and whether it needs a password before it can be read.
 */
export interface Opened {
    /**
     * Absent only while a DOCX, an XLSX, a PPTX, a Pages document or a
     * Numbers spreadsheet encrypted with a password, opened with no format,
     * waits for its password: until it is decrypted, its bytes don't say
     * which it is.
     */
    docType?: UDocType;
    /** Absent for a package that recorded none, or a document with no doc type yet. */
    sourceFormat?: FileFormat;
    fromPackage: boolean;
    needsPassword: boolean;
    /** What the license, or with none the permit, entitled the session to. */
    entitlements: Entitlements;
}

/** What each request's reply carries when it succeeds. */
export interface WorkerResult {
    open: Opened;
    openRemote: Opened;
    /** What the document opened as, once unlocked; `null` when the password is refused. */
    authenticate: Opened | null;
    goToSheet: undefined;
    setView: undefined;
    pageCount: number;
    saveToBytes: Uint8Array;
    saveImpact: SaveImpact;
    saveToPackage: Uint8Array;
    exportToBytes: Uint8Array;
    exportPageToBytes: Uint8Array;
    setWatermarks: undefined;
    snapshot: Uint8Array;
    cutLog: LogCut | undefined;
    catchUp: undefined;
    baselineVersion: number | undefined;
    versionVector: Uint8Array;
    patchSince: Uint8Array;
    merge: undefined;
    opaquePartsSince: Uint8Array;
    mergeOpaqueParts: undefined;
    presence: Uint8Array;
    mergePresence: undefined;
    refreshPresence: undefined;
    execute: UDocOutcome | undefined;
    listTools: ToolDefinition[];
    /**
     * What the tool returned, or its own failure, to be thrown as a
     * `ToolError` again. Any other failure replies as a failed request does.
     */
    callTool: { output: unknown } | { toolError: { code: string; message: string } };
    automation: Automation | undefined;
    bindings: BindingReport<PresentationBindingEntry | WordprocessingBindingEntry> | undefined;
}

/**
 * A failure, as it crosses the thread boundary: an `Error` loses its class on
 * the way, so the {@link UDocError} the session side rebuilds travels as its
 * fields. A `crashed` one finishes the session — a wasm instance is not usable
 * after a trap, since a panic aborts mid-call and can leave a session borrowed
 * for good; after any other, the session is still good.
 */
export type WorkerFailure = Pick<UDocError, "code" | "message" | "detail">;

/** The worker's answer to a {@link WorkerRequest}. */
export type WorkerReply =
    | { id: number; ok: true; result: WorkerResult[keyof WorkerResult] }
    | { id: number; ok: false; failure: WorkerFailure };
