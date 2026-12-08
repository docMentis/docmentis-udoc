import type { WasmSession, WordprocessingSelection } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { pointer } from "../../address.ts";
import { editorState, editorStateDescription, editorStateOutput } from "../../editor-state.ts";
import { tableSelectionText } from "../../table.ts";
import { blocksOf, drawingsOf, readUnits } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { sectionAddressOf, sectionTextAt } from "./address.ts";

/** The most characters of selected text given back: enough to see what it is, the rest a read away. */
const EXCERPT = 300;

const selected = z.object({
    section: z.string().optional().describe("The id of the section it's in. Absent for text across sections."),
    table: z.string().optional().describe("A table's id, for cells selected, or text in one."),
    row: z.int().min(1).optional().describe("The row of the cell whose text they're in, counting from 1."),
    column: z.int().min(1).optional().describe("Its column, counting from 1."),
    drawing: z.string().optional().describe("A drawing's id, for one selected, or text in a text box."),
    start: pointer.optional().describe("Where the text selected starts, an address's `start`."),
    end: pointer.optional().describe("Where it ends, an address's `end`: its start, for a caret."),
    header: z.literal(true).optional().describe("Present for text in a header, which the tools don't read."),
    footer: z.literal(true).optional().describe("Present for text in a footer, which the tools don't read."),
    text: z
        .string()
        .describe(
            `The text selected, at most ${EXCERPT} characters of it, cut short with …. Empty for a caret, where ` +
                "text they type goes.",
        ),
});

/** The one doc type this `get_editor_state` is for. */
const TYPES = ["wordprocessing"] as const;

/** What's open, the mode the agent is in, and who's in the Word document, where and on what. */
export const wordprocessingGetEditorState = defineTool({
    name: "get_editor_state",
    description: editorStateDescription(
        "the page they're on and the text they've selected, with where it is, as the editing tools take it. " +
            'What they\'ve selected is what they mean by "this" or "here".',
    ),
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
    }),
    readOnly: true,
    docTypes: TYPES,
    run: async (session, _input, context) =>
        editorState(session, TYPES, context, (selection, pointed) => {
            const told =
                selection !== undefined && "wordprocessing" in selection
                    ? tell(session, selection.wordprocessing)
                    : undefined;
            return {
                ...(pointed !== undefined ? { page: pointed.page + 1 } : {}),
                ...(told !== undefined ? { selected: told } : {}),
            };
        }),
});

/** A selection, told by where it is, as an address gives it, and the text it selects. */
function tell(session: WasmSession, selection: WordprocessingSelection): z.output<typeof selected> | undefined {
    if (selection === "none") return undefined;
    if ("headerText" in selection) return { section: selection.headerText.section, header: true, text: "" };
    if ("footerText" in selection) return { section: selection.footerText.section, footer: true, text: "" };
    if ("documentText" in selection) return { text: cut(across(session, selection.documentText)) };
    const address = sectionAddressOf(session, selection);
    if (address) {
        const { story } = sectionTextAt(session, address);
        const text = story ? readUnits(story).slice(address.start.offset, address.end.offset).join("") : "";
        return { ...address, text: cut(text) };
    }
    // Cells or a drawing selected whole.
    const { section, selection: inside } = selection.sectionText;
    const body = session.wordprocessing.model.root.section(section).story();
    if ("table" in inside) {
        const { table } = inside.table;
        const id = "cells" in table ? table.cells.table : table.cellText.table;
        const block = body && blocksOf(body).find(({ start }) => start.offset === inside.table.offset)?.block;
        const text = block && "table" in block ? tableSelectionText(block.table.table, table) : "";
        return { section, table: id, text: cut(text) };
    }
    if ("drawing" in inside) {
        const drawing = body && drawingsOf(body).find(({ offset }) => offset === inside.drawing.offset)?.drawing;
        return { section, ...(drawing ? { drawing: drawing.id } : {}), text: "" };
    }
    return { section, text: "" };
}

/** The text between a selection's ends in different sections, section by section, as a reader reads it. */
function across(
    session: WasmSession,
    { anchor, focus }: { anchor: { section: string; pos: number }; focus: { section: string; pos: number } },
): string {
    const { model } = session.wordprocessing;
    const ids = model.root.sectionIds();
    const [first, last] = [anchor, focus].sort(
        (a, b) => ids.indexOf(a.section) - ids.indexOf(b.section) || a.pos - b.pos,
    ) as [typeof anchor, typeof focus];
    const parts = [];
    for (let index = ids.indexOf(first.section); index >= 0 && index <= ids.indexOf(last.section); index++) {
        const id = ids[index]!;
        const units = readUnits(model.root.section(id).story() ?? { id, blocks: [] });
        const from = id === first.section ? first.pos : 0;
        const to = id === last.section ? last.pos : units.length;
        parts.push(units.slice(from, to).join(""));
    }
    return parts.join("");
}

/** `text` cut to {@link EXCERPT} characters, an ellipsis saying where. */
function cut(text: string): string {
    const characters = Array.from(text.trim());
    return characters.length <= EXCERPT ? characters.join("") : `${characters.slice(0, EXCERPT).join("")}…`;
}
