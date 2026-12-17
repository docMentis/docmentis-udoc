// The view in a tab of the person's browser, at the address of one document
// (src/server/links.ts), which it asks the server at over HTTP.

import { VIEW_TOOLS } from "../protocol.ts";
import type { ViewEnd } from "../protocol.ts";
import type { Host, HostEvents, HostLayout } from "./host.ts";

/** How long after each failure to reach the server it's tried again. It's on this computer, so it's there or it's gone. */
const RETRIES_MS = [300, 1000, 2000];

/** The document is open no more, or the server has ended, and the document with it. */
const GONE: { readonly status: ViewEnd } = { status: "gone" };

export class TabHost implements Host {
    readonly tab = true;
    readonly downloads = true;
    readonly engine: string;
    readonly #dark = matchMedia("(prefers-color-scheme: dark)");
    /** Whether the server has ended: another has another address. */
    #ended = false;

    /** In the page the server serves a tab, which says it has the engine at the path `engine`. */
    constructor(engine: string) {
        this.engine = new URL(engine, location.href).href;
    }

    get theme(): "light" | "dark" {
        return this.#dark.matches ? "dark" : "light";
    }

    get locale(): string {
        return navigator.language;
    }

    start(events: HostEvents): Promise<void> {
        this.#dark.addEventListener("change", () => events.change());
        events.show();
        return Promise.resolve();
    }

    async call(name: string, input: Record<string, unknown>): Promise<unknown> {
        const answer = await this.#ask(name, JSON.stringify(input));
        if (!answer || answer.status === 404) {
            if (name === VIEW_TOOLS.bytes) throw new Error("the rest of it is gone");
            return GONE;
        }
        const said = (await answer.json()) as { message?: string };
        if (!answer.ok) throw new Error(said.message ?? `${name}: HTTP ${answer.status}`);
        return said;
    }

    /** The server's answer, or nothing where there's no server any more. */
    async #ask(name: string, body: string): Promise<Response | undefined> {
        for (const pause of this.#ended ? [] : [...RETRIES_MS, undefined]) {
            try {
                return await fetch(`${location.pathname}/${name}`, {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body,
                });
            } catch (error) {
                console.debug("[docMentis]", error);
                if (pause !== undefined) await new Promise((resolve) => setTimeout(resolve, pause));
            }
        }
        this.#ended = true;
        return undefined;
    }

    layOut({ expand }: HostLayout): void {
        document.documentElement.dataset["theme"] = this.theme;
        document.body.dataset["mode"] = "fullscreen";
        expand.hidden = true;
    }

    expand(): void {}

    download(file: File): Promise<boolean> {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        // Once the click has started the download, not under it.
        setTimeout(() => URL.revokeObjectURL(link.href));
        return Promise.resolve(true);
    }

    leave(): void {}
}
