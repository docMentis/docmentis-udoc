// The view as an MCP App, in the sandbox a client shows it in: everything it
// asks for goes through that client.

import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import type { CallToolResult } from "@modelcontextprotocol/client";

import { VIEW_META, VIEW_TOOLS } from "../protocol.ts";
import type { ViewFile, ViewStamp } from "../protocol.ts";
import type { Host, HostEvents, HostLayout } from "./host.ts";
import { base64 } from "./server-link.ts";

/** How long the person may take to say whether they want a file: the client asks them first. */
const ASKED_MS = 600_000;

/** What no file's name may have on one system or another, and what a URI gives a meaning of its own. */
const UNNAMEABLE = /[\\/:*?"<>|%#\p{Cc}]/gu;

/** How tall the app is in the conversation, where the client leaves it to it. */
const INLINE_HEIGHT = 560;

export class ClientHost implements Host {
    readonly tab = false;
    readonly #app = new App(
        { name: "docMentis", version: __VERSION__ },
        { availableDisplayModes: ["inline", "fullscreen"] },
        // What it holds scrolls, so its height is the app's to say (layOut).
        { autoResize: false },
    );
    /** What the model was last told of the person, for the same not to be told again. */
    #told = "";

    get theme(): "light" | "dark" {
        return this.#app.getHostContext()?.theme === "dark" ? "dark" : "light";
    }

    get locale(): string | undefined {
        return this.#app.getHostContext()?.locale;
    }

    async start(events: HostEvents): Promise<void> {
        let byFile = false;
        this.#app.addEventListener("toolinput", ({ arguments: given }) => {
            if (!given?.["file"]) return;
            byFile = true;
            void this.#openFile(given).then(
                (opened) => (opened.status === "open" ? events.show(opened) : events.fail(opened.why)),
                (error: unknown) => {
                    console.error("[docMentis]", String(error));
                    events.fail("This file didn't open.");
                },
            );
        });
        this.#app.addEventListener("toolresult", (result) => {
            // Opened by the app itself, as only its own calls are sure to say where the file is.
            if (byFile) return;
            const stamp = stampOf(result);
            if (stamp) events.show(stamp);
            // Nothing opened, and the agent has been told why.
            else if (result.isError) events.fail("This document didn't open.");
        });
        this.#app.addEventListener("toolcancelled", () => events.fail("Opening this document was stopped."));
        this.#app.addEventListener("hostcontextchanged", () => events.change());
        this.#app.onteardown = () => {
            events.end();
            return {};
        };
        await this.#app.connect();
    }

    /** Open the file the person chose, as the client names it to the app. */
    async #openFile(given: Record<string, unknown>): Promise<ViewFile> {
        return (await this.call(VIEW_TOOLS.file, given)) as ViewFile;
    }

    async call(name: string, input: Record<string, unknown>): Promise<unknown> {
        const { isError, content, structuredContent } = await this.#app.callServerTool({ name, arguments: input });
        if (isError || !structuredContent) {
            const said = content.find((block) => block.type === "text");
            throw new Error(said?.type === "text" ? said.text : `${name} gave no answer`);
        }
        return structuredContent;
    }

    layOut({ bar, expand, ended }: HostLayout): void {
        const { styles, displayMode, availableDisplayModes, containerDimensions, safeAreaInsets } =
            this.#app.getHostContext() ?? {};
        applyDocumentTheme(this.theme);
        if (styles?.variables) applyHostStyleVariables(styles.variables);
        if (styles?.css?.fonts) applyHostFonts(styles.css.fonts);

        const inline = displayMode === undefined || displayMode === "inline";
        document.body.dataset["mode"] = inline ? "inline" : "fullscreen";
        expand.hidden = ended || !inline || !availableDisplayModes?.includes("fullscreen");
        for (const side of ["top", "right", "bottom", "left"] as const) {
            document.documentElement.style.setProperty(`--inset-${side}`, `${safeAreaInsets?.[side] ?? 0}px`);
        }
        // A height the client sets is filled; one it leaves to the app is said.
        if (containerDimensions && "height" in containerDimensions) return;
        const most =
            (containerDimensions && "maxHeight" in containerDimensions && containerDimensions.maxHeight) || Infinity;
        const height = ended ? bar.offsetHeight + 2 : Math.min(INLINE_HEIGHT, most);
        void this.#app.sendSizeChanged({ height });
    }

    expand(): void {
        void this.#app.requestDisplayMode({ mode: "fullscreen" }).catch(() => {});
    }

    openLink(url: string): void {
        void this.#app.openLink({ url }).catch(() => {});
    }

    get downloads(): boolean {
        return this.#app.getHostCapabilities()?.downloadFile !== undefined;
    }

    async download(file: File): Promise<boolean> {
        // The client names it by the end of its URI.
        const uri = `file:///${file.name.replace(UNNAMEABLE, "_")}`;
        const blob = base64(new Uint8Array(await file.arrayBuffer()));
        const contents = [{ type: "resource" as const, resource: { uri, mimeType: file.type, blob } }];
        try {
            return (await this.#app.downloadFile({ contents }, { timeout: ASKED_MS })).isError !== true;
        } catch (error) {
            console.error("[docMentis]", String(error));
            return false;
        }
    }

    async tell(text: string): Promise<void> {
        if (text === this.#told || !this.#app.getHostCapabilities()?.updateModelContext) return;
        this.#told = text;
        await this.#app.updateModelContext({ content: text === "" ? [] : [{ type: "text", text }] }).catch(() => {});
    }

    leave(): void {
        void this.#app.requestTeardown().catch(() => {});
    }
}

/** Which document the result that mounted this app shows. A client that drops the `_meta` still gives its JSON. */
function stampOf({ _meta, content }: CallToolResult): ViewStamp | undefined {
    const stamp = _meta?.[VIEW_META] as ViewStamp | undefined;
    if (stamp) return stamp;
    const [first] = content;
    if (first?.type !== "text") return undefined;
    try {
        const { document, shown } = JSON.parse(first.text) as { document?: string; shown?: string };
        const named = document ?? shown;
        // Of no number the server gave, it's never the older of two.
        return named !== undefined ? { document: named, view: Number.MAX_SAFE_INTEGER } : undefined;
    } catch {
        return undefined;
    }
}
