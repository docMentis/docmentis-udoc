// The document in the docMentis editor, with the engine in the sandbox:
// joined to the document where the server shares it, for the person to edit
// beside the agent; or, where that can't be reached, on a copy that follows
// the agent's edits, for them to watch.

import type { ThemeMode, UDocEditor, UDocEditorOptions } from "@docmentis/udoc-editor";
import { createFor } from "@docmentis/udoc-editor/internal";

import type { ViewLicense, ViewPlace, ViewRemote } from "../protocol.ts";

export interface LiveViewOptions {
    readonly theme: ThemeMode;
    readonly locale?: string;
    /** Where the document is shared, for the person to edit it. */
    readonly remote?: ViewRemote;
    /** Where the engine is, or else it's loaded from jsDelivr. */
    readonly engine?: string;
    /** What the engine runs on, or else free mode. */
    readonly licensed?: ViewLicense | undefined;
    /** Whether it's in a browser tab, which can print and fill the screen as a sandbox can't. */
    readonly tab: boolean;
    /** Takes the document's file as the person downloads it: none where they can't. */
    readonly onDownload?: (file: File) => Promise<void>;
    /** Opens a link the person follows, where the page can't itself: a sandbox opens none. */
    readonly onLink?: (url: string) => void;
    /** Hears that where the person is, or what they've selected, has changed. */
    readonly onAttention: () => void;
    /** Hears each edit of the person's. */
    readonly onEdit: () => void;
}

/** How long joining the document may take, once it's open. */
const JOIN_MS = 15_000;

export class LiveView {
    readonly #editor: UDocEditor;
    /** The document joined, as the server knows it, and which edits it had in it when it was first opened. */
    #joined: { readonly id: string; readonly had: Uint8Array } | undefined;
    /** Whether the person can edit, joined to the document itself. */
    readonly shared: boolean;

    private constructor(editor: UDocEditor, shared: boolean) {
        this.#editor = editor;
        this.shared = shared;
    }

    /** Start the engine, in `container`. Rejects where the sandbox can't run it. */
    static async create(container: HTMLElement, options: LiveViewOptions): Promise<LiveView> {
        const { theme, locale, remote, engine, licensed, tab, onDownload, onLink, onAttention, onEdit } = options;
        const { domain, ...license }: Partial<ViewLicense> = licensed ?? {};
        const settings: UDocEditorOptions = {
            ...license,
            theme,
            ...(locale !== undefined ? { locale } : {}),
            ...(onLink ? { onLinkClick: onLink } : {}),
            // To watch at first, and go where the agent does.
            initialMode: "view",
            ...(engine !== undefined ? { wasm: { baseUrl: engine } } : {}),
            // The agent's copy is the one that's saved, so nothing is changed in one that isn't joined to it.
            ...(remote ? {} : { allowedModes: ["view"], enableAnnotation: false, enableFormFilling: false }),
            ...(onDownload ? { onDownload } : { showDownloadButton: false }),
            // What a sandbox stops a page from doing, or the client does itself.
            showPrintButton: tab,
            showFullscreenButton: tab,
            showThemeButton: false,
            activePanel: null,
        };
        const editor = await createFor(container, settings, domain);
        editor.on("selection:changed", ({ dragging }) => {
            if (!dragging) onAttention();
        });
        editor.on("visiblePages:changed", onAttention);
        editor.on("document:edited", onEdit);
        return new LiveView(editor, remote !== undefined);
    }

    /**
     * Open the document in `bytes`: its udoc package, which says what it is, or
     * its `file`, whose name says it where its bytes don't. A package given the
     * name of a CSV would be read as one.
     */
    open(bytes: Uint8Array, file: { filename?: string; format?: string } = {}): Promise<void> {
        return this.#editor.open(bytes, file);
    }

    /**
     * Open the document at `remote`, and join the agent on it. Rejects where it
     * can't. The same document joined again, as the server has started afresh,
     * has the edits the person has made that never reached the server before.
     */
    async join(remote: ViewRemote): Promise<void> {
        // …/documents/<id>/package
        const id = remote.package.split("/").at(-2)!;
        const before = this.#joined?.id === id ? this.#joined.had : undefined;
        const here = before && {
            patch: await this.#editor.patchSince(before),
            parts: await this.#editor.opaquePartsSince(before),
        };
        await this.#editor.openRemote(remote.package);
        if (here) await this.merge(here.patch, here.parts.length > 0 ? here.parts : undefined);
        else this.#joined = { id, had: await this.#editor.versionVector() };
        const heard: (() => void)[] = [];
        let late: ReturnType<typeof setTimeout> | undefined;
        try {
            await new Promise<void>((resolve, reject) => {
                heard.push(
                    this.#editor.on("collaboration:joined", () => resolve()),
                    this.#editor.on("collaboration:failed", ({ code, reason }) =>
                        reject(new Error(`the document can't be joined: ${code} ${reason}`)),
                    ),
                );
                late = setTimeout(() => reject(new Error("joining the document took too long")), JOIN_MS);
                this.#editor.joinRemoteCollaboration(remote.collaboration, remote.person);
            });
        } finally {
            clearTimeout(late);
            for (const off of heard) off();
        }
    }

    /** Join the document again, where the person has paused that: what they've edited meanwhile goes on. */
    resume(): void {
        this.#editor.resumeCollaboration();
    }

    /** Have what the person has typed in the document: the last keys, and what's still being typed into a cell. */
    async finishTyping(): Promise<void> {
        const { sheetView } = this.#editor;
        // To the view it's in already, which does just that.
        if (sheetView !== null) await this.#editor.setSheetView(sheetView);
        // The engine answers in order, so each key's edit has been heard of by then.
        await this.#editor.versionVector();
    }

    /** Give the person the document as a file, as the editor's own menu does. */
    download(): Promise<void> {
        return this.#editor.download();
    }

    /** Which edits this copy holds, for the server to send those it doesn't. */
    held(): Promise<Uint8Array> {
        return this.#editor.versionVector();
    }

    /** Whether this copy holds edits that a copy holding `held` doesn't. */
    async isAheadOf(held: Uint8Array): Promise<boolean> {
        const ahead = await this.#editor.patchSince(held);
        const nothing = await this.#editor.patchSince(await this.#editor.versionVector());
        return ahead.length > nothing.length;
    }

    /** Take in the agent's edits, the content of the pictures they put in first. */
    async merge(patch: Uint8Array | undefined, parts: Uint8Array | undefined): Promise<void> {
        if (parts) await this.#editor.mergeOpaqueParts(parts);
        if (patch) await this.#editor.merge(patch);
    }

    /** Offer no more editing: the document is nowhere to be saved from any more. */
    stop(): void {
        this.#editor.setMode("view");
        this.#editor.leaveCollaboration();
    }

    /** Where the person is, for another view to open there. */
    place(): ViewPlace {
        const { sheets, currentSheet, currentPage } = this.#editor;
        const sheet = sheets[currentSheet];
        return sheet ? { sheet: sheet.name } : { page: currentPage + 1 };
    }

    /** Whether the person sees `place` where they are: for cells, the sheet they're on. */
    async shows(place: ViewPlace): Promise<boolean> {
        if ("page" in place) {
            const here = await this.#pageOf(place);
            return this.#editor.visiblePages.some(({ page }) => page === here - 1);
        }
        const { sheets, currentSheet } = this.#editor;
        return sheets[currentSheet]?.name === place.sheet && place.range === undefined;
    }

    /** Go to `place`, where it's still there. */
    async goTo(place: ViewPlace): Promise<void> {
        if ("page" in place) {
            if (!(await this.shows(place))) this.#editor.goToPage((await this.#pageOf(place)) - 1);
            return;
        }
        await this.#editor.goToSheet(place.sheet);
        if (place.range === undefined) return;
        const { rects } = await this.#editor.getCellRects(place.range);
        const [first] = rects;
        if (first) await this.#editor.goToRect(first.page, first.rect);
    }

    /**
     * Where the person is and what they've selected, as get_editor_state tells
     * an agent who shares their editor: the ids and the numbers its tools take.
     * Nothing for a document of a type that has no such tool.
     */
    async attention(): Promise<object | undefined> {
        const tools = await this.#editor.listTools({ readOnly: true });
        if (!tools.some(({ name }) => name === "get_editor_state")) return undefined;
        const { editor } = (await this.#editor.callTool("get_editor_state", {}, { mode: "shared" })) as {
            editor?: object;
        };
        return editor;
    }

    /** The number a page or a slide has here, where the person may have put in slides the agent hasn't read of. */
    async #pageOf({ page, slide }: Extract<ViewPlace, { page: number }>): Promise<number> {
        if (slide === undefined || !this.shared) return page;
        const { slides } = (await this.#editor.callTool("get_structure", {}, { mode: "shared" })) as {
            slides?: { n: number; id: string }[];
        };
        return slides?.find(({ id }) => id === slide)?.n ?? page;
    }

    setTheme(theme: ThemeMode): void {
        this.#editor.setTheme(theme);
    }

    destroy(): void {
        this.#editor.destroy();
    }
}
