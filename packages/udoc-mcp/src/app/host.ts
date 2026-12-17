// What the view is in: a client's chat, as an MCP App (client-host.ts), or a
// tab of the person's browser (tab-host.ts).

import type { ViewStamp } from "../protocol.ts";

/** What the view hears of what it's in. */
export interface HostEvents {
    /** There's a document to show: the one `stamp` names, or a tab's own, which its address does. */
    show(stamp?: ViewStamp): void;
    /** There's none, for `why`. */
    fail(why: string): void;
    /** Its look or the room it gives has changed. */
    change(): void;
    /** The view is being taken down. */
    end(): void;
}

/** What the view has to lay out. */
export interface HostLayout {
    readonly bar: HTMLElement;
    /** The button for more room, which shows where there's more to be had. */
    readonly expand: HTMLElement;
    /** Whether there's nothing left to show but the bar. */
    readonly ended: boolean;
}

export interface Host {
    /** Whether it's a tab, with the window, the printer and the rest of what a page has. */
    readonly tab: boolean;
    /** Where the engine is, for a page that's sure to reach it there. */
    readonly engine?: string;
    readonly theme: "light" | "dark";
    readonly locale: string | undefined;
    /** Begin, telling `events` from here on. */
    start(events: HostEvents): Promise<void>;
    /** Ask the server for the answer to `name` (view-calls.ts). */
    call(name: string, input: Record<string, unknown>): Promise<unknown>;
    /** Take up its look, and the room it gives. */
    layOut(layout: HostLayout): void;
    /** Ask for more room. */
    expand(): void;
    /** Open a link the person follows, where the page can't itself. */
    openLink?(url: string): void;
    /** Whether a file reaches the person through {@link download}. */
    readonly downloads: boolean;
    /** Give the person `file` to keep, and resolve with whether they've taken it. */
    download(file: File): Promise<boolean>;
    /** Tell the model where the person is, in place of what it was told before, where the host carries that. */
    tell?(text: string): Promise<void>;
    /** Ask to be taken down. */
    leave(): void;
}
