import { UDocBase, UDocError } from "@docmentis/udoc-ui";
import type { FileFormat, LocalCollaborationServiceOptions, UDocEvents, UDocOptions } from "@docmentis/udoc-ui";
import type { BindingData, SearchMatch } from "@docmentis/udoc-wasm";
import { filledCopy, instanceFormat } from "./automation-copy.js";
import { createAs, startLocalCollaborationService, subscribeSelector } from "@docmentis/udoc-ui/internal";
import type { UIShell, Wrapper } from "@docmentis/udoc-ui/internal";
import { editMode } from "./edit-mode.js";
import type { EditMode } from "./edit-mode.js";
import type { Messages } from "./i18n/index.js";
import type { EditorMode } from "./mode.js";
import { replacesIn } from "./replace.js";
import { WRAPPER_VERSION } from "./version.js";
import { startRenderWorker } from "./worker/worker-source.js";
import { EDITOR_WRAPPER } from "./wrapper.js";

/** Options for {@link UDocEditor.create}: the common ones, and edit mode's. Every field is optional; each says its default. */
export interface UDocEditorOptions extends UDocOptions {
    /** Strings that replace the built-in ones, by key — the host's own wording,
     *  or a language the editor doesn't ship. Default none. */
    translations?: Partial<Messages>;
    /** The mode the editor opens in. Default `"edit"`. A document `"review"`
     *  isn't open to opens in `"edit"` where it's allowed, else in `"view"`. */
    initialMode?: EditorMode;
    /** The modes the user may switch between. Default every mode. The switcher
     *  offers `"review"` only with a Word document open, or none. */
    allowedModes?: readonly EditorMode[];
    /** Show the mode switcher. Default `true` when more than one mode is allowed. */
    showModeSwitch?: boolean;
    /** Show edit mode's per-page controls — the page-control rail
     *  (`udoc:page-actions`) and the insert-between-pages affordance
     *  (`udoc:page-insert`) — with the wider page spacing they sit in. Default
     *  `false`: a PDF's Page tab and thumbnails do the same work. */
    showPageControls?: boolean;
    /** Show the page ruler on paged documents. Default `true`;
     *  {@link UDocEditor.setShowRuler} changes it. */
    showRuler?: boolean;
}

/** The editor's event map: the common events, and edit mode's. Subscribe with {@link UDocEditor.on}. */
export interface UDocEditorEvents extends UDocEvents {
    /** Fires when the editor mode changes (via {@link UDocEditor.setMode} or the mode switcher). */
    "mode:changed": { mode: EditorMode; previousMode: EditorMode };
}

/** Options for {@link UDocEditor.generateToBytes}. */
export interface GenerateOptions {
    /** The format to save the instance as, one of the template's doc type's own.
     *  Default the template's own format, a PowerPoint template's (`"potx"`,
     *  `"potm"`, `"pot"`) as a presentation's (`"pptx"`, `"pptm"`, `"pptx"`),
     *  a Word template's (`"dotx"`, `"dotm"`, `"dot"`) as a document's
     *  (`"docx"`, `"docm"`, `"docx"`), and an OpenDocument template's
     *  (`"ott"`, `"otp"`, `"otg"`, `"ots"`), which isn't written yet, and a
     *  Pages or Numbers template's or a Keynote theme's (`"template"`,
     *  `"nmbtemplate"`, `"kth"`), which is never written, as the Office
     *  document of its doc type (`"docx"`, `"pptx"`, `"pptx"`, `"xlsx"`;
     *  `"docx"`, `"xlsx"`, `"pptx"`). */
    format?: FileFormat;
}

/** Builds an editor as `wrapper`; assigned in the class, the one place its constructor is reachable. */
let construct: (container: HTMLElement | null, options: UDocEditorOptions, wrapper: Wrapper) => Promise<UDocEditor>;

/**
 * Create an editor as {@link UDocEditor.create} does, whose license is checked
 * for `domain`, where there's one given, in place of the page's own. Exported
 * from the `./internal` entry only: which domain a page is on is never an
 * embedder's to say.
 */
export function createFor(
    container: HTMLElement | null,
    options: UDocEditorOptions,
    domain: string | undefined,
): Promise<UDocEditor> {
    return construct(container, options, { ...EDITOR_WRAPPER, domain });
}

/**
 * The document editor — construct it with {@link UDocEditor.create} and drive
 * it with `open` / `close` / `destroy`.
 */
export class UDocEditor extends UDocBase<UDocEditorEvents> {
    /** This package's version, from its `package.json`. */
    static readonly version: string = WRAPPER_VERSION;

    readonly #unsubscribeMode: () => void;
    readonly #editMode: EditMode;
    readonly #options: UDocEditorOptions;
    readonly #wrapper: Wrapper;

    static {
        construct = (container, options, wrapper) =>
            createAs(
                container,
                options,
                wrapper,
                startRenderWorker,
                () => editMode(options, wrapper),
                (shell, mode) => new UDocEditor(shell, mode, options, wrapper),
            );
    }

    private constructor(shell: UIShell, editMode: EditMode, options: UDocEditorOptions, wrapper: Wrapper) {
        super(shell);
        this.#editMode = editMode;
        this.#options = options;
        this.#wrapper = wrapper;
        this.#unsubscribeMode = subscribeSelector(
            shell.store,
            // The shell's mode is view, or edit or review mode, the editor's own.
            (s) => s.mode as EditorMode,
            (mode, previousMode) => this.emit("mode:changed", { mode, previousMode }),
        );
    }

    /**
     * Create an editor mounted into `container`. Spawns the render worker and loads
     * the WASM (async), the loading overlay covering the container meanwhile,
     * then mounts the UI; {@link preload} loads the WASM sooner. Rejects with
     * an `unsupported` `UDocError` on runtimes without OffscreenCanvas-in-worker
     * support.
     *
     * With `null` for `container` the editor is headless: it puts nothing on
     * the page, and you drive it by its calls alone, to change, render, export
     * and save documents in the browser. Nothing it does waits on a person:
     * `open` and `print` say what they do in place of asking.
     */
    static create(container: HTMLElement | null, options: UDocEditorOptions = {}): Promise<UDocEditor> {
        return construct(container, options, EDITOR_WRAPPER);
    }

    /**
     * Start a local collaboration service on the document in `bytes`, and
     * resolve with its id — the page's own udoc server for one document, for
     * editors in this page to {@link openLocal} and
     * {@link joinLocalCollaboration}.
     *
     * Editors that each {@link open} the same bytes can't collaborate: a
     * document's ids are minted as its parts load, so two editors that load
     * them in a different order hold different ids for the same content. The
     * service imports the document once, in a worker of its own, and keeps it
     * in the `.udoc` format, for every editor opening it to share; then it serves their
     * collaboration, as udoc-server serves one for a document it keeps. It ends
     * when the last editor joined to it leaves.
     *
     * Its session is started as an editor's is, under `options`: it rejects
     * when the license refuses it.
     */
    static startLocalCollaborationService(
        bytes: Uint8Array,
        options: LocalCollaborationServiceOptions = {},
    ): Promise<string> {
        return startLocalCollaborationService(bytes, options, EDITOR_WRAPPER);
    }

    /**
     * Generate an instance of the open template, filled with `data` —
     * `{ customer: { name: "Acme" } }` — and resolve with its bytes: as
     * `options.format`, else as the template's own format, a PowerPoint
     * template's as a presentation's, a Word template's as a document's. The
     * template — a deck or a Word document — stays as it is: it is saved as
     * it is now, opened headless with a worker of its own, and filled there, each
     * binding its text writes taking its value from `data`. The instance names
     * the template it came from, and carries none of its history.
     *
     * Rejects with an `invalidRequest` `UDocError` when the open document isn't
     * a template, and with a `notEntitled` one, before any copy is made, when
     * the license, or with none the permit, doesn't entitle the session to
     * `automation`.
     */
    async generateToBytes(data: BindingData, options: GenerateOptions = {}): Promise<Uint8Array> {
        // Asked of the engine, not read from the store: the shell reads its
        // copy again only once an open or an edit is done, so a call straight
        // after either would find the document as it was before.
        const automation = this.shell.getState().status === "ready" ? await this.#editMode.automation() : null;
        if (automation === null || !("template" in automation.role)) {
            throw new UDocError("invalidRequest", "generateToBytes: the open document isn't a template");
        }
        const state = this.shell.getState();
        if (!state.features.includes("automation")) {
            throw new UDocError("notEntitled", "generateToBytes: Not entitled to automation", {
                feature: "automation",
            });
        }
        const source =
            (state.sourceFormat as FileFormat | null) ?? (state.docType === "wordprocessing" ? "docx" : "pptx");
        const copy = await filledCopy(
            await this.shell.saveToBytes({ format: source }),
            null,
            this.#options,
            this.#wrapper,
            data,
        );
        try {
            return await copy.saveToBytes({ format: options.format ?? instanceFormat(source) });
        } finally {
            copy.destroy();
        }
    }

    /**
     * Insert the image file `bytes` as a picture on the current slide or PDF
     * page, centred and scaled down to fit, then selected — what the Image
     * button of a deck's Slide tab or a PDF's Page tab does with the file it asks
     * for — or, in a word document, at the caret, in the line, scaled down to
     * fit it, as its Text tab's Image does. `contentType` is the file's MIME
     * type (`image/png`, …); an empty one is read from the bytes' own
     * signature, which a PDF always reads. One committing edit (one undo
     * step). The image never enters the CRDT: it reaches a peer through
     * {@link opaquePartsSince}. Rejects for bytes no codec reads, and does
     * nothing in a document that's no presentation, PDF or word document.
     */
    insertImage(bytes: Uint8Array, contentType: string): Promise<void> {
        return this.#editMode.insertImage(bytes, contentType);
    }

    /**
     * Type `text` over each of `matches` — from {@link search} or {@link find}
     * — as one undo step, and resolve with how many it typed over: what the
     * Search panel's Replace All does with every match. Each replacement takes
     * the format of the first character it replaces, an empty `text` deletes
     * the matches, and in `"review"` mode they are tracked changes.
     *
     * A match names where its text was when it was found, so search again
     * after an edit: a match the document no longer holds, or whose text can't
     * be edited, is passed over. Rejects with an `unsupported` `UDocError` for
     * a document other than a Word document or a PowerPoint deck.
     */
    async replaceMatches(matches: readonly SearchMatch[], text: string): Promise<number> {
        const { status, docType } = this.shell.getState();
        if (status === "ready" && !replacesIn(docType)) {
            throw new UDocError("unsupported", `replaceMatches: a "${docType}" document takes no replacements`);
        }
        return this.#editMode.replaceMatches(matches, text);
    }

    /**
     * Show or hide the page ruler on paged documents (PDF / DOCX / PPTX). A
     * user preference; the ruler is additionally hidden automatically in
     * `"view"` mode (a reading pose needs no measurement chrome). A spreadsheet's
     * row/column headers are essential and never affected.
     */
    setShowRuler(visible: boolean): void {
        this.#editMode.setShowRuler(visible);
    }

    /** The current editor mode; `"mode:changed"` fires when it changes. */
    get mode(): EditorMode {
        return this.#editMode.currentMode();
    }

    /**
     * Switch the editor mode. Ignored if `mode` isn't in the configured
     * `allowedModes`, and for `"review"` with a document open that isn't a
     * Word document. Drives the toolbar's command set and pointer behavior.
     */
    setMode(mode: EditorMode): void {
        this.#editMode.setMode(mode);
    }

    /** Tear down components, listeners, and the render worker. */
    override destroy(): void {
        this.#unsubscribeMode();
        super.destroy();
    }
}
