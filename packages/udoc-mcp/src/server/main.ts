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

import { agentCopyCalls, agentTools } from "./agent-tools.ts";
import { Copies } from "./copies.ts";
import { DocumentServer } from "./document-server.ts";
import { Documents } from "./documents.ts";
import { KeptDocuments } from "./kept-documents.ts";
import { Links } from "./links.ts";
import { createServer } from "./server.ts";
import { WRAPPER_VERSION } from "./version.ts";
import { viewCopyCalls } from "./view-calls.ts";
import { Views } from "./views.ts";
import { Whereabouts } from "./whereabouts.ts";

/** How long the last edits may take to be kept as a client ends the process. */
const SETTLE_MS = 1500;

const USAGE = `Usage: udoc-mcp

An MCP server on stdio, with which an AI agent opens, reads, edits, creates and
saves documents on this computer. An MCP client starts it: add it to one with
the command \`npx -y @docmentis/udoc-mcp\`.

Options:
  -h, --help        show this help
      --version     show the version

Environment:
  UDOC_LICENSE      commercial license key; without one, free mode, where the
                    engine activates online each time a document opens and
                    reports usage
  UDOC_DOMAIN       the domain that license is issued for
  UDOC_DISABLE_TELEMETRY
                    1 or true to stop reporting usage; honored only with a
                    license, and ignored in free mode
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
    // Built for the first file that needs it, as few do: the document server has an engine of its own.
    let engine: Promise<UDocNode> | undefined;
    // A license that has usage unreported covers this end, not the app's engine,
    // whose page no license names.
    const pictures = options.license !== undefined && options.disableTelemetry === true;
    const kept = new KeptDocuments();
    const server = new DocumentServer(options, kept.packages);
    const copies = new Copies(server);
    const documents = new Documents(
        server,
        () => (engine ??= createAs(options, { name: "udoc-mcp", version: WRAPPER_VERSION })),
        kept,
    );
    const views = new Views(documents, { pictures });
    const links = new Links(documents, views, server);
    const whereabouts = new Whereabouts(documents, copies);
    const found = { whereabouts, links, announce: () => copies.announce() };
    links.answerCopies(copies, [...viewCopyCalls(views), ...agentCopyCalls(agentTools(documents, views, found))]);
    process.once("exit", () => {
        copies.close();
        documents.leave();
        server.close();
    });
    // A client ends the process by a signal, or says no more to it: what the person did last is kept first.
    const leave = () => {
        setTimeout(() => process.exit(), SETTLE_MS);
        void documents
            .settle()
            .then(() => server.settle())
            .finally(() => process.exit());
    };
    for (const event of ["beforeExit", "SIGINT", "SIGTERM", "SIGHUP"] as const) process.once(event, leave);
    // The transport listens for an error on stdout for each answer that waits
    // for the client to read: a long document is many of them.
    process.stdout.setMaxListeners(0);
    // This listens once a document is shown, where the app's page is let reach.
    const origins = async () => (pictures ? [] : copies.origins());
    serveStdio(() => createServer(documents, views, { ...found, origins }), {
        onerror: (error) => console.error(`[udoc-mcp] ${error.message}`),
    });
}

try {
    main();
} catch (error) {
    const { code, message } = UDocError.from(error);
    console.error(`error [${code}]: ${message}`);
    process.exitCode = 1;
}
