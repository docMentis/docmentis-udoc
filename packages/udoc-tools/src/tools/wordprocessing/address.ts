import type { TextCommand, TextStory, UDocCommand, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import type { Range } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { shapesIn } from "../../shapes.ts";
import {
    type PathText,
    type SectionStep,
    type TextStep,
    cellStep,
    drawingStep,
    sectionStep,
    stepFrom,
    stepsInText,
} from "../../steps.ts";
import { gridOf } from "../../table.ts";
import { blocksOf, drawingsOf } from "../../text.ts";

/** A path to a text in a Word document, as the text, table and shape tools take it. */
export const sectionTextPath = z
    .tuple([sectionStep], z.union([cellStep, drawingStep]))
    .describe(
        "The path to the text, a step a level, as read_document and find_text give it: `{ section }`; then any " +
            "of `{ table, row, column }`, a cell by its table's id and its row and column from 1, and " +
            "`{ drawing, shape }`, a shape's text in a drawing, each in the text before.",
    );

/** A path to a text in a Word document. */
export type SectionTextPath = z.output<typeof sectionTextPath>;

/** The codes of the `ToolError`s a path to a text in a Word document rejects with. */
export const SECTION_TEXT_ERRORS = ["no_section", "no_table", "no_cell", "no_drawing", "no_shape", "no_text"] as const;

/** How a Word document's table is deleted whole, which deleting its last row or column won't do. */
export const DELETING_TABLE = "delete_text deletes the table, its range running over it";

/** The story of section `section`'s body. Rejects with a `no_section` `ToolError` for a section there isn't. */
export function sectionStory(session: WasmSession, section: string): TextStory {
    const story = session.wordprocessing.model.root.section(section).story();
    if (!story) {
        throw new ToolError(
            "no_section",
            `The document has no section with the id ${section}: read_document gives them.`,
        );
    }
    return story;
}

/** `command`, run on section body `story`. */
function sectionEdit(story: TextStory, command: TextCommand): UDocCommand {
    return { wordprocessing: { editSectionText: { story: story.id, command } } };
}

/**
 * The text `at` reaches, each step found in the text the one before reaches:
 * a section's body, a cell of a table in it, a shape's in a drawing in it, and
 * so on. Rejects with a `no_section` `ToolError` for a section there isn't,
 * `no_table` for a table the text before hasn't, `no_cell` for a cell the
 * table hasn't, `no_drawing` for a drawing the text hasn't, `no_shape` for a
 * shape the drawing hasn't, and `no_text` for one that holds no text.
 */
export function sectionTextAt(session: WasmSession, [{ section }, ...steps]: SectionTextPath): PathText {
    const body = sectionStory(session, section);
    let text: PathText = {
        story: body,
        name: `section ${section}'s text`,
        edit: (command) => sectionEdit(body, command),
    };
    for (const step of steps) text = stepFrom(text, step, DELETING_TABLE);
    return text;
}

/**
 * The path to the text `selection` selects, and the range it runs between, as
 * a search match's selection gives it: in a section's body, a cell of a table
 * in it, a shape's in a drawing, as deep as it goes. Undefined for cells or
 * shapes selected whole, a header's or a footer's text, or text across
 * sections.
 */
export function sectionStepsOf(
    session: WasmSession,
    selection: UDocSelection,
): ({ at: [SectionStep, ...TextStep[]] } & Range) | undefined {
    if (!("wordprocessing" in selection)) return undefined;
    const { wordprocessing } = selection;
    if (wordprocessing === "none" || !("sectionText" in wordprocessing)) return undefined;
    const { section, selection: text } = wordprocessing.sectionText;
    const body = session.wordprocessing.model.root.section(section).story();
    const found = body && stepsInText(body, text);
    return found ? { at: [{ section }, ...found.steps], ...found.range } : undefined;
}

/** A text in a section, the path to it, and where it is in reading order: offsets, a level each. */
export interface SectionText {
    readonly at: SectionTextPath;
    readonly story: TextStory;
    readonly order: readonly number[];
}

/**
 * Each text `story` holds, reached by `at`, `story` first: each cell's of each
 * table in it, each shape's in each drawing in it, and those they hold in
 * turn, each with the path to it and where it is: `order`, then its offset in
 * `story` and its place there, a level each.
 */
export function* textsIn(story: TextStory, at: SectionTextPath, order: readonly number[] = []): Generator<SectionText> {
    yield { at, story, order };
    for (const { block, start } of blocksOf(story)) {
        if (!("table" in block)) continue;
        const { table } = block.table;
        const grid = gridOf(table, "", "");
        for (const [r, { cells }] of grid.rows.entries()) {
            for (const [c, cell] of cells.entries()) {
                const step = { table: table.id, row: r + 1, column: c + 1 };
                yield* textsIn(cell, [...at, step], [...order, start.offset, r * grid.columns.length + c]);
            }
        }
    }
    for (const { drawing, offset } of drawingsOf(story)) {
        for (const [index, shape] of Array.from(shapesIn(drawing.tree)).entries()) {
            if (!shape.textBody) continue;
            const step = { drawing: drawing.id, shape: shape.id };
            yield* textsIn(shape.textBody.story, [...at, step], [...order, offset, index]);
        }
    }
}
