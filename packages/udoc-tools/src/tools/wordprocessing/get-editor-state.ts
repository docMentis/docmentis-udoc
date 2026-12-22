import type {
    SectionHeaderFooterKind,
    UDocSelection,
    WasmSession,
    WordprocessingSelection,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { editorState, editorStateDescription, editorStateOutput } from "../../editor-state.ts";
import { tellText, textSelection } from "../../selection.ts";
import { defineTool } from "../../tool.ts";

/** Which pages a header or footer is on, as get_structure names them. */
const KINDS = ["default", "first", "even"] as const satisfies readonly SectionHeaderFooterKind[];

const section = z
    .int()
    .min(1)
    .describe("The number of the section whose pages it's on, counting from 1, as get_structure gives it.");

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
        bodyText: z.object({ selection: textSelection }).describe("What's selected in the body's text."),
    }),
    z.object({
        headerText: z
            .object({
                section,
                header: z.string().describe("The header's id: `at`'s `{ header }`, as get_structure gives it."),
                pages: kind("header"),
                selection: textSelection,
            })
            .describe("What's selected in a header's text."),
    }),
    z.object({
        footerText: z
            .object({
                section,
                footer: z.string().describe("The footer's id: `at`'s `{ footer }`, as get_structure gives it."),
                pages: kind("footer"),
                selection: textSelection,
            })
            .describe("What's selected in a footer's text."),
    }),
]);

/** The one doc type this `get_editor_state` is for. */
const TYPES = ["wordprocessing"] as const;

/** What's open, the mode the agent is in, and who's in the Word document, where and on what. */
export const wordprocessingGetEditorState = defineTool({
    name: "get_editor_state",
    description:
        editorStateDescription(
            "the page they're on and what they've selected, nested as the editor holds it: text in the body, a " +
                "header or a footer; in the body's text a range of it, or what's selected in a " +
                "table or a drawing it holds, a cell's text or a text box's, say, and so on down. Each level is named " +
                "by id, and the innermost has the text selected. The levels on the way down give the steps of `at` " +
                "the editing tools and read_text take: the body's text as `{ body: true }`, or a header's or a footer's id " +
                "as `{ header }` or `{ footer }`, then a table's id with the " +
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

/** A selection, told level by level. Undefined for none, for one in a footnote or an endnote, which the tools
 *  don't reach, and where what it names is gone. */
function tell(session: WasmSession, selection: WordprocessingSelection): z.output<typeof selected> | undefined {
    if (selection === "none" || "footnoteText" in selection || "endnoteText" in selection) return undefined;
    if ("headerText" in selection) {
        const { section, header, selection: inside } = selection.headerText;
        const pages = kindOf(session, "headers", header);
        const story = session.wordprocessing.model.header(header).story();
        const told = story && tellText(story, inside);
        return pages && told && { headerText: { section: section + 1, header, pages, selection: told } };
    }
    if ("footerText" in selection) {
        const { section, footer, selection: inside } = selection.footerText;
        const pages = kindOf(session, "footers", footer);
        const story = session.wordprocessing.model.footer(footer).story();
        const told = story && tellText(story, inside);
        return pages && told && { footerText: { section: section + 1, footer, pages, selection: told } };
    }
    const told = tellText(session.wordprocessing.model.root.body(), selection.bodyText.selection);
    return told && { bodyText: { selection: told } };
}

/**
 * Which pages header or footer `id` is on, as the section that gives it says:
 * one before the section it shows in, where that section takes its previous
 * one's.
 */
function kindOf(session: WasmSession, which: "headers" | "footers", id: string): SectionHeaderFooterKind | undefined {
    const { root } = session.wordprocessing.model;
    for (let section = 0; section < root.sectionCount(); section++) {
        const ref = root
            .section(section)
            .properties()
            ?.[which].find((candidate) => candidate.id === id);
        if (ref) return ref.kind;
    }
    return undefined;
}

/** What `selection` selects, told as get_editor_state tells it. Undefined for nothing, and what's gone. */
export function selectedIn(session: WasmSession, selection: UDocSelection): z.output<typeof selected> | undefined {
    return "wordprocessing" in selection ? tell(session, selection.wordprocessing) : undefined;
}
