// The app's side of the server's surface: its page, as an MCP Apps resource,
// and the tools it calls, which no model is given.

import { readFile } from "node:fs/promises";

import { CLIENT_CAPABILITIES_META_KEY } from "@modelcontextprotocol/server";
import type { CallToolResult, McpServer, ServerContext } from "@modelcontextprotocol/server";
import { ToolError, UDocError } from "@docmentis/udoc-node";
import * as z from "zod";

import { APP_URI, VIEW_META, VIEW_TOOLS } from "../protocol.ts";
import type { ViewFile, ViewOpened, ViewStamp } from "../protocol.ts";
import { viewCalls } from "./view-calls.ts";
import { PERSONS_OWN } from "./views.ts";
import type { Views } from "./views.ts";
import type { Found, Whereabouts } from "./whereabouts.ts";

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

/**
 * The files the app opens for the person in place of ChatGPT's own preview, from
 * a file's card in the chat (docs/design/tools-mcp-app.md): the documents of an
 * office, not the pictures and the text it shows as well itself. Not a Pages
 * template's `.template`, which other programs' files are named too.
 */
const OPENS = [
    ...[".docx", ".docm", ".dotx", ".dotm", ".doc", ".dot", ".rtf", ".odt", ".ott", ".fodt", ".pages"],
    ...[".pptx", ".pptm", ".potx", ".potm", ".ppsx", ".ppsm", ".ppt", ".pot", ".pps", ".odp", ".otp", ".fodp"],
    ...[".key", ".kth"],
    ...[".xlsx", ".xlsm", ".xltx", ".xltm", ".xls", ".xlt", ".ods", ".ots", ".fods", ".numbers", ".nmbtemplate"],
    ".pdf",
];

/** Where ChatGPT says which file the app is open on, in the `_meta` of each call the app makes. */
const OPENED_FILE = "openai/resource";

/** What the person is told of a file that takes a password. */
const PASSWORD = "This file needs a password. Ask in the chat to open it, and give the password there.";

/** What the person is told of a document that had no file, and nothing in it that was kept. */
const NEVER_SAVED = "This document was never saved to a file, so it can't be opened again.";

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
    /** Lets the other copies of this server find this one, for a view of its document to. */
    readonly announce?: () => Promise<void>;
    /** Finds the document of each call. */
    readonly whereabouts?: Whereabouts;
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
    { page = appPage, origins: shared, announce, whereabouts }: AppSource & { whereabouts: Whereabouts },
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

    registerTool(
        VIEW_TOOLS.file,
        {
            // What ChatGPT calls the app, where the person chooses what opens a file.
            title: "docMentis",
            description: "Opens a file the person has chosen, in docMentis's own view of it.",
            inputSchema: z.object({ file: z.object({ name: z.string(), resourceUri: z.string() }) }),
            annotations: { readOnlyHint: true, openWorldHint: false },
            _meta: {
                ui: { resourceUri: APP_URI, visibility: ["app"] },
                "openai/ui": { entrypoints: [{ type: "file", extensions: OPENS }] },
            },
        },
        async (_file, { mcpReq: { _meta, signal } }: ServerContext) => {
            const { path } = (_meta?.[OPENED_FILE] ?? {}) as { path?: unknown };
            const opening = typeof path === "string" ? path : undefined;
            return answer(await openedFile(views, whereabouts, announce, opening, signal));
        },
    );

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
                const asked = given as { document?: string; id?: string };
                const ask = () => whereabouts.ask(name, given, signal);
                if (asked.document === undefined) {
                    // The rest of some bytes is where the first of them came from.
                    const elsewhere = (await views.knows(asked)) ? undefined : await ask();
                    return answer(elsewhere?.answer ?? (await run(given as never, signal)));
                }
                const { document, reopen = false } = given as { document: string; reopen?: boolean };
                if (name !== VIEW_TOOLS.open) {
                    const { answer: elsewhere } = await whereabouts.find(document, ask);
                    return answer(elsewhere ?? (await run(given as never, signal)));
                }
                return answer(
                    await opened(
                        () => whereabouts.find(document, ask, { again: reopen ? "file" : "kept", closed: reopen }),
                        document,
                        async () => (await run(given as never, signal)) as ViewOpened,
                    ),
                );
            }) as never,
        );
    }
}

/**
 * What a view of `document` opens with, once `find` has found it, or opened it
 * again: what `open` gives, where it's here.
 */
async function opened(find: () => Promise<Found>, document: string, open: () => Promise<ViewOpened>): Promise<object> {
    let found: Found;
    try {
        found = await find();
    } catch (error) {
        const here = await open();
        // Closed, its file may be there to read yet, if not to open.
        return here.status === "gone" ? { ...here, why: whyNot(error) } : here;
    }
    if (found.answer) return found.answer;
    // The document its file is open as already, in a view of the person's own.
    if (found.here !== document) return { status: "reopened", document: found.here, view: PERSONS_OWN };
    return open();
}

/** The document of the file at `path`: the one it's open as here or in another copy of this server, or else opened here. */
async function openedFile(
    views: Views,
    whereabouts: Whereabouts,
    announce: AppSource["announce"],
    path: string | undefined,
    signal: AbortSignal,
): Promise<ViewFile> {
    if (path === undefined) return { status: "failed", why: "This file can't be opened here." };
    try {
        const { answer } = await whereabouts.findFile(path, () => whereabouts.ask(VIEW_TOOLS.file, { path }, signal));
        if (answer) return { status: "open", ...(answer as ViewStamp) };
        // It's to be joined here, at an address the page may reach.
        await announce?.();
        return { status: "open", ...(await views.file(path)) };
    } catch (error) {
        return { status: "failed", why: whyNot(error) };
    }
}

/** What the person is told of a document that didn't open for `error`, where that's the document's. */
function whyNot(error: unknown): string {
    if (!(error instanceof ToolError || error instanceof UDocError)) throw error;
    if (error.code === "password") return PASSWORD;
    if (error.code === "never_saved") return NEVER_SAVED;
    return `It didn't open: ${error.message}`;
}

/** `value` as a call's result: for the app, which reads no text. */
function answer(value: object): CallToolResult {
    return {
        content: [{ type: "text", text: "For docMentis's view of the document." }],
        structuredContent: value as Record<string, unknown>,
    };
}
