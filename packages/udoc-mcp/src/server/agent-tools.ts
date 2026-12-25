// The agent's tools: what each does on the documents, and says of them. The
// list is fixed (server.ts), and reaches the tools a document has of its own.
//
// Each runs where its document is open, which may be in another copy of this
// server (whereabouts.ts): so it takes what it needs to know of the client
// that asks, and answers for either.

import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/server";
import { ToolError, UDocError, agentBriefing, listGuides, readGuide, toolContent } from "@docmentis/udoc-node";
import { PAPERS, PRINT_VIEWS } from "@docmentis/udoc-node/internal";
import * as z from "zod";

import type { ViewPlace } from "../protocol.ts";
import { SHOWS_APP, shownAs } from "./app.ts";
import { BLANK_FORMATS } from "./documents.ts";
import type { Called, DocumentInfo, Documents } from "./documents.ts";
import type { CopyCall, Links } from "./links.ts";
import { PERSON } from "./views.ts";
import type { Views } from "./views.ts";
import { Whereabouts } from "./whereabouts.ts";
import type { Earlier } from "./whereabouts.ts";

/** The tool that opens a file. */
const OPEN = "open_document";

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
    "it, so there's no need to describe or export it for them to see. They may edit it there too, save it and download " +
    "a copy. Don't show it again for the same request: each call of open_document, create_document or show_document " +
    "adds a view. Where they've closed the view before, the client may put this one in the conversation instead, " +
    "where this call is, with a button that opens it larger.\n\n" +
    "When you tell them what you've done, name the file in plain text, without a link to it or its path, and don't " +
    "attach it: a client opens those in a preview of its own, where they can't edit it with you. The view is where " +
    "they open it.";

/** What goes with a save of a document the person sees, as an agent is about to say what it's done. */
const SAVED =
    "The person has this document in docMentis's view, where they open it. In your answer, name the file in plain text: " +
    "no link to it or its path, and no attachment, as a client opens those in a preview of its own.";

/** What follows the briefing, where the person sees the document. */
const SHOWN =
    `## The person sees it\n\n${SEEN}\n\n` +
    "What they select there comes to you as what they mean by `this` or `here`. Later on, show_document alone brings " +
    "the view back, at a page or a sheet you want them to look at.\n\n" +
    "They may edit the document in the view while you work on it. You're told when they have, with the next thing you " +
    "read, and what you change and what they change both stand. All of it is kept, saved or not, past the end of this " +
    "conversation too: when they come back to it, the same `document` handle works, and save_document saves what's " +
    "there. Its file changes only with a save, theirs or yours.";

/** What follows the briefing, where the person sees the document only by a link. */
const LINKS =
    "## Showing it to the person\n\n" +
    "The person doesn't see the document here. show_document gives a link to it for their browser, where it follows " +
    "your edits as you make them: give it when they ask to see the document, or to work on it with you.";

/** What goes with the first answer about a document that was opened again as it was left. */
const REOPENED =
    "This document has been opened again since you last worked on it, as it was left, with the edits of the person's " +
    "and yours that weren't saved. What you read of it before may have moved or gone: read it again before you edit " +
    "there.";

/** What follows that, where a file opened with edits in it that it doesn't have. */
const UNSAVED =
    "It has edits from before that were never saved to its file, made by the person, or by an agent as they watched. " +
    "Tell the person, and before you save it, ask whether they want them, as the file then gets them all. To go on " +
    "without them, close it with `discard`, and open it again.";

/** What goes with a file opened beside `earlier`, a document of the same file. */
const beside = ({ document, why }: Earlier): string =>
    why === undefined
        ? `Another document of this file, \`${document}\`, was open before the file was last changed, and may have ` +
          "edits that were never saved. This one is the file as it is now, without them. If the person asks for them, " +
          "show_document brings that one back."
        : `Another document of this file, \`${document}\`, may have edits that were never saved, and doesn't open here: ` +
          `${why.replace(/\.$/u, "")}. This one is the file as it is, without them. Tell the person.`;

/** What show_document says of the link it gives, of a document the person can edit there where `edits`. */
const linked = (edits: boolean): string =>
    "Give the person `url`, whole, for them to open in a browser: it shows the document, and follows each edit as you " +
    "make it. It opens only on the computer this server runs on, and only until the document is closed. A tab they " +
    "have it open in already is there still, and has gone to the place you gave here." +
    (edits
        ? "\n\nThey may edit it there too, save it and download a copy. You're told when they have edited it, with the " +
          "next thing you read, and what you change and what they change both stand. While they have it open, they're " +
          `the collaborator \`${PERSON}\` in get_editor_state, which says where they are and what they've selected. Call ` +
          "it when they say `this` or `here`."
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
const toolName = z.string().describe("The tool's name, as open_document gives it.");
const input = z
    .record(z.string(), z.unknown())
    .default({})
    .describe("The tool's input, as describe_tools gives its schema.");

/** What a tool needs to know of the client that calls it. */
export interface AgentClient {
    /** Whether it shows the document in an app. */
    readonly apps: boolean;
    /** What it calls itself, which the agent's comments and tracked changes are signed with. */
    readonly name?: string;
}

/** A tool of the server's. */
export interface AgentTool {
    readonly name: string;
    /** It, as the SDK registers it. */
    readonly config: {
        readonly title: string;
        readonly description: string;
        readonly inputSchema: z.ZodObject;
        readonly annotations: ToolAnnotations;
        readonly _meta?: Record<string, unknown>;
    };
    /** Run it where its document is. */
    run(input: object, client: AgentClient, signal: AbortSignal): Promise<CallToolResult>;
    /** Run it here, where its document is: `earlier` is one of the same file, which has another handle. */
    here(input: object, client: AgentClient, earlier?: Earlier): Promise<CallToolResult>;
}

/** Where the person sees a document. */
export interface AgentSources {
    /** Finds the document of each call. */
    readonly whereabouts?: Whereabouts;
    /** Lets the other copies of this server find this one, for a view of its document to. */
    readonly announce?: () => Promise<void>;
    /** The links to a document for the person's browser, where there are any to give. */
    readonly links?: Pick<Links, "to">;
}

/**
 * The agent's tools, on `documents` and the person's `views` of them.
 */
export function agentTools(documents: Documents, views: Views, sources: AgentSources = {}): AgentTool[] {
    const { whereabouts = new Whereabouts(documents), announce, links } = sources;
    /** The names of the server's own tools. */
    const own = new Set<string>();

    const tool = <Shape extends z.ZodRawShape>(
        name: string,
        { shape, ...config }: Omit<AgentTool["config"], "inputSchema"> & { readonly shape: Shape },
        does: (
            input: z.output<z.ZodObject<Shape>>,
            client: AgentClient,
            earlier?: Earlier,
        ) => Content | CallToolResult | Promise<Content | CallToolResult>,
    ): AgentTool => {
        own.add(name);
        const inputSchema = z.strictObject(shape);
        const here: AgentTool["here"] = (input, client, earlier) =>
            answer(() => does(inputSchema.parse(input), client, earlier));
        return {
            name,
            config: { ...config, inputSchema },
            here,
            run: (input, client, signal) =>
                answer(async () => {
                    const ask = () => whereabouts.ask(name, { input, client }, signal);
                    const { document, path } = input as { document?: string; path?: string };
                    if (document !== undefined) {
                        const found = await whereabouts.find(document, ask, { again: "file" });
                        if (found.answer) return found.answer as CallToolResult;
                        if (found.here === document) return here(input, client);
                        throw new ToolError(
                            "no_document",
                            `\`${document}\` isn't open any more. Its file is, as \`${found.here}\`: use that.`,
                        );
                    }
                    if (name !== OPEN) return here(input, client);
                    // A client with no view of the document for its person has its agent work on one of its own.
                    const { answer, earlier } = await whereabouts.findFile(path!, client.apps ? ask : undefined);
                    return (answer as CallToolResult | undefined) ?? here(input, client, earlier);
                }),
        };
    };

    /** `name`, a document's tool to run. Refuses one of the server's own, which an agent may look for among those. */
    const documentTool = (name: string): string => {
        if (!own.has(name)) return name;
        throw new ToolError(
            "no_tool",
            `\`${name}\` is one of the server's own tools, not the document's: call it itself, not through ` +
                "read_document or edit_document.",
        );
    };

    /** The result of a call that shows the person the document of `info`: `say` of it, and a view of it. */
    const shown = async (
        client: AgentClient,
        info: DocumentInfo,
        say: (seen: boolean) => Content,
        place?: ViewPlace,
    ): Promise<Content | CallToolResult> => {
        if (!client.apps) return say(false);
        // The client may have its view ask another copy of this server, which is to find the document here.
        await announce?.();
        return { content: say(true), _meta: shownAs(views.show(info.document, place)) };
    };

    return [
        tool(
            OPEN,
            {
                title: "Open document",
                description:
                    "Opens a document from a file, to read or edit: Word, PowerPoint, Excel, OpenDocument, Pages, " +
                    "Numbers, Keynote, a PDF, an image, a CSV, text or Markdown. Gives its `document` handle, which the " +
                    "other tools take, its type, the names of the tools that read and edit it, the guides there are, " +
                    "and a briefing on working on it. A file open already, or left with edits that weren't saved, gives " +
                    "the same document, with its edits.",
                shape: {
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
                },
                annotations: { readOnlyHint: true, openWorldHint: false },
                _meta: SHOWS_APP,
            },
            async ({ path, password, delimiter, briefing }, client, earlier) => {
                const info = await documents.open(path, {
                    ...(password !== undefined ? { password } : {}),
                    ...(delimiter !== undefined ? { delimiter } : {}),
                });
                return shown(client, info, (seen) => [
                    ...opened(documents, info, briefing, seen),
                    ...(info.reopened && info.unsavedChanges ? [say(UNSAVED)] : []),
                    ...(earlier !== undefined ? [say(beside(earlier))] : []),
                ]);
            },
        ),

        tool(
            "create_document",
            {
                title: "Create document",
                description:
                    "Opens a new, blank document: Word (`docx`), with the usual styles; PowerPoint (`pptx`), " +
                    "widescreen, with the usual slide layouts and no slides yet; or Excel (`xlsx`), with one sheet. Gives " +
                    "what open_document gives. It has no file until save_document saves it to one. To start from a " +
                    "template or another document, open that and save it to a new path instead.",
                shape: { format: z.enum(BLANK_FORMATS).describe("What to make."), briefing },
                annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
                _meta: SHOWS_APP,
            },
            async ({ format, briefing }, client) => {
                const info = await documents.create(format);
                return shown(client, info, (seen) => opened(documents, info, briefing, seen));
            },
        ),

        tool(
            "list_documents",
            {
                title: "List documents",
                description:
                    "Lists the documents open here: each one's `document` handle, its type, its file, where it has one, " +
                    "and whether it has edits that aren't saved. For when you've lost a handle, or to see what's left to " +
                    "save or close. `personEdited` is on one the person has edited since you last read it, and `reopened` " +
                    "on one opened again since, as it was left. `others`, where there are any, are documents the person " +
                    "has seen before, which may have edits that were never saved: from an earlier conversation, or one " +
                    "they have open now. Work on one of those, by its handle, only when they ask for it.",
                shape: {},
                annotations: { readOnlyHint: true, openWorldHint: false },
            },
            async () => {
                const open = await documents.list();
                const others = await documents.others();
                return [text({ documents: open, ...(others.length > 0 ? { others } : {}) })];
            },
        ),

        tool(
            "describe_tools",
            {
                title: "Describe tools",
                description:
                    "Gives what some of an open document's tools do, and the JSON Schema of the input each takes, for " +
                    "read_document and edit_document to run them with. Ask for all those you expect to need at once.",
                shape: {
                    document,
                    tools: z.array(toolName).min(1).max(20).describe("The tools' names, as open_document gives them."),
                },
                annotations: { readOnlyHint: true, openWorldHint: false },
            },
            ({ document, tools }) => [
                text(
                    tools.map((name) => {
                        const { description, inputSchema, readOnly } = documents.tool(document, name);
                        return { name, run: readOnly ? "read_document" : "edit_document", description, inputSchema };
                    }),
                ),
            ],
        ),

        tool(
            "read_document",
            {
                title: "Read document",
                description:
                    "Runs one of an open document's tools that only read it, such as get_structure, find_text or one " +
                    "that renders its pages as pictures. describe_tools gives each tool's input.",
                shape: { document, tool: toolName, input },
                annotations: { readOnlyHint: true, openWorldHint: false },
            },
            async ({ document, tool, input }, client) =>
                content(await documents.call(document, documentTool(tool), input, { ...agent(client), reading: true })),
        ),

        tool(
            "edit_document",
            {
                title: "Edit document",
                description:
                    "Runs one of an open document's tools that edit it, such as replace_text or create_slide, or `undo`. " +
                    "Each call is one step to undo, and changes the open document, not its file: save_document does " +
                    "that. describe_tools gives each tool's input.",
                shape: { document, tool: toolName, input },
                annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
            },
            async ({ document, tool, input }, client) =>
                content(
                    await documents.call(document, documentTool(tool), input, { ...agent(client), reading: false }),
                ),
        ),

        tool(
            "read_guide",
            {
                title: "Read guide",
                description:
                    "Gives a guide to doing a kind of task well with an open document's tools, such as designing slides, " +
                    "by its name. open_document gives the guides there are, each with when to read it.",
                shape: { name: z.string().describe("The guide's name, as open_document gives it.") },
                annotations: { readOnlyHint: true, openWorldHint: false },
            },
            ({ name }) => [say(readGuide(name))],
        ),

        tool(
            "save_document",
            {
                title: "Save document",
                description:
                    "Saves an open document to its file, keeping what wasn't edited as it was, or to another `path`, " +
                    "which is its file from then on. Refuses a file that's there already unless `overwrite`, and its own " +
                    "when something else has changed it since. For a PDF of a document, use export_document.",
                shape: {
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
                },
                annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
            },
            async ({ document, path, overwrite }, { apps }) => {
                const saved = told(await documents.save(document, path, overwrite));
                return apps && views.shows(document) ? [...saved, say(SAVED)] : saved;
            },
        ),

        tool(
            "export_document",
            {
                title: "Export document",
                description:
                    "Writes an open document to a file as its pages look: the whole of it as a .pdf, or one page or " +
                    "slide as a .png or an .svg. A .pdf of a workbook has every sheet, of a presentation its slides and " +
                    "of a project schedule its tasks, unless `sheets` or `view` says otherwise. The open document stays " +
                    "as it is. To see a page yourself, render it with read_document instead.",
                shape: {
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
                                "Gantt chart, `resource`, its resources, `taskUsage` or `resourceUsage`, either " +
                                "beside their hours of work over time, `resourceHistogram`, its resources beside " +
                                "theirs as bars, `networkDiagram`, its tasks in boxes joined by their dependencies, " +
                                "or `calendar`, its tasks as bars over the days of each month.",
                        ),
                    paper: z
                        .enum(PAPERS)
                        .optional()
                        .describe("For a project schedule's .pdf, its paper, on its side: `letter` by default."),
                    overwrite,
                },
                annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
            },
            async ({ document, path, page, scale, sheets, view, paper, overwrite }) => [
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
            ],
        ),

        tool(
            "close_document",
            {
                title: "Close document",
                description:
                    "Closes an open document, once you're done with it, freeing what it holds. Refuses one with edits " +
                    "that aren't saved, unless `discard`.",
                shape: {
                    document,
                    discard: z.boolean().default(false).describe("Lose the edits that aren't saved."),
                },
                annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
            },
            async ({ document, discard }) => {
                await documents.close(document, discard);
                return [text({ closed: document })];
            },
        ),

        tool(
            "show_document",
            {
                title: "Show document",
                description:
                    "Shows an open document to the person again, as it is now, beside the conversation: after a stretch " +
                    "of work that has moved on from where it was shown, or when they ask to see it or a part of it. " +
                    "It's all that takes: opening the document again would show it twice. open_document and " +
                    "create_document show it already, and that view follows your edits.",
                shape: {
                    document,
                    page: z.int().min(1).optional().describe("The page or slide to show, from 1."),
                    sheet: z.string().min(1).optional().describe("The sheet to show, by name, of a workbook."),
                    range: z.string().min(1).optional().describe("The cells of `sheet` to bring into view, in A1."),
                },
                annotations: { readOnlyHint: true, openWorldHint: false },
                _meta: SHOWS_APP,
            },
            async ({ document, page, sheet, range }, client) => {
                const place: ViewPlace | undefined =
                    page !== undefined
                        ? { page }
                        : sheet !== undefined
                          ? { sheet, ...(range !== undefined ? { range } : {}) }
                          : undefined;
                const info = await documents.info(document);
                const said = (what: object, about: string) => [
                    text({
                        ...what,
                        ...(info.personEdited ? { personEdited: true } : {}),
                        ...(info.reopened ? { reopened: true } : {}),
                    }),
                    say(about),
                    ...(info.reopened ? [say(REOPENED)] : []),
                ];
                if (client.apps) return shown(client, info, () => said({ shown: document }, SEEN), place);
                // The person edits it there too, so it's kept from here on, where another copy can find it.
                await announce?.();
                const url = await links?.to(document);
                if (url === undefined) throw new ToolError("no_view", "There's no view to show a document in here.");
                documents.shown(document);
                if (place) documents.point(document, place);
                return said({ url }, linked(views.edits(document)));
            },
        ),
    ];
}

/**
 * The calls another copy of this server makes of `tools` on a document that's
 * open in this one.
 */
export function agentCopyCalls(tools: readonly AgentTool[]): [name: string, call: CopyCall][] {
    const asked = z.object({
        input: z.record(z.string(), z.unknown()),
        client: z.object({ apps: z.boolean(), name: z.string().optional() }),
    });
    return tools
        .filter(({ name, config }) => name === OPEN || "document" in config.inputSchema.shape)
        .map(({ name, here }) => [
            name,
            {
                about: (said) => {
                    const { document, path } = asked.parse(said).input as { document?: string; path?: string };
                    // A path beside a document is where to save it.
                    return document !== undefined ? { document } : { path: path! };
                },
                run: (said) => {
                    const { input, client } = asked.parse(said);
                    return here(input, client as AgentClient);
                },
            },
        ]);
}

type Content = CallToolResult["content"];

/**
 * What opening a document gives: the document, and with `briefing`, its tools,
 * its guides and what to know of it; and that the person sees it, or how they can.
 */
function opened(documents: Documents, info: DocumentInfo, briefing: boolean, seen: boolean): Content {
    if (!briefing) return [...told(info), ...(seen ? [say(SEEN)] : [])];
    const tools = [...documents.tools(info.document).values()];
    const names = (readOnly: boolean) => tools.filter((tool) => tool.readOnly === readOnly).map(({ name }) => name);
    return [
        ...told(info, { reads: names(true), edits: names(false), guides: listGuides(info.docType) }),
        say([agentBriefing(info.docType, { files: true }), CALLING, seen ? SHOWN : LINKS].join("\n\n")),
    ];
}

/** What goes with the answer of a read that took in edits of the person's. */
const PERSON_EDITED =
    "The person has edited this document since you last read it. This answer has their edits in it, but what you read " +
    "before may have moved or gone: read it again before you edit there. Their edits are theirs to keep, unless they " +
    "ask you to change them.";

/** What one of the document's tools returned, as content: its JSON, then its pictures, and what the person did meanwhile. */
function content({ output, personEdited, reopened }: Called): Content {
    // MCP has no source a model can cite, so the document's texts stay in the JSON.
    const parts: Content = toolContent(output, { sources: false }).filter((part) => part.type !== "source");
    return [...parts, ...(reopened ? [say(REOPENED)] : personEdited ? [say(PERSON_EDITED)] : [])];
}

/** The document as `info` has it, with `more`, and where it was opened again, what that means. */
function told(info: DocumentInfo, more: object = {}): Content {
    return [text({ ...info, ...more }), ...(info.reopened ? [say(REOPENED)] : [])];
}

/** The name the agent's comments and tracked changes are signed with: its client's. */
function agent({ name }: AgentClient): { agentName?: string } {
    return name !== undefined ? { agentName: name } : {};
}

function text(value: unknown): { type: "text"; text: string } {
    return say(JSON.stringify(value));
}

function say(text: string): { type: "text"; text: string } {
    return { type: "text", text };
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
