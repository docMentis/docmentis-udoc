// A session — one open document: the handle an embedder holds, over the worker
// thread that runs it.
//
// The siblings it imports at runtime are `@docmentis/udoc-wasm/error` and
// `@docmentis/udoc-tools/error`, which load no engine, so the tests can load it
// straight from `src` (see `tsconfig.test.json`).

import { MessageChannel, Worker } from "node:worker_threads";
import type { MessagePort, TransferListItem } from "node:worker_threads";

import type {
    Automation,
    BindingReport,
    Entitlements,
    ExportFormat,
    FileFormat,
    LogCut,
    PageExportFormat,
    PresentationBindingEntry,
    ProjectView,
    WordprocessingBindingEntry,
    SaveImpact,
    SaveStrategy,
    UDocCommand,
    UDocOutcome,
    UDocType,
    Watermark,
} from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";
import type { UDocErrorCode } from "@docmentis/udoc-wasm/error";
import type { ToolContext, ToolDefinition, ToolInput, ToolListOptions, ToolOutput } from "@docmentis/udoc-tools";
import { ToolError } from "@docmentis/udoc-tools/error";

import type { FontCache } from "./font-cache.js";
import type { ExportOptions } from "./paper.js";
import type {
    CallContext,
    FetchAnswer,
    FileAnswer,
    FileRequest,
    FontFileAnswer,
    FontFileRequest,
    Opened,
    WorkerFailure,
    WorkerInit,
    WorkerReply,
    WorkerRequest,
    WorkerResult,
} from "./protocol.js";
import type { PresentationView, ProjectLayout, SheetView, WordprocessingView } from "./view.js";

/** The largest page index the engine takes: it indexes with a wasm32 `usize`,
 *  and a larger number would wrap on the way in. */
const MAX_PAGE_INDEX = 2 ** 32 - 1;

/** The largest baseline version the engine takes: a `u32`, for the same reason. */
const MAX_VERSION = 2 ** 32 - 1;

/** How long one part of a remote document, or one font file, may take to
 *  arrive before its load fails — so a server that stops answering fails the
 *  call that needed it, rather than leaving the worker waiting for good. */
const FETCH_TIMEOUT_MS = 60_000;

interface Pending {
    resolve(result: WorkerResult[keyof WorkerResult]): void;
    reject(error: Error): void;
}

/** A server's answer to {@link UDocSession.requestRemoteCheckpoint}: the version of the baseline it wrote. */
export interface RemoteCheckpointResponse {
    version: number;
}

/**
 * Options for {@link UDocSession.saveToBytes} and
 * {@link UDocSession.requestRemoteCopy}. Every field is optional; each says its
 * default.
 */
export interface SaveOptions {
    /** The format to save as, one of the doc type's own: a PDF saves to
     *  `"pdf"`, a presentation to `"pptx"` or another of PowerPoint's.
     *  Default {@link UDocSession.sourceFormat}, the document saved back as the
     *  format it was opened from. */
    format?: FileFormat;
    /** How much of the file the document was opened from, the original, the
     *  saved bytes keep: a `"delta"` or `"incremental"` save writes over it,
     *  which a session opened from a package or with `UDocNode.openRemote`
     *  doesn't hold, and `"rewrite"` writes the document afresh. Default the
     *  one keeping the most of it that the format saves by (`"incremental"`
     *  for a PDF, `"rewrite"` for a CSV, a TSV, a PSV, a text file, a Markdown
     *  file, an HTML file or an image, else `"delta"`), and `"rewrite"` with
     *  nothing to keep: as another format than {@link UDocSession.sourceFormat},
     *  or with no original held. */
    strategy?: SaveStrategy;
    /** The character a CSV's fields are split by, `";"`, `"|"`, …. Default
     *  the one the document was opened with, else a comma. No other format
     *  takes one. */
    delimiter?: string;
    /** Whether to save a signed PDF even where that leaves it without its
     *  signatures, as every save but an `"incremental"` one does. Default
     *  `false`: such a save rejects with a `UDocError` whose `code` is
     *  `"signaturesWouldBreak"`. {@link UDocSession.saveImpact} says beforehand which
     *  signatures would go. */
    breakSignatures?: boolean;
}

/** Options for {@link UDocSession.saveImpact}: the save asked about. Every field is optional; each means what it does in {@link SaveOptions}. */
export type SaveImpactOptions = Pick<SaveOptions, "format" | "strategy">;

/** Options for {@link UDocSession.saveToPackage}. Every field is optional; each says its default. */
export interface SavePackageOptions {
    /** Makes the package a checkpoint, baseline `v<version>`, which keeps the
     *  edit log a reopen replays. Default none: the package is a flat
     *  baseline — the whole document and no log. */
    version?: number;
}

/**
 * A session: one open document, driven on a worker thread of its own, so every
 * call is asynchronous and none blocks the caller's event loop while the engine
 * composes or rasterizes. As in the engine, the session is its document —
 * opening one is the open, closing it is the close.
 *
 * The thread is held until {@link close}. An idle session does not keep the
 * process alive; a call in flight does.
 */
export class UDocSession {
    /**
     * Settles once the session can take no more calls, with why: it was
     * {@link close}d, or its engine crashed or its thread exited on its own —
     * `crashed`. A host holding sessions watches this to let go of one that
     * died.
     */
    readonly closed: Promise<UDocError>;

    readonly #worker: Worker;
    readonly #pending = new Map<number, Pending>();
    #nextId = 1;
    /** Why no further call can succeed, once none can. */
    #ended: UDocError | null = null;
    #settleClosed!: (reason: UDocError) => void;
    /** What the document opened as; set once it has opened. */
    #opened: Opened | null = null;
    /** The package resource {@link UDocNode.openRemote} opened the document from; `undefined` for any other open. */
    #remotePackage: string | undefined;

    /**
     * Start a worker on the compiled engine and open `bytes` in it, answering
     * each font file it asks for from `fontCache`. `UDocNode.open` is the way
     * in; this is what it runs.
     *
     * @internal
     */
    static open(
        init: WorkerInit,
        fontCache: FontCache,
        bytes: Uint8Array,
        format?: FileFormat,
        delimiter?: string,
    ): Promise<UDocSession> {
        const fontFiles = new MessageChannel();
        answerFontFiles(fontFiles.port1, fontCache);
        return UDocSession.#start(
            init,
            (id) => ({
                id,
                type: "open",
                bytes,
                ...(format !== undefined ? { format } : {}),
                ...(delimiter !== undefined ? { delimiter } : {}),
                fontFiles: fontFiles.port2,
            }),
            [fontFiles.port2],
        );
    }

    /**
     * Start a worker on the compiled engine and open the package a server keeps
     * at `url` in it, answering each part its engine asks for from here, and
     * each font file from `fontCache`. `UDocNode.openRemote` is the way in;
     * this is what it runs.
     *
     * @internal
     */
    static openRemote(
        init: WorkerInit,
        fontCache: FontCache,
        url: string,
        fetch: (url: string) => Promise<Uint8Array> = fetchWhole,
        withOriginal = false,
    ): Promise<UDocSession> {
        // Refused before a thread starts or a permit is spent: a Node host has
        // no page to resolve a relative URL against.
        if (!URL.canParse(url)) {
            return Promise.reject(
                new UDocError("invalidRequest", `a remote document's URL must be absolute, got ${JSON.stringify(url)}`),
            );
        }
        const { port1, port2 } = new MessageChannel();
        const answered = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
        answerFetches(port1, answered, fetch);
        const fontFiles = new MessageChannel();
        answerFontFiles(fontFiles.port1, fontCache);
        return UDocSession.#start(
            init,
            (id) => ({
                id,
                type: "openRemote",
                url,
                withOriginal,
                fetches: { port: port2, answered },
                fontFiles: fontFiles.port2,
            }),
            [port2, fontFiles.port2],
        ).then((session) => {
            session.#remotePackage = url;
            return session;
        });
    }

    /** Start a worker on the compiled engine and send it `request`, the open. */
    static async #start<R extends WorkerRequest & { type: "open" | "openRemote" }>(
        init: WorkerInit,
        request: (id: number) => R,
        transfer: readonly TransferListItem[] = [],
    ): Promise<UDocSession> {
        const worker = new Worker(new URL("./worker.js", import.meta.url), { workerData: init });
        const session = new UDocSession(worker);
        try {
            session.#opened = await session.#call(request, transfer);
        } catch (error) {
            // A session that failed to open has spent its permit on nothing it
            // can use again, so the thread goes with it.
            await session.close();
            throw error;
        }
        return session;
    }

    /** Drive `worker`, which runs `worker.ts`. See {@link UDocSession.open}. */
    constructor(worker: Worker) {
        this.closed = new Promise((resolve) => (this.#settleClosed = resolve));
        this.#worker = worker;
        worker.unref();
        worker.on("message", (reply: WorkerReply) => this.#settle(reply));
        worker.on("error", (error: Error) =>
            this.#end(
                new UDocError("crashed", `the session's engine thread failed: ${error.message}`, undefined, {
                    cause: error,
                }),
            ),
        );
        worker.on("exit", (code: number) =>
            this.#end(new UDocError("crashed", `the session's engine thread exited (code ${code})`)),
        );
    }

    /**
     * The open document's doc type (`"portable"`, `"presentation"`, …).
     * `undefined` until {@link authenticate} unlocks a DOCX, an XLSX or a PPTX
     * encrypted with a password that was opened with no format.
     */
    get docType(): UDocType | undefined {
        return this.#opened?.docType;
    }

    /**
     * The file format the document came from (`"pdf"`, `"pptx"`, …) — what
     * saving it back means — or `undefined` for a package that recorded none.
     */
    get sourceFormat(): FileFormat | undefined {
        return this.#opened?.sourceFormat;
    }

    /**
     * Whether the document was opened from a `.udoc` file rather than
     * imported from one in its own format — which {@link sourceFormat} alone
     * can't tell, since a `.udoc` file reports the format it recorded.
     */
    get fromPackage(): boolean {
        return this.#opened?.fromPackage ?? false;
    }

    /**
     * Whether the document needs a password before it can be read — a PDF
     * encrypted with a user password, or a Word, PowerPoint, Excel,
     * OpenDocument, Pages, Numbers or Keynote file encrypted with one. Until
     * {@link authenticate} unlocks it, every other call rejects.
     * {@link docType} and {@link sourceFormat} are already known, except for
     * an encrypted DOCX, XLSX, PPTX, Pages document or Numbers spreadsheet
     * opened with no format: they are known once it is unlocked.
     */
    get needsPassword(): boolean {
        return this.#opened?.needsPassword ?? false;
    }

    /**
     * What the license, or with none the permit, entitled the session to — the
     * `features` a host checks before a call that needs one (the sync calls
     * need `collaboration`). Advisory: the engine enforces each at the call it
     * guards, rejecting with a `notEntitled` {@link UDocError}.
     */
    get entitlements(): Entitlements | undefined {
        return this.#opened?.entitlements;
    }

    /**
     * Unlock the document, which {@link needsPassword needs a password}, with
     * `password` — a PDF's user or owner password, or the password of a Word,
     * PowerPoint, Excel, OpenDocument, Pages, Numbers or Keynote file.
     * Resolves `true` once it is open, and `false` when `password` is
     * refused, the document waiting for another: try as often as it takes.
     * Not a second open — no further permit is spent.
     *
     * A DOCX, an XLSX or a PPTX opens decrypted, and a save of it in its own
     * format is encrypted again, under the same password. A 97–2003,
     * OpenDocument, Pages, Numbers or Keynote file saves as `.docx`, `.xlsx`
     * or `.pptx` encrypted under it too.
     */
    async authenticate(password: string): Promise<boolean> {
        const opened = await this.#call((id) => ({ id, type: "authenticate", password }));
        if (opened) this.#opened = opened;
        return opened !== null;
    }

    /**
     * Show sheet `sheet` of the workbook, a 0-based index: the pages
     * {@link pageCount} counts and {@link exportPageToBytes} draws are then that
     * sheet's, in the view it was last shown in, or its file left it in. A
     * workbook opens on the sheet it was saved on. Rejects for a sheet there
     * isn't, or any other document.
     */
    goToSheet(sheet: number): Promise<void> {
        if (!Number.isInteger(sheet) || sheet < 0 || sheet > MAX_PAGE_INDEX) {
            return Promise.reject(
                new UDocError("invalidRequest", `sheet index must be a whole number from 0, got ${sheet}`),
            );
        }
        return this.#call((id) => ({ id, type: "goToSheet", sheet }));
    }

    /**
     * Show the sheet shown as `view`: its grid, the part of it in use one page,
     * or the paper it prints on, as Excel's Page Layout view shows it. That sheet
     * alone, as in Excel. Rejects for a view there isn't, or any document but a
     * workbook.
     */
    setSheetView(view: SheetView): Promise<void> {
        return this.#call((id) => ({ id, type: "setView", asked: { docType: "spreadsheet", view } }));
    }

    /**
     * Show a deck as `view`: its slides, as it opens, the page each slide's notes
     * print on, or its slide masters and their slide layouts. Rejects for a view
     * there isn't, or any other document.
     */
    setPresentationView(view: PresentationView): Promise<void> {
        return this.#call((id) => ({ id, type: "setView", asked: { docType: "presentation", view } }));
    }

    /**
     * Show a Word document as `view`: its pages, or its body on one page as tall
     * as its text, as a Markdown, HTML, text or email file opens, and a document
     * saved in Web Layout. Rejects for a view there isn't, or any other document.
     */
    setWordprocessingView(view: WordprocessingView): Promise<void> {
        return this.#call((id) => ({ id, type: "setView", asked: { docType: "wordprocessing", view } }));
    }

    /**
     * Show `view` of a project schedule: its tasks, as it opens, its resources,
     * the usage of either, the tasks with the resources assigned to each or the
     * resources with their tasks, and their hours of work over time, the
     * resources with theirs as bars, its network diagram, the tasks in boxes
     * joined by their dependencies, or its calendar, the tasks as bars over the
     * days of each month, in the layout shown. Rejects for a view there
     * isn't, or any other document.
     */
    setProjectView(view: ProjectView): Promise<void> {
        return this.#call((id) => ({ id, type: "setView", asked: { docType: "project", view } }));
    }

    /**
     * Lay the view shown of a project schedule out as `layout`: its table, one
     * page, as it opens, or the paper it prints on, as the tasks' table beside
     * their Gantt chart: US Letter, or the size {@link exportToBytes} last printed it
     * on. Rejects for a layout there isn't, or any other document.
     */
    setProjectLayout(layout: ProjectLayout): Promise<void> {
        return this.#call((id) => ({ id, type: "setView", asked: { docType: "project", layout } }));
    }

    /**
     * How many pages the document has in the view it shows in: the one it
     * opened in, until {@link goToSheet} or a call such as
     * {@link setPresentationView} shows another. A workbook's are those of the
     * sheet shown, its grid one page.
     *
     * A page is known only once it is composed, so this composes them all —
     * for a long flowing document, the cost of laying out all of it.
     * Once paid it is not paid again: asking twice, or rendering any page
     * after, reuses the composed pages. Rejects when a page fails to compose,
     * since the count is then unknown.
     */
    pageCount(): Promise<number> {
        return this.#call((id) => ({ id, type: "pageCount" }));
    }

    /**
     * Save the document faithfully — the bytes reopen as the same document —
     * as {@link SaveOptions} says: as its {@link sourceFormat} unless given
     * another format, by the strategy that keeps the most of the original
     * unless given one, and a CSV split by the delimiter it was opened with
     * unless given one. Rejects with no format given and no source format to
     * save as, for a format its doc type doesn't save to, a format that never
     * saves by the strategy, a delimiter for a format that takes none, a
     * `"delta"` or `"incremental"` save with no original to write over or as
     * another format, one that would leave a PDF without its signatures unless
     * told it may, or a save that isn't built yet.
     */
    saveToBytes(options?: SaveOptions): Promise<Uint8Array>;
    /** @deprecated Pass the format, the strategy and the delimiter as {@link SaveOptions}: `saveToBytes({ format, strategy, delimiter })`. */
    saveToBytes(format: FileFormat, strategy?: SaveStrategy, delimiter?: string): Promise<Uint8Array>;
    async saveToBytes(
        options?: SaveOptions | FileFormat,
        strategy?: SaveStrategy,
        delimiter?: string,
    ): Promise<Uint8Array> {
        const saved: SaveOptions =
            typeof options === "string"
                ? {
                      format: options,
                      ...(strategy !== undefined && { strategy }),
                      ...(delimiter !== undefined && { delimiter }),
                  }
                : (options ?? {});
        const format = this.#formatToSave("saveToBytes", saved.format);
        return this.#call((id) => ({
            id,
            type: "saveToBytes",
            format,
            ...(saved.strategy !== undefined ? { strategy: saved.strategy } : {}),
            ...(saved.delimiter !== undefined ? { delimiter: saved.delimiter } : {}),
            ...(saved.breakSignatures !== undefined ? { breakSignatures: saved.breakSignatures } : {}),
        }));
    }

    /**
     * What {@link saveToBytes} with the same format and strategy would cost the
     * document beyond what its author changed, for your app to ask about first:
     * the signatures a PDF would be left without, which `breakSignatures` lets
     * it, those it keeps that don't permit what was changed, the rights its
     * author gave readers of it, and an XFA form an edit has outdated. A
     * document of another kind has none of it to lose.
     * A document opened with `UDocNode.openRemote` holds no original here, so ask
     * with the strategy `"incremental"` for the copy its server makes of a PDF.
     * Only the server can say which signatures don't permit the changes.
     */
    async saveImpact({ format, strategy }: SaveImpactOptions = {}): Promise<SaveImpact> {
        const saved = this.#formatToSave("saveImpact", format);
        return this.#call((id) => ({
            id,
            type: "saveImpact",
            format: saved,
            ...(strategy !== undefined ? { strategy } : {}),
        }));
    }

    /** The format `call` saves as: `format` when given, else the document's source format. */
    #formatToSave(call: string, format: FileFormat | undefined): FileFormat {
        const saved = format ?? this.sourceFormat;
        if (saved === undefined) {
            throw new UDocError("invalidRequest", `${call}: the document records no source format to save as`);
        }
        return saved;
    }

    /**
     * Save the document in the `.udoc` format — the bytes of a `.udoc` file,
     * which `UDocNode.open` reopens — a checkpoint when {@link SavePackageOptions}
     * gives a `version`, else a flat baseline. It records the source format,
     * so a reopened package can still be saved back to it.
     *
     * The `.udoc` format is in beta and still changing: a later release may
     * not open a `.udoc` file this one saves. Don't keep one as a document's
     * record; keep the document in its own format, with {@link saveToBytes}.
     */
    saveToPackage(options?: SavePackageOptions): Promise<Uint8Array>;
    /** @deprecated Pass the version as {@link SavePackageOptions}' `version`: `saveToPackage({ version })`. */
    saveToPackage(version?: number): Promise<Uint8Array>;
    saveToPackage(options?: SavePackageOptions | number): Promise<Uint8Array> {
        const version = typeof options === "object" && options !== null ? options.version : options;
        if (version !== undefined && (!Number.isInteger(version) || version < 0 || version > MAX_VERSION)) {
            return Promise.reject(
                new UDocError(
                    "invalidRequest",
                    `version must be a whole number from 0 to ${MAX_VERSION}, got ${version}`,
                ),
            );
        }
        return this.#call((id) => ({ id, type: "saveToPackage", ...(version !== undefined ? { version } : {}) }));
    }

    /**
     * Save the document as {@link saveToBytes} does, with the same
     * {@link SaveOptions}, but on the udoc server it was opened from
     * (`UDocNode.openRemote`), and resolve with the bytes it sends. The server
     * holds the original, so its copy can keep it: a `"delta"` or
     * `"incremental"` copy, which writes over the original, is one only the
     * server can save. Asked with the global `fetch`, not the one the open was
     * given, which only reads. Rejects for a document not opened with
     * `UDocNode.openRemote`, with no format given and no source format to copy
     * as, and with the server's message for what it refuses, which is what
     * {@link saveToBytes} refuses.
     */
    requestRemoteCopy(options?: SaveOptions): Promise<Uint8Array>;
    /** @deprecated Pass the strategy as {@link SaveOptions}' `strategy`: `requestRemoteCopy({ strategy })`. */
    requestRemoteCopy(strategy?: SaveStrategy): Promise<Uint8Array>;
    async requestRemoteCopy(options?: SaveOptions | SaveStrategy): Promise<Uint8Array> {
        const { format, strategy, delimiter, breakSignatures }: SaveOptions =
            typeof options === "string" ? { strategy: options } : (options ?? {});
        const url = this.#remote("requestRemoteCopy", `file.${this.#formatToSave("requestRemoteCopy", format)}`);
        if (strategy !== undefined) url.searchParams.set("strategy", strategy);
        if (delimiter !== undefined) url.searchParams.set("delimiter", delimiter);
        if (breakSignatures === true) url.searchParams.set("breakSignatures", "true");
        const response = await fetch(url);
        if (!response.ok) throw await refusalOf(response);
        return new Uint8Array(await response.arrayBuffer());
    }

    /**
     * Ask the udoc server the document was opened from (`UDocNode.openRemote`) to
     * checkpoint it: save its document as a new baseline. Resolves with that
     * baseline's version. Nothing reopens: this session goes on as it was.
     * Asked with the global `fetch`, as {@link requestRemoteCopy} is. Rejects
     * for a document not opened with `UDocNode.openRemote`, and with the server's
     * message for what it refuses.
     */
    async requestRemoteCheckpoint(): Promise<RemoteCheckpointResponse> {
        const response = await fetch(this.#remote("requestRemoteCheckpoint", "checkpoints"), { method: "POST" });
        if (!response.ok) throw await refusalOf(response);
        return (await response.json()) as RemoteCheckpointResponse;
    }

    /**
     * `route`, a resource of the document a server keeps, for `call`, which
     * asks it: resolved against the package resource the document was opened
     * from, `…/documents/{id}/package`, so beside it.
     */
    #remote(call: string, route: string): URL {
        if (this.#remotePackage === undefined) {
            throw new UDocError("invalidRequest", `${call}: the document wasn't opened from a server`);
        }
        return new URL(route, this.#remotePackage);
    }

    /**
     * Export the document as `format`, `"pdf"` — a rendering of the pages it
     * prints on, whichever view it shows in, fixed and one-way: a deck's slides,
     * or its notes pages with `view: "notesPage"`; the sheets of a workbook that
     * `sheets` names, every one by default, a worksheet on paper as Excel's Page
     * Layout view lays it out; and a schedule's tasks beside their Gantt, or its
     * resources with `view: "resource"`, on the `paper` named. Rejects for a sheet
     * or a view there isn't.
     */
    exportToBytes(format: ExportFormat, options?: ExportOptions): Promise<Uint8Array> {
        return this.#call((id) => ({ id, type: "exportToBytes", format, options }));
    }

    /**
     * Export page `index` (0-based) as `format`: `{ png: { scale } }`, where
     * `scale` is output pixels per document point (`1` is 72 DPI), or `"svg"`,
     * an SVG document sized in points. It's one of those {@link pageCount}
     * counts, the view's the document shows in.
     *
     * Composes the document through that page first — not past it. Rejects
     * `notFound` when the document turns out to have fewer pages; its message
     * is the page count.
     */
    exportPageToBytes(index: number, format: PageExportFormat): Promise<Uint8Array> {
        if (!Number.isInteger(index) || index < 0 || index > MAX_PAGE_INDEX) {
            return Promise.reject(
                new UDocError(
                    "invalidRequest",
                    `page index must be a whole number from 0 to ${MAX_PAGE_INDEX}, got ${index}`,
                ),
            );
        }
        if (format !== "svg" && (!Number.isFinite(format.png.scale) || format.png.scale <= 0)) {
            return Promise.reject(
                new UDocError("invalidRequest", `scale must be a positive number, got ${format.png.scale}`),
            );
        }
        return this.#call((id) => ({ id, type: "exportPageToBytes", index, format }));
    }

    /**
     * Draw `watermarks` — text, a shape or an image each — over the pages they
     * target in everything {@link exportToBytes} and {@link exportPageToBytes}
     * write from now on, the later on top, in place of any set before; `[]` clears
     * them. {@link saveToBytes} never writes one.
     *
     * Where one lands is measured on the page as it is shown, in points.
     * `placement: { at: { anchor, offsetX, offsetY, rotation } }` places one copy:
     * rotate it about its own centre by `rotation` degrees, clockwise; take the
     * upright rectangle holding the result; align that rectangle to the page by
     * `anchor`, which names the same point on both, so `"center"` is its centre on
     * the page's centre; then move it `offsetX` right and `offsetY` down.
     * `placement: { tile: { gapX, gapY, rotation } }` fills the page with copies,
     * the first rectangle in the top-left corner, each next one `gapX` to the right
     * and each next row `gapY` below.
     *
     * An image's `pixels` are decoded RGBA8, alpha not premultiplied, top row
     * first. Rejects `invalidRequest`, leaving those before in place, if one can't
     * be drawn.
     */
    setWatermarks(watermarks: readonly Watermark[]): Promise<void> {
        return this.#call((id) => ({ id, type: "setWatermarks", watermarks: [...watermarks] }));
    }

    /**
     * Run `command` on the document — an edit, as an editor's is, one undo
     * step that {@link patchSince} then carries to a peer: the edits a host
     * makes on its own, such as `{ automation: { applyData: { data } } }`,
     * which fills a template's binding places from `data` and makes it an instance
     * of it, or fills an instance again, and needs `automation`. Resolves with what the command did —
     * a `UDocOutcome`: what it inserted, deleted, reordered or changed, the ids
     * it minted — or `undefined` where it found nothing to act on. Rejects with
     * `notEntitled` where the license, or the permit, doesn't entitle the
     * session to the feature the command needs, and with the engine's message
     * for a command it refuses.
     */
    execute(command: UDocCommand): Promise<UDocOutcome | undefined> {
        return this.#call((id) => ({ id, type: "execute", command }));
    }

    /**
     * The tools of `@docmentis/udoc-tools` for the document, to hand a model or
     * a program: each one's name, a description written for the model, and the
     * JSON Schema of its input and of its output, for {@link callTool}.
     * `readOnly` lists only those that only read.
     */
    listTools(options: ToolListOptions = {}): Promise<ToolDefinition[]> {
        return this.#call((id) => ({ id, type: "listTools", options }));
    }

    /**
     * Call the tool `name` of `@docmentis/udoc-tools` on the document, with
     * `input`: one of those {@link listTools} lists. `context` is what you know
     * that the session doesn't: the name of the document's file, which
     * `get_editor_state` tells the model, and the name of the agent calling
     * it, which its comments are signed with. The agent is always in
     * `dedicated` mode here, as `get_editor_state` tells it: a session is no
     * one's screen, so it's the agent's own, and the person, joined with an
     * editor of theirs, is a collaborator. Its `readFile` reads the files the
     * agent names by path, such as a picture to insert: give one only where
     * the agent may read what it reads, and have it reject for any other. It
     * must not wait on this session, whose call is waiting on it. Left out, the
     * agent gives a file's bytes instead. Resolves with what the tool
     * returns, typed by its name when that's written in the call, in which
     * case a name no tool has doesn't compile. Rejects with a `ToolError` for
     * the tool's own failure, its code one the tool declares, and with a
     * {@link UDocError} otherwise, saying why: no such tool, input its schema
     * rejects, or the engine failing. A tool that edits the document does so
     * as {@link execute} does.
     */
    async callTool<Name extends string>(
        name: Name,
        input: ToolInput<Name>,
        context: Omit<ToolContext, "mode" | "settle"> = {},
    ): Promise<ToolOutput<Name>> {
        const { readFile, ...known } = context;
        const dedicated: CallContext = { ...known, mode: "dedicated" };
        const files = readFile && new MessageChannel();
        if (files) answerFiles(files.port1, readFile);
        let result: WorkerResult["callTool"];
        try {
            result = await this.#call(
                (id) => ({
                    id,
                    type: "callTool",
                    name,
                    input,
                    context: dedicated,
                    ...(files ? { files: files.port2 } : {}),
                }),
                files ? [files.port2] : [],
            );
        } finally {
            files?.port1.close();
        }
        if ("toolError" in result) throw new ToolError(result.toolError.code, result.toolError.message);
        return result.output as ToolOutput<Name>;
    }

    /**
     * The document's automation part, which says whether it is a template or
     * an instance, and holds a template's sample data or the data an instance
     * was filled with: `undefined` for a plain document, and for any but a
     * deck or a Word document, which alone take binding places yet.
     */
    automation(): Promise<Automation | undefined> {
        return this.#call((id) => ({ id, type: "automation" }));
    }

    /**
     * The bindings a deck's slides or a Word document's text set: the schema
     * of the data they bind, which a host builds a form from or checks its
     * data against, and an entry for each binding place, or each tag in a plain
     * one's text. `undefined` for any document but a deck or a Word document.
     */
    bindings(): Promise<BindingReport<PresentationBindingEntry | WordprocessingBindingEntry> | undefined> {
        return this.#call((id) => ({ id, type: "bindings" }));
    }

    /**
     * The document's whole editing state — every edit since its baseline — for
     * a peer that has none of it, to {@link merge}. For a peer that has some,
     * {@link patchSince} sends only the rest.
     */
    snapshot(): Promise<Uint8Array> {
        return this.#call((id) => ({ id, type: "snapshot" }));
    }

    /**
     * Cut this document's log at its latest version, and save checkpoint
     * `version` there: `{ checkpoint, log }`, the package and the cut log, from
     * one instant. Answers `undefined` when that saves less than `minSavedBytes`,
     * with nothing saved. For a session about to close, with no peer connected:
     * one marker edit stays in it either way.
     */
    cutLog(version: number, minSavedBytes: number): Promise<LogCut | undefined> {
        return this.#call((id) => ({ id, type: "cutLog", version, minSavedBytes }));
    }

    /**
     * Come back from behind the log's cut, and record `version` as the one caught
     * up to. `logs` is the log of each cut this session is behind, oldest first,
     * then the document's current one. With no unsent edits the undo stack stays;
     * with some, they move onto the current log, and it goes.
     */
    catchUp(logs: Uint8Array[], version: number): Promise<void> {
        return this.#call((id) => ({ id, type: "catchUp", logs, version }));
    }

    /**
     * The version this document opened at or last caught up to, `undefined` when
     * it wasn't opened from a package: what says which cuts it is behind.
     */
    baselineVersion(): Promise<number | undefined> {
        return this.#call((id) => ({ id, type: "baselineVersion" }));
    }

    /**
     * Which edits this session holds, as the token a peer's {@link patchSince}
     * takes to answer with only the ones this session lacks.
     */
    versionVector(): Promise<Uint8Array> {
        return this.#call((id) => ({ id, type: "versionVector" }));
    }

    /**
     * The edits this session holds that a peer — named by its
     * {@link versionVector} — lacks, for that peer's {@link merge}.
     */
    patchSince(peer: Uint8Array): Promise<Uint8Array> {
        return this.#call((id) => ({ id, type: "patchSince", peer }));
    }

    /**
     * Apply a peer's edits — its {@link snapshot} or {@link patchSince} — to the
     * document. Edits this session already holds are skipped, so merging the
     * same patch twice changes nothing the second time. Rejects when the bytes
     * aren't a patch.
     */
    merge(patch: Uint8Array): Promise<void> {
        return this.#call((id) => ({ id, type: "merge", patch }));
    }

    /**
     * The content of every opaque part this session holds — an inserted
     * picture's image, which an edit names but doesn't carry — whose write a
     * peer, named by its {@link versionVector}, lacks. Send it ahead of the
     * {@link patchSince} patch that names them, to the peer's
     * {@link mergeOpaqueParts}. Empty when there is nothing to send.
     */
    opaquePartsSince(peer: Uint8Array): Promise<Uint8Array> {
        return this.#call((id) => ({ id, type: "opaquePartsSince", peer }));
    }

    /** Hold the content a peer's {@link opaquePartsSince} gives. */
    mergeOpaqueParts(parts: Uint8Array): Promise<void> {
        return this.#call((id) => ({ id, type: "mergeOpaqueParts", parts }));
    }

    /**
     * Every peer's presence this session knows of — each one's selection and
     * name — for a peer's {@link mergePresence}. Transient: no history, never
     * part of a save.
     */
    presence(): Promise<Uint8Array> {
        return this.#call((id) => ({ id, type: "presence" }));
    }

    /** Take in a peer's {@link UDocSession.presence}, each peer's latest winning. */
    mergePresence(presence: Uint8Array): Promise<void> {
        return this.#call((id) => ({ id, type: "mergePresence", presence }));
    }

    /**
     * Keep this session present, and forget each peer whose presence is more
     * than 30 seconds old. Until then a peer that vanished is still listed, and
     * after it a peer forgets this session. A session that collaborates calls it
     * about every 10 seconds, and sends its {@link UDocSession.presence} on.
     */
    refreshPresence(): Promise<void> {
        return this.#call((id) => ({ id, type: "refreshPresence" }));
    }

    /** Release the document and its thread. Calls still in flight reject. */
    async close(): Promise<void> {
        this.#end(new UDocError("invalidRequest", "the session is closed"));
        await this.#worker.terminate();
    }

    /**
     * Send `request`, handing over `transfer` with it, and answer with what the
     * worker replies to its type.
     */
    #call<R extends WorkerRequest>(
        request: (id: number) => R,
        transfer: readonly TransferListItem[] = [],
    ): Promise<WorkerResult[R["type"]]> {
        if (this.#ended) return Promise.reject(this.#ended);
        const id = this.#nextId++;
        return new Promise((resolve, reject) => {
            if (this.#pending.size === 0) this.#worker.ref();
            // The worker answers each request with its own type's result, which
            // the reply's shape cannot say for itself.
            this.#pending.set(id, { resolve: resolve as Pending["resolve"], reject });
            this.#worker.postMessage(request(id), transfer);
        });
    }

    #settle(reply: WorkerReply): void {
        const pending = this.#pending.get(reply.id);
        if (!pending) return;
        this.#pending.delete(reply.id);
        if (this.#pending.size === 0) this.#worker.unref();
        if (reply.ok) {
            pending.resolve(reply.result);
            return;
        }
        const error = errorOf(reply.failure);
        if (error.code === "crashed") {
            this.#end(error);
            void this.#worker.terminate();
        }
        pending.reject(error);
    }

    #end(error: UDocError): void {
        if (this.#ended) return;
        this.#ended = error;
        for (const pending of this.#pending.values()) pending.reject(error);
        this.#pending.clear();
        this.#worker.unref();
        this.#settleClosed(error);
    }
}

/**
 * Fetch each URL a worker posts on `port` — a part of the remote document its
 * engine is blocked waiting for — through `fetch`, the global one unless an
 * embedder answers the URLs itself, and post the answer back, counting it in
 * `answered[0]` to wake the worker. The fetch happens here, on the embedder's
 * thread, because the worker's own event loop is stopped while it waits; here
 * it is asynchronous and blocks nothing.
 *
 * Nothing closes `port`: it closes with the worker's end, when the session's
 * thread goes.
 *
 * @internal Exported for the tests.
 */
export function answerFetches(
    port: MessagePort,
    answered: Int32Array,
    fetch: (url: string) => Promise<Uint8Array> = fetchWhole,
): void {
    port.on("message", (url: string) => {
        void fetch(url)
            .then(
                // Copied into a buffer of its own, whole, so it can be
                // transferred: a Node Buffer, as an embedder may answer with,
                // is a view into a pool shared with others, which can't be,
                // and its `slice` is a view too.
                (bytes): FetchAnswer => ({ ok: true, body: new Uint8Array(bytes).buffer }),
                (error: unknown): FetchAnswer => ({ ok: false, message: reasonOf(error) }),
            )
            .then((answer) => {
                port.postMessage(answer, answer.ok ? [answer.body] : []);
                Atomics.add(answered, 0, 1);
                Atomics.notify(answered, 0);
            });
    });
    // As with the thread: an idle session does not keep the process alive, and
    // a fetch in flight does.
    port.unref();
}

/**
 * Answer each font file a worker asks for on `port` from `cache`, which keeps
 * it for every session of the same `UDocNode` and fetches it only on a miss.
 * Unlike {@link answerFetches}, the worker is not blocked: it awaits the
 * answer, so nothing needs waking.
 *
 * Nothing closes `port`: it closes with the worker's end, when the session's
 * thread goes.
 */
function answerFontFiles(port: MessagePort, cache: FontCache): void {
    port.on("message", ({ id, url }: FontFileRequest) => {
        void cache
            .get(url)
            .then(
                // A copy: the cache keeps its own, and this one is transferred.
                (bytes): FontFileAnswer => ({ id, ok: true, body: bytes.slice().buffer }),
                (error: unknown): FontFileAnswer => ({ id, ok: false, message: reasonOf(error) }),
            )
            .then((answer) => port.postMessage(answer, answer.ok ? [answer.body] : []));
    });
    port.unref();
}

/**
 * Answer each file a tool asks for on `port` with what `readFile`, the host's,
 * reads at its path. The call that asks closes `port` once it's done.
 */
function answerFiles(port: MessagePort, readFile: (path: string) => Promise<Uint8Array>): void {
    port.on("message", ({ id, path }: FileRequest) => {
        void Promise.resolve()
            .then(() => readFile(path))
            .then(
                // A copy: the host keeps its own, and this one is transferred.
                (bytes): FileAnswer => ({ id, ok: true, body: new Uint8Array(bytes).buffer }),
                (error: unknown): FileAnswer => ({ id, ok: false, message: reasonOf(error) }),
            )
            .then((answer) => port.postMessage(answer, answer.ok ? [answer.body] : []));
    });
}

/** The whole body `url` answers with, or a throw saying why it didn't come. */
export async function fetchWhole(url: string): Promise<Uint8Array> {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
}

/**
 * What a server's failed answer says: its `{ error, message }` body, the code
 * its `error` — or, for a body that isn't one, its status, as `io`. The codes
 * udoc-server keeps of its own answer requests this side never makes, so what
 * comes back is one of the engine's.
 */
async function refusalOf(response: Response): Promise<UDocError> {
    const body = (await response.json().catch(() => undefined)) as { error?: unknown; message?: unknown } | undefined;
    const message = typeof body?.message === "string" ? `: ${body.message}` : "";
    const code = typeof body?.error === "string" ? (body.error as UDocErrorCode) : "io";
    return new UDocError(code, `HTTP ${response.status}${message}`);
}

/** What a failed fetch says. Node's own says only "fetch failed", and why beside it. */
function reasonOf(error: unknown): string {
    if (!(error instanceof Error)) return String(error);
    return error.cause instanceof Error ? `${error.message}: ${error.cause.message}` : error.message;
}

/** The {@link UDocError} `failure` crossed the thread boundary as. */
function errorOf({ code, message, detail }: WorkerFailure): UDocError {
    if (code === "crashed") return new UDocError(code, `the engine crashed, and the session is closed: ${message}`);
    return new UDocError(code, message, detail);
}
