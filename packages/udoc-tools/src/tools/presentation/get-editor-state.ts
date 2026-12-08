import type { PresentationSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { pointer } from "../../address.ts";
import { editorState, editorStateDescription, editorStateOutput } from "../../editor-state.ts";
import { shapesOf } from "../../shapes.ts";
import type { AnyShape } from "../../shapes.ts";
import { tableSelectionText } from "../../table.ts";
import { selectedText, storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { slideAddressOf } from "./address.ts";

/** The most characters of selected text given back: enough to see what it is, the rest a read away. */
const EXCERPT = 300;

const shape = z.object({
    id: z.string().describe("Its id."),
    name: z.string().describe("Its name, such as `Title 1`. Empty for a shape without one."),
});

const notes = z
    .literal(true)
    .optional()
    .describe("Present where it's in the slide's speaker notes rather than on the slide.");

const excerpt = `at most ${EXCERPT} characters of it, cut short with …`;

/** Where in its text a selection runs: what an editing tool's address takes, with the slide's and the shape's ids. */
const at = {
    start: pointer.optional().describe("Where the text selected starts, an address's `start`."),
    end: pointer.optional().describe("Where it ends, an address's `end`: its start, for a caret."),
};

const selected = z.union([
    z.object({ slides: z.array(z.int().min(1)).describe("Whole slides, by number.") }),
    z.object({ sections: z.array(z.string()).describe("Whole sections, by name, with their slides.") }),
    z.object({
        shapes: z.array(shape).describe("Whole shapes."),
        notes,
        text: z.string().optional().describe(`The text they hold, ${excerpt}. Absent for shapes without text.`),
    }),
    z.object({
        textIn: shape.describe("A shape whose text they're in."),
        notes,
        ...at,
        text: z.string().describe(`The text selected, ${excerpt}. Empty for a caret, where text they type goes.`),
    }),
    z.object({
        cellsIn: shape.describe("A table some of whose cells they've selected, or text in one."),
        notes,
        row: z.int().min(1).optional().describe("The row of the cell whose text they're in, counting from 1."),
        column: z.int().min(1).optional().describe("Its column, counting from 1."),
        ...at,
        text: z.string().describe(`The text selected, ${excerpt}: a tab between cells and a line between rows.`),
    }),
]);

/** The one doc type this `get_editor_state` is for. */
const TYPES = ["presentation"] as const;

/** What's open, the mode the agent is in, and who's in the presentation, where and on what. */
export const presentationGetEditorState = defineTool({
    name: "get_editor_state",
    description: editorStateDescription(
        "the slide they're on and what they've selected, by slide number, shape name and text, and for text, " +
            'where it is, as the editing tools take it. What they\'ve selected is what they mean by "this" or ' +
            '"here".',
    ),
    input: z.strictObject({}),
    output: editorStateOutput(TYPES, "`pptx`, say, or `potx` for a template", {
        slide: z
            .int()
            .min(1)
            .optional()
            .describe(
                "The slide they're on, by number: where their selection is, else their pointer, " +
                    "or in the editor you share, the slide in view.",
            ),
        selected: selected.optional().describe("What they've selected. Absent for nothing."),
    }),
    readOnly: true,
    docTypes: TYPES,
    run: async (session, _input, context) => {
        const numbers = new Map(session.presentation.model.root.slideIds().map((id, index) => [id, index + 1]));
        return editorState(session, TYPES, context, (selection, at) => {
            const told =
                selection !== undefined && "presentation" in selection
                    ? tell(session, selection.presentation, numbers)
                    : {};
            // Every plane but the slide masters' has a page per slide, in slide order.
            const pointed =
                at !== undefined && session.planeKind(at.plane) !== "slideMasters" ? at.page + 1 : undefined;
            const slide = told.slide ?? pointed ?? told.first;
            return {
                ...(slide !== undefined ? { slide } : {}),
                ...(told.selected !== undefined ? { selected: told.selected } : {}),
            };
        });
    },
});

/**
 * A selection, told by the numbers of the slides and the names of the shapes it
 * names and the text it selects: what's selected, the slide it's on where it's
 * on one, and the first slide it names where it names slides whole.
 */
function tell(
    session: WasmSession,
    selection: PresentationSelection,
    numbers: ReadonlyMap<string, number>,
): { selected?: z.output<typeof selected>; slide?: number; first?: number } {
    if (selection === "none") return {};
    if ("slides" in selection) {
        const slides = selection.slides.ids.flatMap((id) => numbers.get(id) ?? []).sort((a, b) => a - b);
        const [first] = slides;
        return first === undefined ? {} : { selected: { slides }, first };
    }
    if ("slideSections" in selection) {
        const ids = new Set(selection.slideSections.ids);
        const sections = session.presentation.model.root
            .slideSectionList()
            .sections.filter((section) => ids.has(section.id));
        const first = sections.flatMap((section) => section.slideIds.flatMap((id) => numbers.get(id) ?? []));
        return sections.length === 0
            ? {}
            : {
                  selected: { sections: sections.map((section) => section.name) },
                  ...(first.length > 0 ? { first: Math.min(...first) } : {}),
              };
    }
    const { container, selection: inside } = selection.shapes;
    const slide = numbers.get("notes" in container ? container.notes : container.slide);
    if (slide === undefined) return {};
    const tree = session.presentation.model.shapeTree(container).dump();
    const shapes = new Map(tree ? Array.from(shapesOf(tree), (shape) => [shape.id, shape]) : []);
    const ids =
        "shapes" in inside ? inside.shapes : "shapeText" in inside ? [inside.shapeText[0]] : [inside.shapeTable[0]];
    const found = ids.flatMap((id) => shapes.get(id) ?? []);
    const [first] = found;
    if (first === undefined) return { slide };
    const named = ({ id, nonVisual }: AnyShape) => ({ id, name: nonVisual.name });
    const at = "notes" in container ? { notes: true as const } : {};
    // Where text selected is, as an address gives it: its range, and a cell's row and column.
    const address = slideAddressOf(session, container, inside);
    const where = address
        ? {
              ...("row" in address ? { row: address.row, column: address.column } : {}),
              start: address.start,
              end: address.end,
          }
        : {};
    if ("shapeText" in inside) {
        const text = first.textBody ? cut(selectedText(first.textBody.story, inside.shapeText[1])) : "";
        return { slide, selected: { textIn: named(first), ...at, ...where, text } };
    }
    if ("shapeTable" in inside) {
        const table = first.graphic && "table" in first.graphic ? first.graphic.table : undefined;
        const text = table ? cut(tableSelectionText(table, inside.shapeTable[1])) : "";
        return { slide, selected: { cellsIn: named(first), ...at, ...where, text } };
    }
    const text = cut(found.flatMap(({ textBody }) => (textBody ? [storyText(textBody.story)] : [])).join("\n"));
    return { slide, selected: { shapes: found.map(named), ...at, ...(text ? { text } : {}) } };
}

/** `text` cut to {@link EXCERPT} characters, an ellipsis saying where. */
function cut(text: string): string {
    const characters = Array.from(text.trim());
    return characters.length <= EXCERPT ? characters.join("") : `${characters.slice(0, EXCERPT).join("")}…`;
}
