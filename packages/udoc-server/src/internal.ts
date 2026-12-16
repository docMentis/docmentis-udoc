// Internal API — for the docMentis packages built on this one, not for
// embedders. udoc-mcp names itself here, so the engine reports it in place of
// udoc-server, and works on the documents in its own process, past no route.

import type { Wrapper } from "@docmentis/udoc-node/internal";

import { serverEngine } from "./engine.ts";
import type { InProcess } from "./in-process.ts";
import { serverOn } from "./server.ts";
import type { UDocServer, UDocServerOptions } from "./server.ts";

export type { ImportOptions } from "./import.ts";
export type { InProcess, SyncOptions } from "./in-process.ts";

/**
 * The server `createUDocServer` builds, with the calls made on it in its own
 * process, whose engine reports `wrapper`, the docMentis package built on this
 * one.
 */
export function createUDocServerAs(options: UDocServerOptions, wrapper: Wrapper): UDocServer & InProcess {
    return serverOn(serverEngine(options, undefined, wrapper), options);
}
