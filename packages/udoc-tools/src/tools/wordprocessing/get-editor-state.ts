import type { UDocSelection, HeaderFooterKind, WasmSession, WordprocessingSelection } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { editorState, editorStateDescription, editorStateOutput } from "../../editor-state.ts";
import { cut, excerpt, tellText, textSelection } from "../../selection.ts";
import { readUnits } from "../../text.ts";
import { defineTool } from "../../tool.ts";

/** Which pages a header or footer is on, as get_structure names them. */
const KINDS = ["default", "first", "even"] as const satisfies readonly HeaderFooterKind[];

const section = z.string().describe("The section's id: `at`'s `{ section }`.");

const endpoint = z.object({
    section,
    offset: z.int().min(0).describe("How far into the section's text it is, as `start` and `end` count."),
});

const kind = (which: string) =>
    z
        .enum(KINDS)
        .describe(
            `Which of the section's ${which}s: \`default\`, on every page, \`first\`, on its first page, or ` +
                "`even`, on even pages, as get_structure names them.",
        );

/** What's selected, as get_editor_state tells it. */
export const selected = z.union([
    z.object({
        sectionText: z
            .object({ section, selection: textSelection })
            .describe("What's selected in a section's text, its body's."),
    }),
    z.object({
        headerText: z
            .object({
                section,
                header: z.string().describe("The header's id: `at`'s `{ header }`, as get_structure gives it."),
                pages: kind("header"),
                selection: textSelection,
            })
            .describe("What's selected in a header's text, which read_text reads but the editing tools don't yet."),
    }),
    z.object({
        footerText: z
            .object({
                section,
                footer: z.string().describe("The footer's id: `at`'s `{ footer }`, as get_structure gives it."),
                pages: kind("footer"),
                selection: textSelection,
            })
            .describe("What's selected in a footer's text, which read_text reads but the editing tools don't yet."),
    }),
    z.object({
        documentText: z
            .object({
                start: endpoint.describe("Where it starts."),
                end: endpoint.describe("Where it ends, in a later section."),
                text: z.string().describe(`The text selected, ${excerpt}.`),
            })
            .describe("Text across sections, from one's text into a later one's."),
    }),
]);

/** The one doc type this `get_editor_state` is for. */
const TYPES = ["wordprocessing"] as const;

/** What's open, the mode the agent is in, and who's in the Word document, where and on what. */
export const wordprocessingGetEditorState = defineTool({
    name: "get_editor_state",
    description:
        editorStateDescription(
            "the page they're on and what they've selected, nested as the editor holds it: text in a section, a " +
                "header or a footer, or across sections; in a section's text a range of it, or what's selected in a " +
                "table or a drawing it holds, a cell's text or a text box's, say, and so on down. Each level is named " +
                "by id, and the innermost has the text selected. The levels on the way down give the steps of `at` " +
                "the editing tools and read_text take: the `section` as `{ section }`, or a header's or a footer's id " +
                "as `{ header }` or `{ footer }`, which read_text alone takes yet, then a table's id with the " +
                "cell's `row` and `column` as `{ table, row, column }`, or a drawing's with the id of the shape in it " +
                "as `{ drawing, shape }`, and so on; the range's `start` and `end` go beside it. " +
                'What they\'ve selected is what they mean by "this" or "here".',
        ) +
        " It says too whether the editor tracks revisions, Word's Track Changes, which makes each edit you make " +
        "a revision, a tracked change.",
    input: z.strictObject({}),
    output: editorStateOutput(TYPES, "`docx`, say, or `dotx` for a template", {
        page: z
            .int()
            .min(1)
            .optional()
            .describe(
                "The page they're on, counting from 1: where their pointer is, " +
                    "or in the editor you share, the page in view.",
            ),
        selected: selected.optional().describe("What they've selected. Absent for nothing."),
    }).extend({
        trackRevisions: z
            .literal(true)
            .optional()
            .describe(
                "Present where the editor tracks revisions, Word's Track Changes: in shared mode the person's, in " +
                    "dedicated mode your own editor's. Each edit you make is then a revision, a tracked change, " +
                    "under your name, for the person to accept or reject, and a tool no revision can record " +
                    "refuses. Absent otherwise.",
            ),
    }),
    readOnly: true,
    docTypes: TYPES,
    run: async (session, _input, context) => ({
        ...editorState(session, TYPES, context, (selection, pointed) => {
            const told =
                selection !== undefined && "wordprocessing" in selection
                    ? tell(session, selection.wordprocessing)
                    : undefined;
            return {
                ...(pointed !== undefined ? { page: pointed.page + 1 } : {}),
                ...(told !== undefined ? { selected: told } : {}),
            };
        }),
        ...(session.wordprocessing.trackRevisions() ? { trackRevisions: true as const } : {}),
    }),
});

/** A selection, told level by level. Undefined for none, and where what it names is gone. */
function tell(session: WasmSession, selection: WordprocessingSelection): z.output<typeof selected> | undefined {
    if (selection === "none") return undefined;
    if ("headerText" in selection) {
        const { section, header, selection: inside } = selection.headerText;
        const pages = kindOf(session, "headers", header);
        const story = session.wordprocessing.model.header(header).story();
        const told = story && tellText(story, inside);
        return pages && told && { headerText: { section, header, pages, selection: told } };
    }
    if ("footerText" in selection) {
        const { section, footer, selection: inside } = selection.footerText;
        const pages = kindOf(session, "footers", footer);
        const story = session.wordprocessing.model.footer(footer).story();
        const told = story && tellText(story, inside);
        return pages && told && { footerText: { section, footer, pages, selection: told } };
    }
    if ("documentText" in selection) return across(session, selection.documentText);
    const { section, selection: inside } = selection.sectionText;
    const body = session.wordprocessing.model.root.section(section).story();
    const told = body && tellText(body, inside);
    return told && { sectionText: { section, selection: told } };
}

/**
 * Which pages header or footer `id` is on, as the section that gives it says:
 * one before the section it shows in, where that section takes its previous
 * one's.
 */
function kindOf(session: WasmSession, which: "headers" | "footers", id: string): HeaderFooterKind | undefined {
    const { root } = session.wordprocessing.model;
    for (const section of root.sectionIds()) {
        const ref = root
            .section(section)
            .properties()
            ?.[which].find((candidate) => candidate.id === id);
        if (ref) return ref.kind;
    }
    return undefined;
}

/**
 * Text across sections, told by its ends, in order, and the text between them,
 * section by section, as a reader reads it. Undefined where a section it's in
 * is gone.
 */
function across(
    session: WasmSession,
    { anchor, focus }: { anchor: { section: string; pos: number }; focus: { section: string; pos: number } },
): z.output<typeof selected> | undefined {
    const { model } = session.wordprocessing;
    const ids = model.root.sectionIds();
    if (!ids.includes(anchor.section) || !ids.includes(focus.section)) return undefined;
    const [first, last] = [anchor, focus].sort(
        (a, b) => ids.indexOf(a.section) - ids.indexOf(b.section) || a.pos - b.pos,
    ) as [typeof anchor, typeof focus];
    const parts = [];
    for (let index = ids.indexOf(first.section); index <= ids.indexOf(last.section); index++) {
        const id = ids[index]!;
        const units = readUnits(model.root.section(id).story() ?? { id, blocks: [] });
        const from = id === first.section ? first.pos : 0;
        const to = id === last.section ? last.pos : units.length;
        parts.push(units.slice(from, to).join(""));
    }
    return {
        documentText: {
            start: { section: first.section, offset: first.pos },
            end: { section: last.section, offset: last.pos },
            text: cut(parts.join("")),
        },
    };
}

/** What `selection` selects, told as get_editor_state tells it. Undefined for nothing, and what's gone. */
export function selectedIn(session: WasmSession, selection: UDocSelection): z.output<typeof selected> | undefined {
    return "wordprocessing" in selection ? tell(session, selection.wordprocessing) : undefined;
}
