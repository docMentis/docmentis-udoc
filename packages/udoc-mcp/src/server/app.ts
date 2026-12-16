// The app's side of the server's surface: its page, as an MCP Apps resource,
// and the tools it calls, which no model is given.

import { readFile } from "node:fs/promises";

import { CLIENT_CAPABILITIES_META_KEY } from "@modelcontextprotocol/server";
import type { CallToolResult, McpServer, ServerContext } from "@modelcontextprotocol/server";

import { APP_URI, VIEW_META } from "../protocol.ts";
import type { ViewStamp } from "../protocol.ts";
import type { Copies } from "./copies.ts";
import { viewCalls } from "./view-calls.ts";
import type { Views } from "./views.ts";

/** What an MCP App's page is served as, and what a client that shows them says it takes. */
const APP_MIME_TYPE = "text/html;profile=mcp-app";

/** The app's page, as it's listed. */
export const APP_RESOURCE = {
    name: "document-view",
    title: "Document view",
    description: "Shows a document as the agent works on it.",
    uri: APP_URI,
    mimeType: APP_MIME_TYPE,
} as const;

/** The MCP Apps extension, as a client declares it. */
const APPS_EXTENSION = "io.modelcontextprotocol/ui";

/**
 * What the app needs of its sandbox: the documents, and the engine, from the
 * server at one of `origins`, or else the engine from jsDelivr; its permit, from
 * docMentis; and the fonts a document names, from Google. `blob:` is for the
 * engine's worker, which VS Code starts only where it's listed.
 */
const cspFor = (origins: readonly string[]) => ({
    connectDomains: [
        ...origins.flatMap((origin) => [origin, origin.replace(/^http/, "ws")]),
        "https://cdn.jsdelivr.net",
        "https://www.docmentis.com",
        "https://fonts.googleapis.com",
        "https://fonts.gstatic.com",
    ],
    resourceDomains: ["https://cdn.jsdelivr.net", "https://fonts.googleapis.com", "https://fonts.gstatic.com", "blob:"],
});

/**
 * ChatGPT's own: its desktop app lets a page reach this computer, beside what
 * its policy names, only where the page asks for that.
 */
const REACHES_LOOPBACK = { "openai/ui": { permissions: { loopbackNetwork: {} } } };

/** What a tool that shows a document says in its `_meta`, for a client to show the app with its result. */
export const SHOWS_APP = {
    ui: { resourceUri: APP_URI },
    // The key it went by before, which some clients still read.
    "ui/resourceUri": APP_URI,
};

/** The `_meta` of a result that shows a document, which the app reads and no model does. */
export function shownAs(stamp: ViewStamp): { [VIEW_META]: ViewStamp } {
    return { [VIEW_META]: stamp };
}

/**
 * Whether the client asking shows MCP Apps. It says so in each request since
 * MCP's 2026-07-28 revision, and before that once, as it connects.
 */
export function showsApps(server: McpServer, { mcpReq }: ServerContext): boolean {
    const envelope = mcpReq.envelope as { readonly [CLIENT_CAPABILITIES_META_KEY]?: Capabilities } | undefined;
    const capabilities = envelope?.[CLIENT_CAPABILITIES_META_KEY] ?? server.server.getClientCapabilities();
    const apps = (capabilities as Capabilities | undefined)?.extensions?.[APPS_EXTENSION];
    return apps?.mimeTypes?.includes(APP_MIME_TYPE) === true;
}

interface Capabilities {
    readonly extensions?: { readonly [APPS_EXTENSION]?: { readonly mimeTypes?: readonly string[] } };
}

/** Where the app's page comes from, and what it reaches. */
export interface AppSource {
    /** The page: the one the build leaves beside the server, unless a test gives its own. */
    readonly page?: () => Promise<string>;
    /** Where the documents are shared from, for the page to be let reach it. */
    readonly origins?: () => Promise<readonly string[]>;
    /** The other copies of this server, one of which may have the document a view asks of. */
    readonly copies?: Pick<Copies, "announce" | "ask">;
}

/** The app's page, as the build leaves it beside the server. */
export function appPage(): Promise<string> {
    return readFile(new URL("../app.html", import.meta.url), "utf8");
}

/** Serve the app's page, and the tools it calls on `views`, each put in by `registerTool`. */
export function registerApp(
    server: McpServer,
    registerTool: McpServer["registerTool"],
    views: Views,
    { page = appPage, origins: shared, copies }: AppSource,
): void {
    const { name, uri, ...listed } = APP_RESOURCE;
    server.registerResource(name, uri, listed, async () => {
        const origins = (await shared?.()) ?? [];
        return {
            contents: [
                {
                    uri: APP_URI,
                    mimeType: APP_MIME_TYPE,
                    text: await page(),
                    _meta: {
                        ui: {
                            csp: cspFor(origins),
                            // The app draws its own edge.
                            prefersBorder: false,
                            // Claude's own: beside the conversation, not in it, without a click.
                            preferredDisplayMode: "fullscreen",
                        },
                        ...(origins.length > 0 ? REACHES_LOOPBACK : {}),
                    },
                },
            ],
        };
    });

    for (const { name, title, input, readOnly, run } of viewCalls(views)) {
        registerTool(
            name,
            {
                title,
                description: `${title}, for docMentis's own view of it.`,
                inputSchema: input,
                annotations: { readOnlyHint: readOnly, openWorldHint: false },
                _meta: { ui: { visibility: ["app"] } },
            },
            (async (given: object, { mcpReq: { signal } }: ServerContext) => {
                const elsewhere = views.knows(given) ? undefined : await copies?.ask(name, given, signal);
                return answer(elsewhere ?? (await run(given as never, signal)));
            }) as never,
        );
    }
}

/** `value` as a call's result: for the app, which reads no text. */
function answer(value: object): CallToolResult {
    return {
        content: [{ type: "text", text: "For docMentis's view of the document." }],
        structuredContent: value as Record<string, unknown>,
    };
}
