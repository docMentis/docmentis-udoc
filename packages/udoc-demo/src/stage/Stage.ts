import { UDocEditor, UDocError } from "@docmentis/udoc-editor";
import type { UDocBase, UDocEditorOptions, WasmLocateOptions } from "@docmentis/udoc-editor";
import { UDocViewer } from "@docmentis/udoc-viewer";
import { h } from "../dom.js";
import type { Theme } from "../theme.js";
import type { Mode, OpenDoc } from "../types.js";
import { aiPanel } from "./AiPanel.js";
import { chatResizer } from "./ChatResizer.js";

/**
 * Where the engine is. A build leaves it out (see `vite.config.ts`) for its
 * host to serve beside it, at `udoc-wasm/` laid out as `@docmentis/udoc-wasm`'s
 * `dist/`, else it loads from jsDelivr; dev serves the installed engine.
 */
const ENGINE: WasmLocateOptions = import.meta.env.PROD ? { baseUrl: "./udoc-wasm/" } : {};

/**
 * The stage: everything to the right of the sidebar. Owns the editor host(s)
 * and rebuilds the body whenever the mode or open document changes — one
 * viewer for View, one editor for Edit, two synced editors for Co-edit, and for
 * Co-edit with AI the user's editor beside the AI panel, the AI's own editor
 * headless behind it. Hosts are always framed with the viewer-demo padding +
 * shadow (square corners).
 */
export class Stage {
    readonly el: HTMLElement;
    #mode: Mode | null = null;
    #doc: OpenDoc | null = null;
    #editors: UDocBase[] = [];
    #teardownSync: (() => void) | null = null;
    #gen = 0;
    #theme: Theme;
    /** The options the Options dialog set, on top of each mode's own. */
    #options: UDocEditorOptions = { showDeveloperButton: true, enablePointerSharing: true, wasm: ENGINE };

    constructor(
        private readonly onError: (message: string) => void,
        initialTheme: Theme,
    ) {
        this.#theme = initialTheme;
        this.el = h("div", { class: "stage" });
    }

    /** Apply the demo theme to every live editor (and remember it for rebuilds). */
    setTheme(theme: Theme): void {
        this.#theme = theme;
        this.#editors.forEach((ed) => ed.setTheme(theme));
    }

    /**
     * Set editor options, remembered for rebuilds. One the editor has a setter
     * for is applied to the live editors by `apply`; any other is read only at
     * create, so the editors are rebuilt on the open document.
     */
    async setOptions(options: UDocEditorOptions, apply?: (editor: UDocBase) => void): Promise<void> {
        this.#options = { ...this.#options, ...options };
        if (apply) this.#editors.forEach(apply);
        else await this.#rebuild();
    }

    get mode(): Mode | null {
        return this.#mode;
    }

    get docName(): string | null {
        return this.#doc?.name ?? null;
    }

    /** Switch mode, rebuilding the editor hosts (no-op if already in `mode`). */
    async setMode(mode: Mode): Promise<void> {
        if (this.#mode === mode) return;
        this.#mode = mode;
        await this.#rebuild();
    }

    /**
     * Open a document and remember it for rebuilds. Switching from one document
     * to another rebuilds the editor host(s) from scratch — a fresh editor per
     * document, so no engine or view state leaks across documents. The first
     * open reuses the editor `setMode` just built (no document loaded yet), so
     * boot doesn't spin up a second worker. In View, a `slideShow` document's
     * show then starts, over the viewer's own box; a rebuild, for a mode or an
     * option, doesn't start it again.
     */
    async openDoc(doc: OpenDoc): Promise<void> {
        const switching = this.#doc !== null;
        this.#doc = doc;
        if (switching) {
            await this.#rebuild();
        } else {
            const editors = this.#editors;
            const service = await this.#openIn(editors, doc);
            if (this.#editors === editors) this.#syncEditors(editors, service);
        }
        if (doc.slideShow && this.#doc === doc && this.#mode === "view") {
            this.#editors[0]?.startSlideShow({ fill: "container" });
        }
    }

    async #rebuild(): Promise<void> {
        const gen = ++this.#gen;
        this.#teardownEditors();

        // Single-host modes that fill the stage on their own (Edit, View); the
        // others pair the host with a second pane (the AI panel, a co-edit host).
        const isSplit = this.#mode === "ai" || this.#mode === "coedit";
        // hosts[0] is always the user's editor; Co-edit adds a second.
        const hosts: HTMLElement[] = [];
        // Co-edit splits the stage in half, its two editors alike; Co-edit
        // with AI gives the document the room, the AI panel docked beside it.
        const body = h("div", {
            class: isSplit ? (this.#mode === "ai" ? "stage-split stage-ai" : "stage-split") : "stage-single",
        });

        const visibleHostCount = this.#mode === "coedit" ? 2 : 1;
        for (let i = 0; i < visibleHostCount; i++) {
            const host = h("div", { class: "editor-host" });
            hosts.push(host);
            body.appendChild(h("div", { class: "editor-pane" }, host));
        }

        this.el.replaceChildren(body);

        const options = this.#options;
        const create = (host: HTMLElement | null): Promise<UDocBase> =>
            this.#mode === "view" ? UDocViewer.create(host, options) : UDocEditor.create(host, options);
        // Co-edit with AI adds the AI's own editor, headless: it edits the
        // user's document as Co-edit's second editor does, through the
        // collaboration, on what the AI panel's tools call.
        const creating = (this.#mode === "ai" ? [...hosts, null] : hosts).map(create);
        if (this.#mode === "ai") {
            const panel = aiPanel(creating[1]!, creating[0]!);
            body.append(chatResizer(body, panel), panel);
        }

        let editors: UDocBase[];
        try {
            editors = await Promise.all(creating);
        } catch (err) {
            if (gen !== this.#gen) return;
            const what = this.#mode === "view" ? "viewer" : "editor";
            console.error(`udoc: failed to start the ${what}`, err);
            this.onError(
                err instanceof UDocError && err.code === "unsupported"
                    ? `This browser is unsupported. The udoc ${what} needs OffscreenCanvas (Safari 16.4+, or a current Chrome/Firefox).`
                    : import.meta.env.DEV
                      ? "Failed to load the udoc WASM engine. Run `npm install` — and `just build-wasm` in a linked engine checkout — then reload."
                      : `The ${what} couldn't load. Reload the page to try again.`,
            );
            return;
        }

        // A newer rebuild superseded us mid-create — discard what we built.
        if (gen !== this.#gen) {
            editors.forEach((ed) => ed.destroy());
            return;
        }

        this.#editors = editors;
        editors.forEach((ed) => ed.setTheme(this.#theme));
        const doc = this.#doc;
        const service = doc ? await this.#openIn(editors, doc) : undefined;
        if (gen !== this.#gen) return;
        this.#syncEditors(editors, service);
    }

    /**
     * Open `doc` in `editors`, from its source. The two editors of Co-edit,
     * and the user's and the AI's of Co-edit with AI, open it through a local
     * collaboration service instead — each opening the bytes itself would
     * mint ids of its own — and this resolves with its id.
     */
    async #openIn(editors: UDocBase[], doc: OpenDoc): Promise<string | undefined> {
        // A web page or an online video has nothing to co-edit: each editor
        // opens it, but for the AI's, which, headless, has nowhere to show it.
        if ((this.#mode !== "coedit" && this.#mode !== "ai") || doc.viewOnly) {
            await Promise.all(
                (this.#mode === "ai" ? editors.slice(0, 1) : editors).map((ed) =>
                    ed.open(doc.source, { filename: doc.name, ...(doc.format && { format: doc.format }) }),
                ),
            ).catch(openFailed);
            return undefined;
        }
        // The service loads the whole document before either editor can open
        // it, which takes longer than an open in View or Edit: the stage says
        // so until both have.
        const preparing = preparingOverlay();
        this.el.appendChild(preparing);
        try {
            let service: string;
            try {
                service = await UDocEditor.startLocalCollaborationService(await bytesOf(doc.source), {
                    filename: doc.name,
                    wasm: ENGINE,
                });
            } catch (err) {
                console.error("udoc: failed to start a local collaboration service", err);
                this.onError(`Co-edit could not start: ${(err as Error).message}`);
                return undefined;
            }
            await Promise.all(editors.map((ed) => ed.openLocal(service))).catch(openFailed);
            return service;
        } finally {
            preparing.remove();
        }
    }

    /**
     * Join `editors`, just opened from the local collaboration service
     * `service`, to its collaboration, each named (see `COEDIT_NAMES`) so the
     * other flags its selection with a readable label. Editors opened from
     * their source, `service` undefined, join none.
     */
    #syncEditors(editors: UDocBase[], service: string | undefined): void {
        this.#teardownSync?.();
        this.#teardownSync = null;
        if (service === undefined) return;
        const offs = editors.flatMap((ed, i) => {
            const name = this.#mode === "ai" && i === 1 ? AI_NAME : COEDIT_NAMES[i]!;
            const listening = [
                ed.on("collaboration:joined", () => console.info(`udoc: ${name} joined the collaboration`)),
                ed.on("collaboration:interrupted", ({ code, reason }) =>
                    console.warn(`udoc: ${name}'s collaboration was interrupted (${reason || code}); rejoining`),
                ),
                ed.on("collaboration:failed", ({ code, reason }) =>
                    this.onError(`The collaboration failed: ${reason || `the connection closed (${code})`}`),
                ),
            ];
            ed.joinLocalCollaboration(service, name);
            return listening;
        });
        this.#teardownSync = () => {
            offs.forEach((off) => off());
            editors.forEach((ed) => ed.leaveCollaboration());
        };
    }

    #teardownEditors(): void {
        this.#teardownSync?.();
        this.#teardownSync = null;
        this.#editors.forEach((ed) => ed.destroy());
        this.#editors = [];
    }
}

/** Co-edit's editors' names, in the order the stage builds them: the user's first. */
const COEDIT_NAMES = ["Alex", "Robin"];

/** The AI's editor's name in Co-edit with AI, which the user's shows on its selection. */
const AI_NAME = "Claude";

/**
 * What covers the stage while Co-edit prepares its document: a running bar,
 * and why it takes a while. Shown only once it has (see `.stage-preparing`).
 */
function preparingOverlay(): HTMLElement {
    return h(
        "div",
        { class: "stage-preparing", role: "status", "aria-live": "polite" },
        h("div", { class: "preparing-title" }, "Preparing co-editing"),
        h("div", { class: "preparing-track" }, h("div", { class: "preparing-fill" })),
        h(
            "div",
            { class: "preparing-hint" },
            "Loading the whole document into the collaboration service both editors share",
        ),
    );
}

/** A document that didn't open: the editor shows why itself, so the stage only logs it. */
/** The bytes of `source`, which a local collaboration service opens: a file read, a URL fetched. */
async function bytesOf(source: OpenDoc["source"]): Promise<Uint8Array> {
    if (source instanceof Uint8Array) return source;
    if (source instanceof Blob) return new Uint8Array(await source.arrayBuffer());
    const res = await fetch(source);
    if (!res.ok) throw new Error(`fetch ${source} → ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
}

function openFailed(err: unknown): void {
    console.error("udoc: the document didn't open", err);
}
