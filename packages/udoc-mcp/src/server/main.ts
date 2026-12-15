#!/usr/bin/env node
// `udoc-mcp` — the MCP server on stdio, which a client starts and talks to.
//
// It runs the engine through `@docmentis/udoc-node`, licensed as the `udoc`
// command is: a key from `UDOC_LICENSE` (for the domain in `UDOC_DOMAIN`), or
// free usage. stdout is the protocol's, so anything said goes to stderr.

import process from "node:process";
import { parseArgs } from "node:util";

import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { UDocError } from "@docmentis/udoc-node";
import type { UDocNode } from "@docmentis/udoc-node";
import { createAs, engineOptionsFromEnvironment } from "@docmentis/udoc-node/internal";

import { Documents } from "./documents.ts";
import { createServer } from "./server.ts";
import { WRAPPER_VERSION } from "./version.ts";

const USAGE = `Usage: udoc-mcp

An MCP server on stdio, with which an AI agent opens, reads, edits, creates and
saves documents on this computer. An MCP client starts it: add it to one with
the command \`npx -y @docmentis/udoc-mcp\`.

Options:
  -h, --help        show this help
      --version     show the version

Environment:
  UDOC_LICENSE      commercial license key; without one, free usage, which
                    requires online authorization and anonymous usage reporting
  UDOC_DOMAIN       the domain that license is issued for
  UDOC_DISABLE_TELEMETRY
                    1 or true to stop reporting usage; honored only with a
                    license, and ignored in free usage
`;

function main(): void {
    let values;
    try {
        ({ values } = parseArgs({
            options: { help: { type: "boolean", short: "h" }, version: { type: "boolean" } },
        }));
    } catch (error) {
        console.error(`${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
        process.exitCode = 2;
        return;
    }
    if (values.help) {
        console.log(USAGE);
        return;
    }
    if (values.version) {
        console.log(WRAPPER_VERSION);
        return;
    }
    const options = engineOptionsFromEnvironment(process.env);
    // Compiled at the first open: a client starts every server it has, and
    // most conversations open no document.
    let engine: Promise<UDocNode> | undefined;
    const documents = new Documents(
        () => (engine ??= createAs(options, { name: "udoc-mcp", version: WRAPPER_VERSION })),
    );
    serveStdio(() => createServer(documents), { onerror: (error) => console.error(`[udoc-mcp] ${error.message}`) });
}

try {
    main();
} catch (error) {
    const { code, message } = UDocError.from(error);
    console.error(`error [${code}]: ${message}`);
    process.exitCode = 1;
}
