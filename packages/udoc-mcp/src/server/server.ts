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
// gives a link to the same view, for the person's browser (links.ts).

import { CLIENT_INFO_META_KEY, McpServer } from "@modelcontextprotocol/server";
import type { CallToolResult, Implementation, RegisteredTool, ServerContext } from "@modelcontextprotocol/server";
import { ToolError, UDocError, agentBriefing, listGuides, readGuide, toolContent } from "@docmentis/udoc-node";
import { PAPERS, PRINT_VIEWS } from "@docmentis/udoc-node/internal";
import * as z from "zod";

import { VIEW_TOOLS } from "../protocol.ts";
import type { ViewPlace } from "../protocol.ts";
import { APP_RESOURCE, SHOWS_APP, registerApp, shownAs, showsApps } from "./app.ts";
import type { AppSource } from "./app.ts";
import { BLANK_FORMATS } from "./documents.ts";
import type { Called, DocumentInfo, Documents } from "./documents.ts";
import type { Links } from "./links.ts";
import { WRAPPER_VERSION } from "./version.ts";
import { PERSON } from "./views.ts";
import type { Views } from "./views.ts";

/** What a client gives its model of the server as a whole, before any document is open. */
const INSTRUCTIONS =
    "docMentis, also called udoc, opens, reads, renders, edits, creates and saves documents on this computer: Word, " +
    "PowerPoint, Excel, OpenDocument, PDF, images, CSV, text and Markdown. Use it rather than writing code or " +
    "converting files to work on a document: an edit here keeps the rest of the file as it was.\n\n" +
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

/** What follows the briefing of a document just opened: how its tools are called here. */
const CALLING =
    "## Calling the tools\n\n" +
    "The tools named here are the document's, not the server's: run one in `reads` with read_document and one in " +
    "`edits` with edit_document, by its name, with this `document`. You may have the server's own under longer " +
    "names, such as `mcp__docMentis__read_document`. Get the input of those you mean to use from describe_tools " +
    "first, several at once, rather than guessing at it. Edits are in the open document alone until save_document " +
    "writes them to its file.\n\n" +
    "`document` is the handle these tools take, not something the file says: don't give it to the person as the " +
    "document's name or number.";

/**
 * What a call that shows the person the document says of it, each time: a
 * client adds a view for each such call and keeps the ones before, so an agent
 * that isn't told it's shown shows it twice.
 */
const SEEN =
    "This call shows the document to the person, in a view beside the conversation that follows each edit as you make " +
    "it, so there's no need to describe or export it for them to see. They may edit it there too, and save it. Don't " +
    "show it again for the same request: each call of open_document, create_document or show_document adds a view. " +
    "Where they've closed the view before, the client may put this one in the conversation instead, where this call " +
    "is, with a button that opens it larger.";

/** What follows the briefing, where the person sees the document. */
const SHOWN =
    `## The person sees it\n\n${SEEN}\n\n` +
    "What they select there comes to you as what they mean by `this` or `here`. Later on, show_document alone brings " +
    "the view back, at a page or a sheet you want them to look at.\n\n" +
    "They may edit the document in the view while you work on it. You're told when they have, with the next thing you " +
    "read, and what you change and what they change both stand.";

/** What follows the briefing, where the person sees the document only by a link. */
const LINKS =
    "## Showing it to the person\n\n" +
    "The person doesn't see the document here. show_document gives a link to it for their browser, where it follows " +
    "your edits as you make them: give it when they ask to see the document, or to work on it with you.";

/** What show_document says of the link it gives, of a document the person can edit there where `edits`. */
const linked = (edits: boolean): string =>
    "Give the person `url`, whole, for them to open in a browser: it shows the document, and follows each edit as you " +
    "make it. It opens only on the computer this server runs on, and only until the document is closed. A tab they " +
    "have it open in already is there still, and has gone to the place you gave here." +
    (edits
        ? "\n\nThey may edit it there too, and save it: you're told when they have edited it, with the next thing you " +
          "read, and what you change and what they change both stand. While they have it open, they're the " +
          `collaborator \`${PERSON}\` in get_editor_state, which says where they are and what they've selected. Call it ` +
          "when they say `this` or `here`."
        : "");

const document = z
    .string()
    .describe("The handle open_document or create_document gave: for these tools alone, not for the person.");
const briefing = z
    .boolean()
    .default(true)
    .describe(
        "Whether to give the tools' names and the briefing. `false` when you have them from another document of the " +
            "same type.",
    );
const overwrite = z
    .boolean()
    .default(false)
    .describe("Replace a file that's there already. Only when the person wants it replaced.");
const tool = z.string().describe("The tool's name, as open_document gives it.");
const input = z
    .record(z.string(), z.unknown())
    .default({})
    .describe("The tool's input, as describe_tools gives its schema.");

/** Where the person sees a document, beside the server's own answers. */
export interface ViewSources extends AppSource {
    /** The links to a document for the person's browser, where there are any to give. */
    readonly links?: Pick<Links, "to">;
}

/**
 * A server on `documents` and the person's `views` of them, which outlive it: a
 * client may have more than one made for a connection. `sources` says where the
 * views' page comes from, and what it reaches.
 */
export function createServer(documents: Documents, views: Views, sources: ViewSources = {}): McpServer {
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
    /** The result of a call that shows the person the document `opening` gives: `say` of it, and a view of it. */
    const shown = (
        context: ServerContext,
        opening: Promise<DocumentInfo>,
        say: (info: DocumentInfo, seen: boolean) => Content,
        place?: ViewPlace,
    ): Promise<CallToolResult> =>
        answer(async () => {
            const info = await opening;
            if (!showsApps(server, context)) return say(info, false);
            // The client may have its view ask another copy of this server, which is to find the document here.
            await sources.copies?.announce();
            return { content: say(info, true), _meta: shownAs(views.show(info.document, place)) };
        });

    register(
        "open_document",
        {
            title: "Open document",
            description:
                "Opens a document from a file, to read or edit: Word, PowerPoint, Excel, OpenDocument, a PDF, an " +
                "image, a CSV, text or Markdown. Gives its `document` handle, which the other tools take, its type, " +
                "the names of the tools that read and edit it, the guides there are, and a briefing on working on " +
                "it. A file open already gives the same document, with its edits.",
            inputSchema: z.strictObject({
                path: z
                    .string()
                    .min(1)
                    .describe("The file's path: absolute, from `~`, or from the server's working directory."),
                password: z.string().optional().describe("The password, for a file that needs one."),
                delimiter: z
                    .string()
                    .optional()
                    .describe("The character a CSV's fields are split by. Detected when absent."),
                briefing,
            }),
            annotations: { readOnlyHint: true, openWorldHint: false },
            _meta: SHOWS_APP,
        },
        ({ path, password, delimiter, briefing }, context) =>
            shown(
                context,
                documents.open(path, {
                    ...(password !== undefined ? { password } : {}),
                    ...(delimiter !== undefined ? { delimiter } : {}),
                }),
                (info, seen) => opened(documents, info, briefing, seen),
            ),
    );

    register(
        "create_document",
        {
            title: "Create document",
            description:
                "Opens a new, blank document: Word (`docx`), with the usual styles; PowerPoint (`pptx`), " +
                "widescreen, with the usual slide layouts and no slides yet; or Excel (`xlsx`), with one sheet. Gives " +
                "what open_document gives. It has no file until save_document saves it to one. To start from a " +
                "template or another document, open that and save it to a new path instead.",
            inputSchema: z.strictObject({ format: z.enum(BLANK_FORMATS).describe("What to make."), briefing }),
            annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
            _meta: SHOWS_APP,
        },
        ({ format, briefing }, context) =>
            shown(context, documents.create(format), (info, seen) => opened(documents, info, briefing, seen)),
    );

    register(
        "list_documents",
        {
            title: "List documents",
            description:
                "Lists the documents open here: each one's `document` handle, its type, its file, where it has one, " +
                "and whether it has edits that aren't saved. For when you've lost a handle, or to see what's left to " +
                "save or close. `personEdited` is on one the person has edited since you last read it.",
            inputSchema: z.strictObject({}),
            annotations: { readOnlyHint: true, openWorldHint: false },
        },
        () => answer(async () => [text({ documents: await documents.list() })]),
    );

    register(
        "describe_tools",
        {
            title: "Describe tools",
            description:
                "Gives what some of an open document's tools do, and the JSON Schema of the input each takes, for " +
                "read_document and edit_document to run them with. Ask for all those you expect to need at once.",
            inputSchema: z.strictObject({
                document,
                tools: z.array(tool).min(1).max(20).describe("The tools' names, as open_document gives them."),
            }),
            annotations: { readOnlyHint: true, openWorldHint: false },
        },
        ({ document, tools }) =>
            answer(() => [
                text(
                    tools.map((name) => {
                        const { description, inputSchema, readOnly } = documents.tool(document, name);
                        return { name, run: readOnly ? "read_document" : "edit_document", description, inputSchema };
                    }),
                ),
            ]),
    );

    register(
        "read_document",
        {
            title: "Read document",
            description:
                "Runs one of an open document's tools that only read it, such as get_structure, find_text or one " +
                "that renders its pages as pictures. describe_tools gives each tool's input.",
            inputSchema: z.strictObject({ document, tool, input }),
            annotations: { readOnlyHint: true, openWorldHint: false },
        },
        ({ document, tool, input }, context) =>
            answer(async () =>
                content(await documents.call(document, tool, input, { ...agent(server, context), reading: true })),
            ),
    );

    register(
        "edit_document",
        {
            title: "Edit document",
            description:
                "Runs one of an open document's tools that edit it, such as replace_text or create_slide, or `undo`. " +
                "Each call is one step to undo, and changes the open document, not its file: save_document does " +
                "that. describe_tools gives each tool's input.",
            inputSchema: z.strictObject({ document, tool, input }),
            annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
        },
        ({ document, tool, input }, context) =>
            answer(async () =>
                content(await documents.call(document, tool, input, { ...agent(server, context), reading: false })),
            ),
    );

    register(
        "read_guide",
        {
            title: "Read guide",
            description:
                "Gives a guide to doing a kind of task well with an open document's tools, such as designing slides, " +
                "by its name. open_document gives the guides there are, each with when to read it.",
            inputSchema: z.strictObject({ name: z.string().describe("The guide's name, as open_document gives it.") }),
            annotations: { readOnlyHint: true, openWorldHint: false },
        },
        ({ name }) => answer(() => [{ type: "text", text: readGuide(name) }]),
    );

    register(
        "save_document",
        {
            title: "Save document",
            description:
                "Saves an open document to its file, keeping what wasn't edited as it was, or to another `path`, " +
                "which is its file from then on. Refuses a file that's there already unless `overwrite`, and its own " +
                "when something else has changed it since. For a PDF of a document, use export_document.",
            inputSchema: z.strictObject({
                document,
                path: z
                    .string()
                    .min(1)
                    .optional()
                    .describe(
                        "Where to save it, its extension naming the format, such as .docx, .pptx, .xlsx, .csv or " +
                            ".pdf for a PDF. Absent for the file it was opened from or last saved to.",
                    ),
                overwrite,
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
        },
        ({ document, path, overwrite }) => answer(async () => [text(await documents.save(document, path, overwrite))]),
    );

    register(
        "export_document",
        {
            title: "Export document",
            description:
                "Writes an open document to a file as its pages look: the whole of it as a .pdf, or one page or " +
                "slide as a .png or an .svg. A .pdf of a workbook has every sheet, of a presentation its slides and " +
                "of a project schedule its tasks, unless `sheets` or `view` says otherwise. The open document stays " +
                "as it is. To see a page yourself, render it with read_document instead.",
            inputSchema: z.strictObject({
                document,
                path: z.string().min(1).describe("Where to write it: a .pdf, a .png or an .svg."),
                page: z.int().min(1).optional().describe("The page or slide, from 1, for a .png or an .svg."),
                scale: z
                    .number()
                    .positive()
                    .max(10)
                    .optional()
                    .describe("A .png's pixels to the point, 2 by default: 1 is 72 DPI."),
                sheets: z
                    .array(z.int().min(1))
                    .min(1)
                    .optional()
                    .describe(
                        "For a workbook's .pdf, the sheets in it, from 1 in the workbook's order, hidden ones counted.",
                    ),
                view: z
                    .enum(PRINT_VIEWS)
                    .optional()
                    .describe(
                        "For a .pdf, what it shows: of a presentation, `normal`, its slides, or `notesPage`, each " +
                            "slide with its notes under it; of a project schedule, `task`, its tasks beside their " +
                            "Gantt chart, or `resource`, its resources.",
                    ),
                paper: z
                    .enum(PAPERS)
                    .optional()
                    .describe("For a project schedule's .pdf, its paper, on its side: `letter` by default."),
                overwrite,
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
        },
        ({ document, path, page, scale, sheets, view, paper, overwrite }) =>
            answer(async () => [
                text(
                    await documents.export(document, path, {
                        ...(page !== undefined ? { page } : {}),
                        ...(scale !== undefined ? { scale } : {}),
                        sheets,
                        view,
                        paper,
                        overwrite,
                    }),
                ),
            ]),
    );

    register(
        "close_document",
        {
            title: "Close document",
            description:
                "Closes an open document, once you're done with it, freeing what it holds. Refuses one with edits " +
                "that aren't saved, unless `discard`.",
            inputSchema: z.strictObject({
                document,
                discard: z.boolean().default(false).describe("Lose the edits that aren't saved."),
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
        },
        ({ document, discard }) =>
            answer(async () => {
                await documents.close(document, discard);
                return [text({ closed: document })];
            }),
    );

    register(
        "show_document",
        {
            title: "Show document",
            description:
                "Shows an open document to the person again, as it is now, beside the conversation: after a stretch " +
                "of work that has moved on from where it was shown, or when they ask to see it or a part of it. " +
                "It's all that takes: opening the document again would show it twice. open_document and " +
                "create_document show it already, and that view follows your edits.",
            inputSchema: z.strictObject({
                document,
                page: z.int().min(1).optional().describe("The page or slide to show, from 1."),
                sheet: z.string().min(1).optional().describe("The sheet to show, by name, of a workbook."),
                range: z.string().min(1).optional().describe("The cells of `sheet` to bring into view, in A1."),
            }),
            annotations: { readOnlyHint: true, openWorldHint: false },
            _meta: SHOWS_APP,
        },
        ({ document, page, sheet, range }, context) => {
            const place: ViewPlace | undefined =
                page !== undefined
                    ? { page }
                    : sheet !== undefined
                      ? { sheet, ...(range !== undefined ? { range } : {}) }
                      : undefined;
            const told = ({ personEdited }: DocumentInfo) => (personEdited ? { personEdited } : {});
            if (showsApps(server, context)) {
                return shown(
                    context,
                    documents.info(document),
                    (info) => [text({ shown: info.document, ...told(info) }), { type: "text", text: SEEN }],
                    place,
                );
            }
            return answer(async () => {
                const info = await documents.info(document);
                const url = await sources.links?.to(document);
                if (url === undefined) {
                    throw new ToolError("no_view", "There's no view to show a document in here.");
                }
                if (place) documents.point(document, place);
                return [text({ url, ...told(info) }), { type: "text", text: linked(views.edits(document)) }];
            });
        },
    );

    registerApp(server, register, views, sources);
    listByClient(server, tools);
    return server;
}

/** The tools only a client that shows MCP Apps is listed. */
const FOR_APPS: ReadonlySet<string> = new Set(Object.values(VIEW_TOOLS));

/** What show_document does for a client that shows none. */
const GIVES_LINK =
    "Gives a link to an open document for the person to open in their browser, as it is now: for when they ask to see " +
    "it, or to edit it beside you. The page there follows your edits as you make them. With a `page`, or a `sheet`, " +
    "it opens there, and a tab they have it open in already goes there. Opening a document doesn't show it to them.";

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
    const toAny = toApps
        .filter(({ name }) => !FOR_APPS.has(name))
        .map((tool) => {
            if (tool.name !== "show_document") return tool;
            const { _meta, ...showing } = tool;
            return { ...showing, description: GIVES_LINK };
        });
    server.server.setRequestHandler("tools/list", (_request, context) => ({
        tools: showsApps(server, context) ? toApps : toAny,
    }));
    server.server.setRequestHandler("resources/list", (_request, context) => ({
        resources: showsApps(server, context) ? [{ ...APP_RESOURCE }] : [],
    }));
}

type Content = CallToolResult["content"];

/**
 * What opening a document gives: the document, and with `briefing`, its tools,
 * its guides and what to know of it; and that the person sees it, or how they can.
 */
function opened(documents: Documents, info: DocumentInfo, briefing: boolean, seen: boolean): Content {
    if (!briefing) return [text(info), ...(seen ? [{ type: "text" as const, text: SEEN }] : [])];
    const tools = [...documents.tools(info.document).values()];
    const names = (readOnly: boolean) => tools.filter((tool) => tool.readOnly === readOnly).map(({ name }) => name);
    return [
        text({ ...info, reads: names(true), edits: names(false), guides: listGuides(info.docType) }),
        {
            type: "text",
            text: [agentBriefing(info.docType, { files: true }), CALLING, seen ? SHOWN : LINKS].join("\n\n"),
        },
    ];
}

/** What goes with the answer of a read that took in edits of the person's. */
const PERSON_EDITED =
    "The person has edited this document since you last read it. This answer has their edits in it, but what you read " +
    "before may have moved or gone: read it again before you edit there. Their edits are theirs to keep, unless they " +
    "ask you to change them.";

/** What one of the document's tools returned, as content: its JSON, then its pictures, and what the person did meanwhile. */
function content({ output, personEdited }: Called): Content {
    // MCP has no source a model can cite, so the document's texts stay in the JSON.
    const parts: Content = toolContent(output, { sources: false }).filter((part) => part.type !== "source");
    return personEdited ? [...parts, { type: "text", text: PERSON_EDITED }] : parts;
}

function text(value: unknown): { type: "text"; text: string } {
    return { type: "text", text: JSON.stringify(value) };
}

/**
 * The name the agent's comments and tracked changes are signed with: its
 * client's. The client says who it is in each request since MCP's 2026-07-28
 * revision, and before that once, as it connects.
 */
function agent(server: McpServer, { mcpReq }: ServerContext): { agentName?: string } {
    const envelope = mcpReq.envelope as { readonly [CLIENT_INFO_META_KEY]?: Implementation } | undefined;
    const client = envelope?.[CLIENT_INFO_META_KEY] ?? server.server.getClientVersion();
    const agentName = client?.title ?? client?.name;
    return agentName ? { agentName } : {};
}

/**
 * What `run` gives, content or a whole result, as a call's result: a failure
 * the agent can act on, a tool's or the engine's, as one whose text says why.
 */
async function answer(
    run: () => Content | CallToolResult | Promise<Content | CallToolResult>,
): Promise<CallToolResult> {
    try {
        const result = await run();
        return Array.isArray(result) ? { content: result } : result;
    } catch (error) {
        if (!(error instanceof ToolError || error instanceof UDocError)) throw error;
        return { isError: true, content: [{ type: "text", text: error.message }] };
    }
}
