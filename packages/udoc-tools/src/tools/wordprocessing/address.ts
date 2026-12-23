import type { TextCommand, TextStory, UDocCommand, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type Range } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { shapesIn } from "../../shapes.ts";
import {
    type BodyStep,
    type PathText,
    type TextStep,
    bodyStep,
    cellStep,
    drawingStep,
    endnoteStep,
    footerStep,
    footnoteStep,
    headerStep,
    stepFrom,
    stepsInText,
} from "../../steps.ts";
import { gridOf } from "../../table.ts";
import { blocksOf, bodyStory, drawingsOf } from "../../text.ts";

/** A path to a text in a Word document's body, as the text, table and shape tools take it. */
export const bodyTextPath = z
    .tuple([bodyStep], z.union([cellStep, drawingStep]))
    .describe(
        "The path to the text, a step a level, as read_text and find_text give it: `{ body: true }`; then any " +
            "of `{ table, row, column }`, a cell by its table's id and its row and column from 1, and " +
            "`{ drawing, shape }`, a shape's text in a drawing, each in the text before.",
    );

/** A path to a text in a Word document's body. */
export type BodyTextPath = z.output<typeof bodyTextPath>;

/**
 * A path to a text in a Word document that the text, table and shape tools
 * edit: the body's, a header's, a footer's or a note's text first, then as
 * {@link bodyTextPath} goes on.
 */
export const editTextPath = z
    .tuple([z.union([bodyStep, headerStep, footerStep, footnoteStep, endnoteStep])], z.union([cellStep, drawingStep]))
    .describe(
        "The path to the text, a step a level, as read_text and find_text give it: first `{ body: true }`, the " +
            "body's text, every section's, or `{ header }` or `{ footer }`, by the id get_structure gives, whose edit every page " +
            "showing it shows, or `{ footnote }` or `{ endnote }`, by the id its reference gives; then any of " +
            "`{ table, row, column }`, a cell by its table's id and its row and column from 1, and " +
            "`{ drawing, shape }`, a shape's text in a drawing, each in the text before.",
    );

/** A path to a text in a Word document that the text, table and shape tools edit. */
export type EditTextPath = z.output<typeof editTextPath>;

/**
 * A path to any text of a Word document, as a read takes it: the body's, a
 * header's, a footer's or a note's text first, then as {@link bodyTextPath}
 * goes on.
 */
export const readTextPath = z
    .tuple([z.union([bodyStep, headerStep, footerStep, footnoteStep, endnoteStep])], z.union([cellStep, drawingStep]))
    .describe(
        "The path to the text, a step a level, as read_text, find_text and get_structure give it: first " +
            "`{ body: true }`, the body's text, every section's, or `{ header }` or `{ footer }`, by the id get_structure gives, or " +
            "`{ footnote }` or `{ endnote }`, by the id its reference gives; then any of `{ table, row, column }`, " +
            "a cell by its table's id and its row and column from 1, and `{ drawing, shape }`, a shape's text in " +
            "a drawing, each in the text before.",
    );

/** A path to any text of a Word document, as a read takes it. */
export type ReadTextPath = z.output<typeof readTextPath>;

/** The codes of the `ToolError`s a path to any text of a Word document rejects with. */
export const READ_TEXT_ERRORS = [
    "no_header",
    "no_footer",
    "no_note",
    "no_table",
    "no_cell",
    "no_drawing",
    "no_shape",
    "no_text",
] as const;

/** The codes of the `ToolError`s a path to a text in a Word document's body rejects with. */
export const BODY_TEXT_ERRORS = ["no_table", "no_cell", "no_drawing", "no_shape", "no_text"] as const;

/** The codes of the `ToolError`s a path to a text the tools edit rejects with. */
export const EDIT_TEXT_ERRORS = [...BODY_TEXT_ERRORS, "no_header", "no_footer", "no_note"] as const;

/** How a Word document's table is deleted whole, which deleting its last row or column won't do. */
export const DELETING_TABLE = "delete_text deletes the table, its range running over it";

/** `command`, run on the body's text. */
function bodyEdit(command: TextCommand): UDocCommand {
    return { wordprocessing: { editBodyText: { command } } };
}

/**
 * Where each section of the body ends, in order: the offset past the
 * paragraph mark ending it, and the body's end for the last. The section an
 * offset is in is the first ending past it.
 */
export function sectionEnds(session: WasmSession): number[] {
    const body = session.wordprocessing.model.root.body();
    const placed = blocksOf(body);
    // A block ends at its paragraph mark, which the body's last is the end of.
    const end = (placed.at(-1)?.end.offset ?? 0) + 1;
    // A section on the body's last mark is the body's own, which ends at its end anyway.
    const breaks = placed.flatMap(({ block, end: mark }) =>
        "paragraph" in block &&
        typeof block.paragraph.end === "object" &&
        block.paragraph.end.mark.section !== undefined &&
        mark.offset + 1 < end
            ? [mark.offset + 1]
            : [],
    );
    return [...breaks, end];
}

/** The section of the body offset `offset` is in, counting from 0: the last for one past them all. */
export function sectionAt(session: WasmSession, offset: number): number {
    const ends = sectionEnds(session);
    const index = ends.findIndex((end) => offset < end);
    return index < 0 ? ends.length - 1 : index;
}

/**
 * The text `at` reaches, each step found in the text the one before reaches:
 * the body's, a cell of a table in it, a shape's in a drawing in it, and so
 * on. Rejects with a `no_table` `ToolError` for a table the text before
 * hasn't, `no_cell` for a cell the table hasn't, `no_drawing` for a drawing
 * the text hasn't, `no_shape` for a shape the drawing hasn't, and `no_text`
 * for one that holds no text.
 */
export function bodyTextAt(session: WasmSession, [, ...steps]: BodyTextPath): PathText {
    let text: PathText = {
        story: session.wordprocessing.model.root.body(),
        name: "the body's text",
        edit: bodyEdit,
        select: (selection) => ({ wordprocessing: { bodyText: { selection } } }),
    };
    for (const step of steps) text = stepFrom(text, step, DELETING_TABLE);
    return text;
}

/**
 * The text `at` reaches, to edit, each step found in the text the one before
 * reaches, as {@link bodyTextAt} finds them: the body's, a header's, a
 * footer's or a note's text first. Rejects as it does, and with a
 * `no_header`, `no_footer` or `no_note` `ToolError` for a header, a footer or
 * a note there isn't.
 */
export function editTextAt(session: WasmSession, at: EditTextPath): PathText {
    return readTextAt(session, at);
}

/**
 * The text `at` reaches, to read, each step found in the text the one before
 * reaches, as {@link bodyTextAt} finds them: the body's, a header's, a
 * footer's or a note's text first. Rejects as it does, and with a
 * `no_header`, `no_footer` or `no_note` `ToolError` for a header, a footer or
 * a note there isn't.
 */
export function readTextAt(session: WasmSession, [first, ...steps]: ReadTextPath): PathText {
    if ("body" in first) return bodyTextAt(session, [first, ...steps]);
    let text = firstText(session, first);
    for (const step of steps) text = stepFrom(text, step, DELETING_TABLE);
    return text;
}

/**
 * The first section naming header or footer `band`, by `key`'s slot list,
 * counting from 0 — the one whose composition of it a selection in it names.
 * Undefined for one no section names.
 */
export function sectionNaming(session: WasmSession, key: "headers" | "footers", band: string): number | undefined {
    const { root } = session.wordprocessing.model;
    for (let section = 0; section < root.sectionCount(); section++) {
        if (
            root
                .section(section)
                .properties()
                ?.[key]?.some(({ id }) => id === band)
        ) {
            return section;
        }
    }
    return undefined;
}

/** The text of the header, footer or note `step` names. Rejects as {@link readTextAt} does. */
function firstText(session: WasmSession, step: Exclude<ReadTextPath[0], BodyStep>): PathText {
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
    if ("footnote" in step) {
        const note = step.footnote;
        return {
            story,
            name: `${name}'s text`,
            edit: (command) => ({ wordprocessing: { editFootnoteText: { note, command } } }),
            select: (selection) => ({ wordprocessing: { footnoteText: { note, selection } } }),
        };
    }
    const note = step.endnote;
    return {
        story,
        name: `${name}'s text`,
        edit: (command) => ({ wordprocessing: { editEndnoteText: { note, command } } }),
        select: (selection) => ({ wordprocessing: { endnoteText: { note, selection } } }),
    };
}

/**
 * The path to the text `selection` selects, and the range it runs between, as
 * a search match's selection gives it: in the body, a cell of a table in it,
 * a shape's in a drawing, as deep as it goes. Undefined for cells or shapes
 * selected whole, or a header's or a footer's text.
 */
export function bodyStepsOf(
    session: WasmSession,
    selection: UDocSelection,
): ({ at: [BodyStep, ...TextStep[]] } & Range) | undefined {
    if (!("wordprocessing" in selection)) return undefined;
    const { wordprocessing } = selection;
    if (wordprocessing === "none" || !("bodyText" in wordprocessing)) return undefined;
    const body = session.wordprocessing.model.root.body();
    const found = stepsInText(body, wordprocessing.bodyText.selection);
    return found ? { at: [{ body: true }, ...found.steps], ...found.range } : undefined;
}

/**
 * The path to the text `selection` selects, and the range it runs between, as
 * {@link bodyStepsOf} gives it, a header's or a footer's text too, by the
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
    return bodyStepsOf(session, selection);
}

/**
 * A text the path `at` reaches, its first step `First`'s — the body's, a
 * header's or a footer's — and where it is in reading order: offsets, a level
 * each.
 */
export interface TextAtPath<First extends EditTextPath[0] = BodyStep> {
    readonly at: [First, ...TextStep[]];
    readonly story: TextStory;
    readonly order: readonly number[];
}

/** Each text of the body, as {@link textsIn} gives them: the body's own first. */
export function textsInBody(session: WasmSession): Generator<TextAtPath> {
    return textsIn(session.wordprocessing.model.root.body(), [{ body: true }]);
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
): Generator<TextAtPath<First>> {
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
