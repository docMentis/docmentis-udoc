// The engine the server opens each document with: a `UDocNode` of its own,
// built from the embedder's options, which tells the engine udoc-server is
// running it, so every permit request and usage event names udoc-server. The
// compiled engine is one per process (see `@docmentis/udoc-node`), so a
// server's own `UDocNode` costs it no more than its font cache.

import type { OpenOptions, OpenRemoteOptions, UDocNodeOptions, UDocSession } from "@docmentis/udoc-node";
import { createAs } from "@docmentis/udoc-node/internal";
import type { Wrapper } from "@docmentis/udoc-node/internal";

import { WRAPPER_VERSION } from "./version.ts";

/** What the server opens each document with: a `UDocNode`'s opens, as it calls them. Tests stand in a fake. */
export interface Engine {
    open(bytes: Uint8Array, options?: OpenOptions): Promise<UDocSession>;
    openRemote(url: string, options?: OpenRemoteOptions): Promise<UDocSession>;
}

/** This package, which a server's engine reports unless a package built on it names itself. */
const UDOC_SERVER: Wrapper = { name: "udoc-server", version: WRAPPER_VERSION };

/**
 * A `UDocNode` under `options`, running as `wrapper`, udoc-server unless
 * another is named, built by `create`: udoc-node's own, or a test's. It is
 * built in the background, so the server is built at once and its first open
 * waits for the engine; an engine that fails to build fails each open.
 */
export function serverEngine(
    options: UDocNodeOptions,
    create: (options: UDocNodeOptions, wrapper: Wrapper) => Promise<Engine> = createAs,
    wrapper: Wrapper = UDOC_SERVER,
): Engine {
    const udoc = create(options, wrapper);
    // Handled by each open, which rejects with it; unhandled until the first, it would end the process.
    udoc.catch(() => {});
    return {
        open: async (bytes, opened) => (await udoc).open(bytes, opened),
        openRemote: async (url, opened) => (await udoc).openRemote(url, opened),
    };
}
