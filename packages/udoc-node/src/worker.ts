// The worker thread that holds one document's session.
//
// One document, one worker, one wasm instance. The session's calls are
// synchronous and CPU-bound — composing and rasterizing a page holds the thread
// for as long as it takes — so they run here, off the embedder's event loop.
// And since a trap leaves an instance unusable, an instance per document means
// a document that brings the engine down takes nothing else with it.

import { readFile } from "node:fs/promises";
import { parentPort, workerData } from "node:worker_threads";
import type { MessagePort } from "node:worker_threads";

import {
    UDocError,
    createFontFetchMemory,
    fetchFontBinaries,
    initSync,
    officeCompatibleFontsAt,
    startSession,
} from "@docmentis/udoc-wasm";
import type {
    ExportOptions as EngineExportOptions,
    FontRequest,
    ProjectView,
    UDocType,
    UrlFont,
    WasmSession,
} from "@docmentis/udoc-wasm";
import { callTool, listTools, ToolError } from "@docmentis/udoc-tools";
import { addFormatWasmFor, formatWasmUrl } from "@docmentis/udoc-wasm/format-wasm";
import { bundledFontUrls, bundledFormatWasmUrls, bundledGeographyUrl } from "@docmentis/udoc-wasm/meta-url";

import { blockingFetch } from "./blocking-fetch.js";
import { deckLayoutOf, PROJECT_VIEWS, projectPlaneOf, viewIn } from "./paper.js";
import type {
    FileAnswer,
    FileRequest,
    FontFileAnswer,
    FontFileRequest,
    Opened,
    WorkerFailure,
    WorkerInit,
    WorkerReply,
    WorkerRequest,
} from "./protocol.js";
import type { ViewAsked } from "./view.js";

const init = workerData as WorkerInit;
initSync({ module: init.module });

const port = parentPort!;

/** The document's session, once `open` has started one. */
let session: WasmSession | null = null;
/** The session's viewer — the one it is built with, which every viewer verb
 *  names first. */
const VIEWER = 0;

/** The page limit that composes every page: the largest wasm32 `usize`. */
const WHOLE_DOCUMENT = 2 ** 32 - 1;

/** What the fulfiller remembers across this document's font orders: the css2
 *  responses it has read, and the files it has handed over. */
const fontMemory = createFontFetchMemory();

/** Where a font file is asked for, once the open has carried it: the session's
 *  side, which keeps the files for every document of its `UDocNode`. */
let fontFiles: MessagePort | null = null;
/** The font files asked for and not answered yet, by their request's id. */
const fontFilesPending = new Map<number, { resolve(body: ArrayBuffer): void; reject(error: Error): void }>();
let nextFontFileId = 1;

/** The request being handled, which the next one waits behind. */
let handling: Promise<void> = Promise.resolve();

port.on("message", (request: WorkerRequest) => {
    // One at a time. A call that composes waits for its fonts partway through,
    // and nothing else may touch the session while it does.
    handling = handling.then(async () => {
        const reply = await handle(request);
        // Saved or exported bytes are a fresh copy out of wasm memory, so their
        // buffer is this reply's alone to hand over.
        const transfer = reply.ok && reply.result instanceof Uint8Array ? [reply.result.buffer as ArrayBuffer] : [];
        port.postMessage(reply, transfer);
    });
});

async function handle(request: WorkerRequest): Promise<WorkerReply> {
    const { id } = request;
    try {
        switch (request.type) {
            case "open":
            case "openRemote":
                fontFiles = request.fontFiles;
                fontFiles.on("message", settleFontFile);
                // Permitted first, then the permit is spent on this document
                // whether or not it parses: one session, one permit, one document.
                // The countries a region map draws go in by URL, unlike the
                // fonts below: few documents have such a map, so only one that
                // does reads them, as `updateLayoutSettled` fills its request.
                session = await startSession(
                    init.config,
                    bundledFontUrls,
                    init.googleFontFamilies,
                    bundledGeographyUrl,
                );
                // The host's own fonts first: of two faces on one descriptor,
                // the first registered answers, so a host's face outranks the
                // package's — as in a browser, where the package's go in by URL
                // and every face given as bytes outranks those.
                registerHostFonts(session);
                // The office-compatible fonts are files beside the engine, not
                // inside it. By URL, nearly every office document would compose
                // once in a stand-in and again when they landed, so they go in
                // as bytes, before the document opens — each under its name, so
                // the engine unpacks only those the document uses.
                for (const { bytes, descriptor } of await officeCompatibleFonts()) {
                    session.registerLocalFont(bytes, descriptor);
                }
                if (request.type === "open") {
                    // A format the main wasm leaves out opens in its format wasm,
                    // and so does the RTF embedded in a DOCX.
                    await addFormatWasmFor(session, request.format, readFormatWasm, request.bytes);
                    session.open(request.bytes, {
                        format: request.format ?? null,
                        delimiter: request.delimiter ?? null,
                    });
                }
                // The session keeps the fetch: a page composed later may need a
                // part not fetched yet.
                else {
                    session.openRemote(request.url, blockingFetch(request.fetches), {
                        withOriginal: request.withOriginal,
                    });
                }
                return { id, ok: true, result: openedAs(session) };
            case "authenticate":
                // Not a second open: the permit was spent on this document by
                // the open that found it needs a password.
                if (!session) throw new UDocError("invalidRequest", "no document is open");
                // An encrypted OOXML package tells its doc type and format
                // only once it is decrypted.
                return { id, ok: true, result: session.authenticate(request.password) ? openedAs(session) : null };
            case "goToSheet": {
                const s = openedOf("goToSheet", "spreadsheet");
                s.goToPlane(VIEWER, planeOfSheet(s, request.sheet));
                return { id, ok: true, result: undefined };
            }
            case "setView": {
                const s = openedOf("the view", request.asked.docType);
                s.goToPlane(VIEWER, planeOfView(s, request.asked));
                return { id, ok: true, result: undefined };
            }
            case "pageCount": {
                const s = opened();
                // Nothing is known about a page until it is composed, so the
                // count is known only once every page is: compose them all. A
                // pass that falls short had a page fail, and then the count is
                // not known at all.
                if (!(await updateLayoutSettled(s, WHOLE_DOCUMENT))) {
                    throw new UDocError(
                        "malformed",
                        `the page count is unknown: a page failed to compose after ${s.firstUncomposedPage(VIEWER)} page(s)`,
                    );
                }
                return { id, ok: true, result: s.firstUncomposedPage(VIEWER) };
            }
            case "saveToBytes": {
                const s = opened();
                // A format the main wasm leaves out saves in its format wasm.
                await addFormatWasmFor(s, request.format, readFormatWasm);
                return {
                    id,
                    ok: true,
                    result: s.saveToBytes({
                        format: request.format,
                        strategy: request.strategy ?? null,
                        delimiter: request.delimiter ?? null,
                        breakSignatures: request.breakSignatures ?? false,
                    }),
                };
            }
            case "saveImpact": {
                const { format, strategy = null } = request;
                return { id, ok: true, result: opened().saveImpact({ format, strategy }) };
            }
            case "saveToPackage":
                return { id, ok: true, result: opened().saveToPackage({ version: request.version ?? null }) };
            case "exportToBytes": {
                const s = opened();
                const { sheets, view, paper = "letter" } = request.options ?? {};
                const options: EngineExportOptions = sheets ? { sheets: [...sheets] } : {};
                let plane = s.currentPlane(VIEWER);
                const docType = s.docType();
                if (docType === "presentation") {
                    s.presentation.setPrintSetup({ layout: deckLayoutOf(view ?? "normal") });
                } else if (docType === "project") {
                    s.project.setPrintSetup({ paper, timescale: "fitted" });
                    plane = projectPlaneOf(view ?? "task");
                    options.view = (view ?? "task") as ProjectView;
                }
                // The pages it prints on compose first, their fonts filled, so
                // none is drawn in the stand-in a font still on order is. The
                // export composes a workbook's sheets itself, whose fonts may be
                // new.
                await settled(s, () => s.printPageCount(plane));
                return { id, ok: true, result: await settled(s, () => s.exportToBytes(request.format, options)) };
            }
            case "setWatermarks":
                // Its fonts are fetched as the export that needs them composes.
                opened().setWatermarks(request.watermarks);
                return { id, ok: true, result: undefined };
            case "exportPageToBytes": {
                const s = opened();
                // A page is known only once composed, so compose through the one
                // asked for — not the whole document. If the pass finishes the
                // document short of it, the page doesn't exist.
                const complete = await updateLayoutSettled(s, request.index);
                const count = s.firstUncomposedPage(VIEWER);
                if (request.index >= count) {
                    if (complete) {
                        // Says what the document has, not which page was asked
                        // for: a host numbers pages its own way (the CLI from 1)
                        // and words the address itself.
                        const message = `the document has ${count} page(s)`;
                        return { id, ok: false, failure: { code: "notFound", message } };
                    }
                    throw new UDocError(
                        "malformed",
                        `page index ${request.index} is not composed: the document composed ${count} page(s)`,
                    );
                }
                const plane = s.currentPlane(VIEWER);
                return { id, ok: true, result: s.exportPageToBytes(plane, request.index, request.format) };
            }
            case "snapshot":
                return { id, ok: true, result: opened().snapshot() };
            case "cutLog":
                return { id, ok: true, result: opened().cutLog(request.version, request.minSavedBytes) ?? undefined };
            case "catchUp":
                opened().catchUp(request.logs, request.version);
                return { id, ok: true, result: undefined };
            case "baselineVersion":
                return { id, ok: true, result: opened().baselineVersion() };
            case "versionVector":
                return { id, ok: true, result: opened().versionVector() };
            case "patchSince":
                return { id, ok: true, result: opened().patchSince(request.peer) };
            case "merge":
                opened().mergePatch(request.patch);
                return { id, ok: true, result: undefined };
            case "opaquePartsSince":
                return { id, ok: true, result: opened().opaquePartsSince(request.peer) };
            case "mergeOpaqueParts":
                opened().mergeOpaqueParts(request.parts);
                return { id, ok: true, result: undefined };
            case "presence":
                return { id, ok: true, result: opened().presence() };
            case "mergePresence":
                opened().mergePresence(request.presence);
                return { id, ok: true, result: undefined };
            case "refreshPresence":
                opened().refreshPresence();
                return { id, ok: true, result: undefined };
            case "execute":
                return { id, ok: true, result: opened().execute(request.command) };
            case "listTools":
                return { id, ok: true, result: listTools(opened().docType()!, request.options) };
            case "callTool": {
                const s = opened();
                try {
                    return {
                        id,
                        ok: true,
                        result: {
                            output: await callTool(s, request.name, request.input, {
                                ...request.context,
                                settle: (signal) => settleForTool(s, signal),
                                ...(request.files ? { readFile: hostFiles(request.files) } : {}),
                            }),
                        },
                    };
                } catch (error) {
                    // The tool's own failure crosses as itself, with its code;
                    // any other, as any failure does.
                    if (!(error instanceof ToolError)) throw error;
                    return { id, ok: true, result: { toolError: { code: error.code, message: error.message } } };
                }
            }
            // A deck's or a Word document's automation, read from its model:
            // none for a plain one or any other document.
            case "automation": {
                const s = opened();
                const docType = s.docType();
                return {
                    id,
                    ok: true,
                    result:
                        docType === "presentation"
                            ? (s.presentation.model.automation.dump() ?? undefined)
                            : docType === "wordprocessing"
                              ? (s.wordprocessing.model.automation.dump() ?? undefined)
                              : undefined,
                };
            }
            case "bindings": {
                const s = opened();
                const docType = s.docType();
                return {
                    id,
                    ok: true,
                    result:
                        docType === "presentation"
                            ? s.presentation.model.automation.bindings()
                            : docType === "wordprocessing"
                              ? s.wordprocessing.model.automation.bindings()
                              : undefined,
                };
            }
        }
    } catch (error) {
        return { id, ok: false, failure: failureOf(error) };
    }
}

function opened(): WasmSession {
    if (!session) throw new UDocError("invalidRequest", "no document is open");
    // Said here, for every call, rather than as whichever call it was failing
    // for want of a document.
    if (session.needsPassword()) {
        throw new UDocError("passwordRequired", "the document needs a password: authenticate it first");
    }
    return session;
}

/** The format wasm `name`'s binary, read from beside the main wasm — a
 *  `file:` URL under Node. */
function readFormatWasm(name: string): Promise<Uint8Array> {
    return readFile(new URL(formatWasmUrl(bundledFormatWasmUrls, name)));
}

/** The office-compatible fonts `@docmentis/udoc-wasm` ships, read from its
 *  `dist/fonts/` — `file:` URLs under Node. */
function officeCompatibleFonts() {
    return Promise.all(
        officeCompatibleFontsAt(bundledFontUrls).map(async ({ url, descriptor }) => ({
            bytes: await readFile(new URL(url)),
            descriptor,
        })),
    );
}

/** Offer `s` the host's own fonts: bytes as they are, the rest by URL. */
function registerHostFonts(s: WasmSession): void {
    const urlFonts: UrlFont[] = [];
    for (const font of init.fonts) {
        if (font instanceof Uint8Array) s.registerLocalFont(font);
        else urlFonts.push(font);
    }
    s.registerUrlFonts(urlFonts);
}

/**
 * Compose through page `index`, {@link settled}. Whether the document composed
 * to its end, as `updateLayout` says it.
 */
function updateLayoutSettled(s: WasmSession, index: number): Promise<boolean> {
    return settled(s, () => s.updateLayout(VIEWER, { pages: { start: 0, limit: index } }));
}

/**
 * Run `compose`, then fill every font order its composing placed, and the
 * countries a region map asked for, and run it again, until none is left — so
 * what a call answers with is drawn in the document's fonts, never in the
 * stand-in a font still on order is drawn in, and its maps with their
 * countries. Resolves with what the last run returned.
 *
 * It ends: each settled order installs its font or retires its characters from
 * that vendor — putting the next one on order — a family's chain of vendors is
 * finite, and the countries are asked for once.
 */
async function settled<T>(s: WasmSession, compose: () => T): Promise<T> {
    let composed = compose();
    for (;;) {
        const orders = takeOrders(s);
        if (orders === undefined) return composed;
        // A round of nothing but refusals installed nothing, so there is
        // nothing to compose again; the next vendors are already on order.
        if (!installOrders(s, await fetchOrders(orders))) continue;
        // Re-shaping can move page breaks, so the page asked for may sit
        // beyond what is composed now.
        composed = compose();
    }
}

/**
 * A tool's wait for its layout to settle (`ToolContext.settle`): fill what its
 * composing put on order and install it, and whether anything was on order.
 * Past `signal` it waits no more, and what's in the air installs once it
 * lands, as a request of its own behind those waiting then.
 */
async function settleForTool(s: WasmSession, signal: AbortSignal): Promise<boolean> {
    const orders = takeOrders(s);
    if (orders === undefined || signal.aborted) {
        if (orders !== undefined) installLater(s, fetchOrders(orders));
        return false;
    }
    const fetched = fetchOrders(orders);
    const aborted = new Promise<undefined>((resolve) =>
        signal.addEventListener("abort", () => resolve(undefined), { once: true }),
    );
    const landed = await Promise.race([fetched, aborted]);
    if (landed === undefined) {
        installLater(s, fetched);
        return false;
    }
    installOrders(s, landed);
    return true;
}

/**
 * A tool's reading of the host's files (`ToolContext.readFile`): each asked for
 * on `files`, the port its call carried, which the host's side answers on and
 * closes once the call is done.
 */
function hostFiles(files: MessagePort): (path: string) => Promise<Uint8Array> {
    const pending = new Map<number, { resolve(file: Uint8Array): void; reject(error: Error): void }>();
    files.on("message", (answer: FileAnswer) => {
        const asked = pending.get(answer.id);
        pending.delete(answer.id);
        if (answer.ok) asked?.resolve(new Uint8Array(answer.body));
        else asked?.reject(new Error(answer.message));
    });
    let nextId = 1;
    return (path) => {
        const id = nextId++;
        return new Promise((resolve, reject) => {
            pending.set(id, { resolve, reject });
            files.postMessage({ id, path } satisfies FileRequest);
        });
    };
}

/** Install what `fetched` brings once it lands, as a request of its own: no order is left unanswered. */
function installLater(s: WasmSession, fetched: Promise<Fetched>): void {
    handling = handling.then(async () => {
        const landed = await fetched;
        if (session === s) installOrders(s, landed);
    });
}

/** What composing put on order: the font orders and the countries' URL. */
interface Orders {
    fonts: FontRequest[];
    geography: string | undefined;
}

/** What {@link Orders} brought: each font order's binaries, and the countries. */
interface Fetched {
    fonts: (readonly [id: number, binaries: Uint8Array[]])[];
    countries: Uint8Array | undefined;
}

/** What `s`'s composing put on order, taken: none where nothing is. */
function takeOrders(s: WasmSession): Orders | undefined {
    const fonts = s.takeFontRequests();
    const geography = s.takeGeographyRequest();
    return fonts.length === 0 && geography === undefined ? undefined : { fonts, geography };
}

/** Fetch what `orders` asks for: a font that can't be had answers with nothing. */
async function fetchOrders({ fonts, geography }: Orders): Promise<Fetched> {
    const [settled, countries] = await Promise.all([
        Promise.all(
            fonts.map(
                async (order) =>
                    [order.id, await fetchFontBinaries(order, fetchFont, fontMemory, init.googleFontEndpoint)] as const,
            ),
        ),
        // The package's own, a `file:` URL, read from disk.
        geography === undefined ? undefined : readFile(new URL(geography)),
    ]);
    return { fonts: settled, countries };
}

/**
 * Hand `s` what landed and lay its composed pages out again against it, once
 * for both: laying the pages out against the fonts lays the maps out against
 * the countries. Whether it laid them out again: a round of nothing but
 * refusals installed nothing.
 */
function installOrders(s: WasmSession, { fonts, countries }: Fetched): boolean {
    for (const [id, binaries] of fonts) s.completeFontRequest(BigInt(id), binaries);
    if (countries !== undefined) s.completeGeographyRequest(countries);
    if (fonts.some(([, binaries]) => binaries.length > 0)) s.refreshFonts();
    else if (countries !== undefined) s.refreshGeography();
    else return false;
    return true;
}

/** How the fulfiller fetches under Node: a `file:` URL — the package's fonts,
 *  or a host's — read from disk, which Node's `fetch` can't; a css2 stylesheet
 *  by `fetch`, each time; any other file from the cache every session of this
 *  document's `UDocNode` shares. */
async function fetchFont(url: string, requestInit?: RequestInit): Promise<Response> {
    if (url.startsWith("file:")) return new Response(await readFile(new URL(url)));
    if (url.startsWith(`${init.googleFontEndpoint}?`)) return fetch(url, requestInit);
    return new Response(await fetchCachedFont(url));
}

/** The font file at `url`, asked of the session's side, which keeps it. */
function fetchCachedFont(url: string): Promise<ArrayBuffer> {
    const files = fontFiles;
    if (!files) return Promise.reject(new Error("no document is open"));
    const id = nextFontFileId++;
    return new Promise((resolve, reject) => {
        fontFilesPending.set(id, { resolve, reject });
        files.postMessage({ id, url } satisfies FontFileRequest);
    });
}

/** Settle the font file `answer` is for. */
function settleFontFile(answer: FontFileAnswer): void {
    const pending = fontFilesPending.get(answer.id);
    if (!pending) return;
    fontFilesPending.delete(answer.id);
    if (answer.ok) pending.resolve(answer.body);
    else pending.reject(new Error(answer.message));
}

/** The session, its document a `docType`, which `what` is for. */
function openedOf(what: string, docType: UDocType): WasmSession {
    const s = opened();
    if (s.docType() !== docType) {
        throw new UDocError("invalidRequest", `${what} is for a ${docType} document, and this is a ${s.docType()} one`);
    }
    return s;
}

/** The plane sheet `sheet` of the open workbook shows on: in the view it was
 *  last shown in, or its file left it in. */
function planeOfSheet(s: WasmSession, sheet: number): number {
    const plane = s.spreadsheet.sheetPlane(VIEWER, sheet);
    if (plane === undefined) {
        throw new UDocError("invalidRequest", `there is no sheet at index ${sheet}, of ${s.planeCount() / 2}`);
    }
    return plane;
}

/** The plane that shows the open document, or the sheet a workbook shows, as `asked`. */
function planeOfView(s: WasmSession, asked: ViewAsked): number {
    switch (asked.docType) {
        case "wordprocessing":
            return viewIn({ pages: 0, pageless: 1 }, asked.view, "a Word document has no view");
        case "presentation": {
            const kinds = { normal: "slides", notesPage: "notesPages", slideMaster: "slideMasters" };
            const kind = viewIn(kinds, asked.view, "a deck has no view");
            const planes = Array.from({ length: s.planeCount() }, (_, plane) => plane);
            return planes.find((plane) => s.planeKind(plane) === kind)!;
        }
        case "spreadsheet": {
            // Each sheet's grid, then each sheet's paper, in the same order.
            const count = s.planeCount() / 2;
            const planes = { normal: 0, pageLayout: count };
            return (s.currentPlane(VIEWER) % count) + viewIn(planes, asked.view, "a worksheet has no view");
        }
        case "project": {
            // Each view's table, then the paper it prints on.
            const shown = s.currentPlane(VIEWER);
            const paper = s.printPlane(shown);
            const { view = PROJECT_VIEWS.find((known) => s.printPlane(projectPlaneOf(known)) === paper)! } = asked;
            const { layout = shown === paper ? "pageLayout" : "normal" } = asked;
            const plane = projectPlaneOf(view);
            return viewIn({ normal: plane, pageLayout: s.printPlane(plane) }, layout, "a schedule has no layout");
        }
    }
}

/** What `s`, just opened, opened as. */
function openedAs(s: WasmSession): Opened {
    const docType = s.docType();
    const needsPassword = s.needsPassword();
    if (docType === undefined && !needsPassword) {
        throw new UDocError("internal", "the document opened, but its doc type is unknown");
    }
    const sourceFormat = s.sourceFormat();
    return {
        ...(docType !== undefined ? { docType } : {}),
        ...(sourceFormat !== undefined ? { sourceFormat } : {}),
        fromPackage: s.fromPackage(),
        needsPassword,
        entitlements: s.entitlements(),
    };
}

/** `error` as it crosses to the session's side. A panic aborts, and an abort
 *  in wasm is a trap, which `UDocError.from` reads as `crashed`. */
function failureOf(error: unknown): WorkerFailure {
    const { code, message, detail } = UDocError.from(error);
    return { code, message, ...(detail && { detail }) };
}
