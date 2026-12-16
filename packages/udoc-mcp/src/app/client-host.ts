// The view as an MCP App, in the sandbox a client shows it in: everything it
// asks for goes through that client.

import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import type { CallToolResult } from "@modelcontextprotocol/client";

import { VIEW_META } from "../protocol.ts";
import type { ViewStamp } from "../protocol.ts";
import type { Host, HostEvents, HostLayout } from "./host.ts";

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
        this.#app.addEventListener("toolresult", (result) => {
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
