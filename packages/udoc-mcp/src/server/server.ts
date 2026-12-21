// The MCP server: a small, fixed list of tools that reaches every tool
// udoc-tools has.
//
// The list can't be the open document's own tools. MCP's 2026-07-28 revision
// forbids a list that changes with what was called before, and all the doc
// types' tools at once are over 300 entries, more than clients take. So the
// list is the host's own tools and three that stand for the rest: opening a
// document names its tools, describe_tools gives the ones the agent picks,
// and read_document and edit_document run them. Two, so that a client can
// let an agent read without asking and still ask before it edits.
//
// A client that shows MCP Apps gets a view of the document for the person too,
// and is listed the tools the view calls (app.ts). In any other, show_document
// gives a link to the same view, for the person's browser (links.ts). What
// each tool does is in agent-tools.ts.

import { CLIENT_INFO_META_KEY, McpServer } from "@modelcontextprotocol/server";
import type { Implementation, RegisteredTool, ServerContext } from "@modelcontextprotocol/server";
import * as z from "zod";

import { VIEW_TOOLS } from "../protocol.ts";
import { agentTools } from "./agent-tools.ts";
import type { AgentClient, AgentSources } from "./agent-tools.ts";
import { APP_RESOURCE, registerApp, showsApps } from "./app.ts";
import type { AppSource } from "./app.ts";
import type { Documents } from "./documents.ts";
import { WRAPPER_VERSION } from "./version.ts";
import type { Views } from "./views.ts";
import { Whereabouts } from "./whereabouts.ts";

/** What a client gives its model of the server as a whole, before any document is open. */
const INSTRUCTIONS =
    "docMentis, also called udoc, opens, reads, renders, edits, creates and saves documents on this computer: Word, " +
    "PowerPoint, Excel, OpenDocument, Pages, Numbers, Keynote, PDF, images, CSV, text and Markdown. Use it " +
    "rather than writing code or converting files to work on a document: an edit here keeps the rest of the " +
    "file as it was.\n\n" +
    "1. open_document, or create_document for a new one, gives a `document` handle, the names of the tools that " +
    "document has, and a briefing on working on it.\n" +
    "2. describe_tools gives the description and the input of the tools you pick, several at once.\n" +
    "3. read_document runs a tool that reads, edit_document one that edits.\n" +
    "4. save_document writes the document to its file. Until then, edits are only in the open document.\n\n" +
    "You may have these tools under longer names, such as `mcp__docMentis__read_document` for read_document: call " +
    "them by the names you have. The tools of a document are none of them, and run only through read_document and " +
    "edit_document.\n\n" +
    "The `document` handle, such as `doc_1a2b3c4d5e`, is for these tools alone. It is nothing the file says, such as " +
    "a document number: to the person, name the document by its file or its title.\n\n" +
    "Render the pages or slides you changed to see how they look before you save.";

/** Where the person sees a document, and where one is found. */
export interface ServerSources extends AgentSources, AppSource {}

/**
 * A server on `documents` and the person's `views` of them, which outlive it: a
 * client may have more than one made for a connection. `sources` says where the
 * views' page comes from, and what it reaches.
 */
export function createServer(documents: Documents, views: Views, sources: ServerSources = {}): McpServer {
    const server = new McpServer(
        { name: "docMentis", title: "docMentis", version: WRAPPER_VERSION },
        { instructions: INSTRUCTIONS, capabilities: { tools: { listChanged: false }, resources: {} } },
    );
    const tools = new Map<string, RegisteredTool>();
    /** The SDK's own registerTool, each tool kept for {@link listByClient}. */
    const register = ((...tool: Parameters<McpServer["registerTool"]>) => {
        const registered = server.registerTool(...tool);
        tools.set(tool[0], registered);
        return registered;
    }) as McpServer["registerTool"];
    const found = { whereabouts: new Whereabouts(documents), ...sources };
    for (const { name, config, run } of agentTools(documents, views, found)) {
        const call = (input: object, context: ServerContext) =>
            run(input, clientOf(server, context), context.mcpReq.signal);
        register(name, config, call as never);
    }
    registerApp(server, register, views, found);
    listByClient(server, tools);
    return server;
}

/** The tools that are the app's, not the model's. */
const FOR_APPS: ReadonlySet<string> = new Set(Object.values(VIEW_TOOLS));

/** What show_document does for a client that shows none. */
const GIVES_LINK =
    "Gives a link to an open document for the person to open in their browser, as it is now: for when they ask to see " +
    "it, or to edit it beside you. The page there follows your edits as you make them. With a `page`, or a `sheet`, " +
    "it opens there, and a tab they have it open in already goes there. Opening a document doesn't show it to them.";

/**
 * Codex, which ChatGPT's desktop app runs its servers with, as it names itself.
 * It looks for the tool that opens a file (app.ts) without declaring that it
 * shows apps, and keeps what's an app's alone from its model either way.
 */
const CODEX = "codex-mcp-client";

/**
 * List `tools`, and the app's page, by what the client asking declares: to one
 * that shows no MCP Apps, the app's own tools would be the model's, and its
 * page a resource an agent may read, all of it.
 */
function listByClient(server: McpServer, tools: ReadonlyMap<string, RegisteredTool>): void {
    const toApps = [...tools].map(([name, { title, description, inputSchema, annotations, _meta }]) => ({
        name,
        ...(title !== undefined ? { title } : {}),
        ...(description !== undefined ? { description } : {}),
        inputSchema: z.toJSONSchema(inputSchema as z.ZodType, { io: "input" }) as { type: "object" },
        ...(annotations !== undefined ? { annotations } : {}),
        ...(_meta !== undefined ? { _meta } : {}),
    }));
    const toCodex = toApps.map((tool) => {
        if (tool.name !== "show_document") return tool;
        const { _meta, ...showing } = tool;
        return { ...showing, description: GIVES_LINK };
    });
    const toAny = toCodex.filter(({ name }) => !FOR_APPS.has(name));
    server.server.setRequestHandler("tools/list", (_request, context) => {
        if (showsApps(server, context)) return { tools: toApps };
        return { tools: infoOf(server, context)?.name === CODEX ? toCodex : toAny };
    });
    server.server.setRequestHandler("resources/list", (_request, context) => ({
        resources: showsApps(server, context) ? [{ ...APP_RESOURCE }] : [],
    }));
}

/** The client asking, as the agent's tools are told of it. */
function clientOf(server: McpServer, context: ServerContext): AgentClient {
    const client = infoOf(server, context);
    const name = client?.title ?? client?.name;
    return { apps: showsApps(server, context), ...(name ? { name } : {}) };
}

/**
 * What the client asking says it is. It does in each request since MCP's
 * 2026-07-28 revision, and before that once, as it connects.
 */
function infoOf(server: McpServer, { mcpReq }: ServerContext): Implementation | undefined {
    const envelope = mcpReq.envelope as { readonly [CLIENT_INFO_META_KEY]?: Implementation } | undefined;
    return envelope?.[CLIENT_INFO_META_KEY] ?? server.server.getClientVersion();
}
