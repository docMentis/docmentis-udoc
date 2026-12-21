// The embedder's entry point: who is running the engine, the fonts it offers,
// and the engine itself.

import type { FileFormat, GoogleFontFamily, SessionConfig, UrlFont } from "@docmentis/udoc-wasm";
import { CSS2_ENDPOINT } from "@docmentis/udoc-wasm/font-fulfill";

import { compileEngine } from "./engine.js";
import { FontCache } from "./font-cache.js";
import type { WorkerInit } from "./protocol.js";
import { UDocSession, fetchWhole } from "./session.js";
import { WRAPPER_VERSION } from "./version.js";

/**
 * What the engine is told about who is running it, under what license, and
 * which fonts it may draw with beyond a document's own. Every session started
 * through the same {@link UDocNode} carries it.
 */
export interface UDocNodeOptions {
    /** Commercial license key, verified locally. Absent is free mode, where on
     *  every {@link UDocNode.open} the engine activates with a free permit from
     *  docMentis and reports usage. */
    license?: string;
    /** The domain the license is issued for. A browser host has a page to read
     *  it from and a Node host does not, so here it is declared. Defaults to
     *  `"unknown"`. */
    domain?: string;
    /** Ask for usage not to be reported. Honored only with a license;
     *  otherwise ignored. */
    disableTelemetry?: boolean;
    /** An id for each user, so usage attributes to one user across sessions:
     *  a random one, never a name or an email address. Without one, usage
     *  attributes to the domain. */
    distinctId?: string;

    /** Fonts of the host's own, offered to every document — each a font
     *  file's bytes or a {@link UrlFont}, fetched once a document's text asks
     *  for it; a `file:` URL is read from disk. Default none. */
    fonts?: ReadonlyArray<Uint8Array | UrlFont>;
    /** Fetch from Google Fonts the families a document names that no font of
     *  its own or the host's ({@link fonts}) covers. `false` offers no Google
     *  font family at all, so nothing is ever asked of Google. Default `true`. */
    enableGoogleFonts?: boolean;
    /** The Google font families offered, each its name, the `[bold, italic]`
     *  faces Google serves for it and its subsets — to narrow the catalog
     *  `@docmentis/udoc-wasm` ships (`GOOGLE_FONT_CATALOG`), extend it or keep it
     *  current. Ignored when {@link enableGoogleFonts} is `false`. Default that
     *  catalog. */
    googleFontFamilies?: GoogleFontFamily[];
    /** Where the Google Fonts css2 API is asked for a family's faces — a
     *  mirror's, for a host that can't or won't reach Google. The font files
     *  are fetched from the URLs its `@font-face` blocks give, so a mirror that
     *  also stands in for `fonts.gstatic.com` rewrites them. An absolute URL.
     *  Ignored when {@link enableGoogleFonts} is `false`. Default
     *  `https://fonts.googleapis.com/css2`. */
    googleFontEndpoint?: string | URL;
    /** Bytes of downloaded font files kept for every session to reuse — a
     *  Google font's files and each {@link UrlFont} fetched over the network —
     *  the least recently used dropped first. `0` keeps none. Default 64 MiB. */
    fontCacheSize?: number;
}

/** Options for {@link UDocNode.open}. Every field is optional; each says its default. */
export interface OpenOptions {
    /** The document's format, which skips detection. Default detected, a
     *  `.udoc` file's included. */
    format?: FileFormat;
    /** The character a CSV's fields are split by, `";"`, `"|"`, …. Default
     *  the comma, semicolon, tab or vertical bar that splits the first records
     *  alike, else the one that splits the first into the most fields. No
     *  other format takes one. */
    delimiter?: string;
}

/** Options for {@link UDocNode.openRemote}. Every field is optional; each says its default. */
export interface OpenRemoteOptions {
    /** What answers each URL the session fetches, with the whole body, as the
     *  route serves it — how udoc-server opens a session over the store it
     *  keeps, with no request to itself. Default the global `fetch`. */
    fetch?: (url: string) => Promise<Uint8Array>;
    /** Whether the session is the one its host keeps the original for:
     *  `saveToBytes` can then write over that file by `"delta"` or
     *  `"incremental"`. `fetch` also answers `…/original-id-map`,
     *  `…/modified-part-ids` and `…/removed-part-ids`, each as the package's
     *  JSON, or empty for none, and `…/original`, as the file, which is asked
     *  for only when a save needs it. None of these is deflated, and no
     *  udoc-server route serves them. Default `false`. */
    withOriginal?: boolean;
}

/**
 * A docMentis package running the engine: its name and version, which every
 * permit request and usage event reports. Only the docMentis packages name
 * one, never an embedder.
 */
export interface Wrapper {
    name: string;
    version: string;
}

/** This package, which a `UDocNode` reports unless a package built on it names itself. */
const UDOC_NODE: Wrapper = { name: "udoc-node", version: WRAPPER_VERSION };

/** Builds a `UDocNode` as `wrapper`; assigned in the class, the one place its constructor is reachable. */
let construct: (options: UDocNodeOptions, wrapper: Wrapper) => Promise<UDocNode>;

/**
 * Compile the bundled engine (once per process) and return a `UDocNode` for
 * it that reports `wrapper`, the docMentis package built on this one, in place
 * of udoc-node. Exported from the `./internal` entry only: the wrapper is a
 * docMentis package's to declare, never an embedder's option.
 */
export function createAs(options: UDocNodeOptions, wrapper: Wrapper): Promise<UDocNode> {
    return construct(options, wrapper);
}

/** The bytes of font files kept when {@link UDocNodeOptions.fontCacheSize} is absent. */
const FONT_CACHE_SIZE = 64 * 1024 * 1024;

/**
 * The udoc engine in this process: the host's identity, and the compiled
 * engine every session instantiates. Build one per host identity and open as
 * many documents through it as needed — each is a session of its own, on a
 * thread of its own.
 */
export class UDocNode {
    readonly #module: WebAssembly.Module;
    readonly #config: SessionConfig;
    readonly #fonts: ReadonlyArray<Uint8Array | UrlFont>;
    /** `[]` with Google Fonts off; `undefined` keeps the catalog `startSession` offers. */
    readonly #googleFontFamilies: GoogleFontFamily[] | undefined;
    readonly #googleFontEndpoint: string;
    /** The font files every session opened here shares. */
    readonly #fontCache: FontCache;

    static {
        construct = async (options, wrapper) => new UDocNode(await compileEngine(), options, wrapper);
    }

    private constructor(module: WebAssembly.Module, options: UDocNodeOptions, wrapper: Wrapper) {
        this.#module = module;
        this.#config = {
            domain: options.domain ?? "unknown",
            wrapper: wrapper.name,
            wrapperVersion: wrapper.version,
            ...(options.license !== undefined ? { license: options.license } : {}),
            ...(options.distinctId !== undefined ? { distinctId: options.distinctId } : {}),
            disableTelemetry: options.disableTelemetry ?? false,
        };
        this.#fonts = [...(options.fonts ?? [])];
        this.#googleFontFamilies = options.enableGoogleFonts === false ? [] : options.googleFontFamilies;
        this.#googleFontEndpoint =
            options.googleFontEndpoint === undefined ? CSS2_ENDPOINT : new URL(options.googleFontEndpoint).href;
        this.#fontCache = new FontCache(options.fontCacheSize ?? FONT_CACHE_SIZE, fetchWhole);
    }

    /** Compile the bundled engine (once per process) and return a `UDocNode` for it. */
    static async create(options: UDocNodeOptions = {}): Promise<UDocNode> {
        return construct(options, UDOC_NODE);
    }

    /**
     * Open a document from its bytes in a session of its own, as
     * {@link OpenOptions} says: its format, detected unless given, and the
     * delimiter a CSV's fields are split by.
     *
     * Starts the session first, so this is where a license is checked and,
     * without one, where a permit is spent — on this document, whether or not
     * it then parses. Rejects with a `UDocError`: a licensing code when the
     * engine refuses, or the engine's own when the bytes don't open.
     *
     * A PDF, or a Word, PowerPoint, Excel, OpenDocument, Pages, Numbers or
     * Keynote file, that needs a password opens waiting for one: the
     * session's `needsPassword` says so, and its `authenticate` takes the
     * password.
     */
    open(bytes: Uint8Array, options?: OpenOptions): Promise<UDocSession>;
    /** @deprecated Pass the format and the delimiter as {@link OpenOptions}: `open(bytes, { format, delimiter })`. */
    open(bytes: Uint8Array, format?: FileFormat, delimiter?: string): Promise<UDocSession>;
    open(bytes: Uint8Array, options?: OpenOptions | FileFormat, delimiter?: string): Promise<UDocSession> {
        const opened = typeof options === "object" && options !== null ? options : { format: options, delimiter };
        return UDocSession.open(this.#init(), this.#fontCache, bytes, opened.format, opened.delimiter);
    }

    /**
     * Open the package a server keeps at `url` in a session of its own, without
     * downloading it — `url` is its package resource, udoc-server's
     * `…/documents/{id}/package`, and absolute. Each part is fetched the first
     * time the document needs it, as {@link OpenRemoteOptions} says: the open
     * fetches the few it starts from, and a call that composes a page fetches
     * that page's, rejecting if one can't be fetched.
     *
     * A remote open is an open: this is where a license is checked and, without
     * one, where a permit is spent. Rejects with a `UDocError`: a licensing code
     * when the engine refuses, or the engine's own when the package can't be
     * fetched or read.
     */
    openRemote(url: string, options?: OpenRemoteOptions): Promise<UDocSession>;
    /** @deprecated Pass `fetch` and `withOriginal` as {@link OpenRemoteOptions}: `openRemote(url, { fetch, withOriginal })`. */
    openRemote(
        url: string,
        fetch?: (url: string) => Promise<Uint8Array>,
        options?: { withOriginal?: boolean },
    ): Promise<UDocSession>;
    openRemote(
        url: string,
        options?: OpenRemoteOptions | ((url: string) => Promise<Uint8Array>),
        legacy?: { withOriginal?: boolean },
    ): Promise<UDocSession> {
        const opened =
            typeof options === "object" && options !== null
                ? options
                : { fetch: options, withOriginal: legacy?.withOriginal };
        return UDocSession.openRemote(this.#init(), this.#fontCache, url, opened.fetch, opened.withOriginal);
    }

    /** What a session's worker starts with. */
    #init(): WorkerInit {
        return {
            module: this.#module,
            config: this.#config,
            fonts: this.#fonts,
            ...(this.#googleFontFamilies !== undefined ? { googleFontFamilies: this.#googleFontFamilies } : {}),
            googleFontEndpoint: this.#googleFontEndpoint,
        };
    }
}
