import type { TextCommand, TextStory, UDocCommand, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type Range, pointer } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { shapesIn } from "../../shapes.ts";
import {
    type PathText,
    type SectionStep,
    type TextStep,
    cellStep,
    drawingStep,
    endnoteStep,
    footerStep,
    footnoteStep,
    headerStep,
    sectionStep,
    stepFrom,
    stepsInText,
} from "../../steps.ts";
import { gridOf } from "../../table.ts";
import { blocksOf, bodyStory, drawingsOf } from "../../text.ts";

/** A path to a text in a Word document, as the text, table and shape tools take it. */
export const sectionTextPath = z
    .tuple([sectionStep], z.union([cellStep, drawingStep]))
    .describe(
        "The path to the text, a step a level, as read_text and find_text give it: `{ section }`; then any " +
            "of `{ table, row, column }`, a cell by its table's id and its row and column from 1, and " +
            "`{ drawing, shape }`, a shape's text in a drawing, each in the text before.",
    );

/** A path to a text in a Word document. */
export type SectionTextPath = z.output<typeof sectionTextPath>;

/**
 * A path to a text in a Word document that the text, table and shape tools
 * edit: a section's body, a header's or a footer's text first, then as
 * {@link sectionTextPath} goes on.
 */
export const editTextPath = z
    .tuple([z.union([sectionStep, headerStep, footerStep])], z.union([cellStep, drawingStep]))
    .describe(
        "The path to the text, a step a level, as read_text and find_text give it: first `{ section }`, a " +
            "section's body, or `{ header }` or `{ footer }`, by the id get_structure gives, whose edit every page " +
            "showing it shows; then any of `{ table, row, column }`, a cell by its table's id and its row and " +
            "column from 1, and `{ drawing, shape }`, a shape's text in a drawing, each in the text before.",
    );

/** A path to a text in a Word document that the text, table and shape tools edit. */
export type EditTextPath = z.output<typeof editTextPath>;

/**
 * A path to any text of a Word document, as a read takes it: a section's
 * body, a header's, a footer's or a note's text first, then as
 * {@link sectionTextPath} goes on.
 */
export const readTextPath = z
    .tuple(
        [z.union([sectionStep, headerStep, footerStep, footnoteStep, endnoteStep])],
        z.union([cellStep, drawingStep]),
    )
    .describe(
        "The path to the text, a step a level, as read_text, find_text and get_structure give it: first " +
            "`{ section }`, a section's body, or `{ header }` or `{ footer }`, by the id get_structure gives, or " +
            "`{ footnote }` or `{ endnote }`, by the id its reference gives; then any of `{ table, row, column }`, " +
            "a cell by its table's id and its row and column from 1, and `{ drawing, shape }`, a shape's text in " +
            "a drawing, each in the text before.",
    );

/** A path to any text of a Word document, as a read takes it. */
export type ReadTextPath = z.output<typeof readTextPath>;

/** Where a range of a Word document's text ends: in its text, or in the body, in a later section's. */
export const rangeEnd = z.strictObject({
    ...pointer.shape,
    section: z
        .string()
        .optional()
        .describe(
            "The section whose body it's in, where that's a later one than `at`'s: only where `at` is a section's " +
                "body, `[{ section }]`. Absent for `at`'s.",
        ),
});

/** Where a range of a Word document's text ends, as a tool gives it. */
export type RangeEnd = z.output<typeof rangeEnd>;

/** The codes of the `ToolError`s a path to any text of a Word document rejects with. */
export const READ_TEXT_ERRORS = [
    "no_section",
    "no_header",
    "no_footer",
    "no_note",
    "no_table",
    "no_cell",
    "no_drawing",
    "no_shape",
    "no_text",
] as const;

/** The codes of the `ToolError`s a path to a text in a Word document rejects with. */
export const SECTION_TEXT_ERRORS = ["no_section", "no_table", "no_cell", "no_drawing", "no_shape", "no_text"] as const;

/** The codes of the `ToolError`s a path to a text the tools edit rejects with. */
export const EDIT_TEXT_ERRORS = [...SECTION_TEXT_ERRORS, "no_header", "no_footer"] as const;

/** How a Word document's table is deleted whole, which deleting its last row or column won't do. */
export const DELETING_TABLE = "delete_text deletes the table, its range running over it";

/** The story of section `section`'s body. Rejects with a `no_section` `ToolError` for a section there isn't. */
export function sectionStory(session: WasmSession, section: string): TextStory {
    const story = session.wordprocessing.model.root.section(section).story();
    if (!story) {
        throw new ToolError(
            "no_section",
            `The document has no section with the id ${section}: get_structure gives them.`,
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
        select: (selection) => ({ wordprocessing: { sectionText: { section, selection } } }),
    };
    for (const step of steps) text = stepFrom(text, step, DELETING_TABLE);
    return text;
}

/**
 * The text `at` reaches, to edit, each step found in the text the one before
 * reaches, as {@link sectionTextAt} finds them: a section's body, a header's or
 * a footer's text first. Rejects as it does, and with a `no_header` or
 * `no_footer` `ToolError` for a header or a footer no section names.
 */
export function editTextAt(session: WasmSession, at: EditTextPath): PathText {
    return readTextAt(session, at);
}

/**
 * The text `at` reaches, to read, each step found in the text the one before
 * reaches, as {@link sectionTextAt} finds them: a section's body, a header's,
 * a footer's or a note's text first. Rejects as it does, and with a
 * `no_header`, `no_footer` or `no_note` `ToolError` for a header, a footer or
 * a note there isn't. A note's text isn't edited.
 */
export function readTextAt(session: WasmSession, [first, ...steps]: ReadTextPath): PathText {
    if ("section" in first) return sectionTextAt(session, [first, ...steps]);
    let text = firstText(session, first);
    for (const step of steps) text = stepFrom(text, step, DELETING_TABLE);
    return text;
}

/**
 * The first section naming header or footer `band`, by `key`'s slot list —
 * the one whose composition of it a selection in it names. Undefined for one
 * no section names.
 */
export function sectionNaming(session: WasmSession, key: "headers" | "footers", band: string): string | undefined {
    const { root } = session.wordprocessing.model;
    return root.sectionIds().find((section) =>
        root
            .section(section)
            .properties()
            ?.[key]?.some(({ id }) => id === band),
    );
}

/** The text of the header, footer or note `step` names. Rejects as {@link readTextAt} does. */
function firstText(session: WasmSession, step: Exclude<ReadTextPath[0], SectionStep>): PathText {
    const { model } = session.wordprocessing;
    const [story, name, error] =
        "header" in step
            ? [model.header(step.header).story(), `header ${step.header}`, "no_header"]
            : "footer" in step
              ? [model.footer(step.footer).story(), `footer ${step.footer}`, "no_footer"]
              : "footnote" in step
                ? [model.footnote(step.footnote).story(), `footnote ${step.footnote}`, "no_note"]
                : [model.endnote(step.endnote).story(), `endnote ${step.endnote}`, "no_note"];
    if (!story) {
        const from = error === "no_note" ? "its reference in a read gives it" : "get_structure gives them";
        throw new ToolError(error, `The document has no ${name.replace(" ", " with the id ")}: ${from}.`);
    }
    if ("header" in step) {
        const { header } = step;
        const section = sectionNaming(session, "headers", header);
        return {
            story,
            name: `${name}'s text`,
            edit: (command) => ({ wordprocessing: { editHeaderText: { header, command } } }),
            select: (selection) => {
                if (section === undefined) throw new Error(`No section names ${name}.`);
                return { wordprocessing: { headerText: { section, header, selection } } };
            },
        };
    }
    if ("footer" in step) {
        const { footer } = step;
        const section = sectionNaming(session, "footers", footer);
        return {
            story,
            name: `${name}'s text`,
            edit: (command) => ({ wordprocessing: { editFooterText: { footer, command } } }),
            select: (selection) => {
                if (section === undefined) throw new Error(`No section names ${name}.`);
                return { wordprocessing: { footerText: { section, footer, selection } } };
            },
        };
    }
    return {
        story,
        name: `${name}'s text`,
        edit: () => {
            throw new Error(`${name}'s text isn't edited.`);
        },
        select: () => {
            throw new Error(`${name}'s text isn't selected by a tool.`);
        },
    };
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

/**
 * The path to the text `selection` selects, and the range it runs between, as
 * {@link sectionStepsOf} gives it, a header's or a footer's text too, by the
 * header's or the footer's own id. Undefined as it is, but for a header's or
 * a footer's text.
 */
export function textStepsOf(
    session: WasmSession,
    selection: UDocSelection,
): ({ at: EditTextPath } & Range) | undefined {
    if (!("wordprocessing" in selection)) return undefined;
    const { wordprocessing } = selection;
    if (wordprocessing === "none") return undefined;
    if ("headerText" in wordprocessing) {
        const { header, selection: text } = wordprocessing.headerText;
        const story = session.wordprocessing.model.header(header).story();
        const found = story && stepsInText(story, text);
        return found ? { at: [{ header }, ...found.steps], ...found.range } : undefined;
    }
    if ("footerText" in wordprocessing) {
        const { footer, selection: text } = wordprocessing.footerText;
        const story = session.wordprocessing.model.footer(footer).story();
        const found = story && stepsInText(story, text);
        return found ? { at: [{ footer }, ...found.steps], ...found.range } : undefined;
    }
    return sectionStepsOf(session, selection);
}

/**
 * A text the path `at` reaches, its first step `First`'s — a section's body's,
 * a header's or a footer's — and where it is in reading order: offsets, a
 * level each.
 */
export interface SectionText<First extends EditTextPath[0] = SectionStep> {
    readonly at: [First, ...TextStep[]];
    readonly story: TextStory;
    readonly order: readonly number[];
}

/**
 * Each text `story` holds, reached by `at`, `story` first: each cell's of each
 * table in it, each shape's in each drawing in it, and those they hold in
 * turn, each with the path to it and where it is: `order`, then its offset in
 * `story` and its place there, a level each.
 */
export function* textsIn<First extends EditTextPath[0]>(
    story: TextStory,
    at: [First, ...TextStep[]],
    order: readonly number[] = [],
): Generator<SectionText<First>> {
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
            // A box continuing a chain of linked text boxes holds no story: the chain's first box holds it.
            const story = bodyStory(shape.textBody);
            if (!story) continue;
            const step = { drawing: drawing.id, shape: shape.id };
            yield* textsIn(story, [...at, step], [...order, offset, index]);
        }
    }
}
