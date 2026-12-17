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

import { CLIENT_INFO_META_KEY, McpServer } from "@modelcontextprotocol/server";
import type { CallToolResult, Implementation, ServerContext } from "@modelcontextprotocol/server";
import { ToolError, UDocError, agentBriefing, listGuides, readGuide, toolContent } from "@docmentis/udoc-node";
import { PAPERS, PRINT_VIEWS } from "@docmentis/udoc-node/internal";
import * as z from "zod";

import { BLANK_FORMATS } from "./documents.ts";
import type { DocumentInfo, Documents } from "./documents.ts";
import { WRAPPER_VERSION } from "./version.ts";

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

/** A server on `documents`, which outlive it: a client may have more than one made for a connection. */
export function createServer(documents: Documents): McpServer {
    const server = new McpServer(
        { name: "docMentis", title: "docMentis", version: WRAPPER_VERSION },
        { instructions: INSTRUCTIONS, capabilities: { tools: { listChanged: false } } },
    );

    server.registerTool(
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
        },
        ({ path, password, delimiter, briefing }) =>
            answer(async () =>
                opened(
                    documents,
                    await documents.open(path, {
                        ...(password !== undefined ? { password } : {}),
                        ...(delimiter !== undefined ? { delimiter } : {}),
                    }),
                    briefing,
                ),
            ),
    );

    server.registerTool(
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
        },
        ({ format, briefing }) => answer(async () => opened(documents, await documents.create(format), briefing)),
    );

    server.registerTool(
        "list_documents",
        {
            title: "List documents",
            description:
                "Lists the documents open here: each one's `document` handle, its type, its file, where it has one, " +
                "and whether it has edits that aren't saved. For when you've lost a handle, or to see what's left to " +
                "save or close.",
            inputSchema: z.strictObject({}),
            annotations: { readOnlyHint: true, openWorldHint: false },
        },
        () => answer(() => [text({ documents: documents.list() })]),
    );

    server.registerTool(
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

    server.registerTool(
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

    server.registerTool(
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

    server.registerTool(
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

    server.registerTool(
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

    server.registerTool(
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

    server.registerTool(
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

    return server;
}

type Content = CallToolResult["content"];

/** What opening a document gives: the document, and with `briefing`, its tools, its guides and what to know of it. */
function opened(documents: Documents, info: DocumentInfo, briefing: boolean): Content {
    if (!briefing) return [text(info)];
    const tools = [...documents.tools(info.document).values()];
    const names = (readOnly: boolean) => tools.filter((tool) => tool.readOnly === readOnly).map(({ name }) => name);
    return [
        text({ ...info, reads: names(true), edits: names(false), guides: listGuides(info.docType) }),
        { type: "text", text: `${agentBriefing(info.docType, { files: true })}\n\n${CALLING}` },
    ];
}

/** What one of the document's tools returned, as content: its JSON, then its pictures. */
function content(output: unknown): Content {
    // MCP has no source a model can cite, so the document's texts stay in the JSON.
    return toolContent(output, { sources: false }).filter((part) => part.type !== "source");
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
 * `run`'s content as a call's result: a failure the agent can act on, a
 * tool's or the engine's, as one whose text says why.
 */
async function answer(run: () => Content | Promise<Content>): Promise<CallToolResult> {
    try {
        return { content: await run() };
    } catch (error) {
        if (!(error instanceof ToolError || error instanceof UDocError)) throw error;
        return { isError: true, content: [{ type: "text", text: error.message }] };
    }
}
