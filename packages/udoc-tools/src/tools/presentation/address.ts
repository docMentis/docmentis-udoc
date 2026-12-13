import type { ShapeContainerRef, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import type { Range } from "../../address.ts";
import {
    type CellStep,
    type NotesStep,
    type PathText,
    type ShapeStep,
    type SlideStep,
    type TreeAt,
    cellInTree,
    cellStep,
    notesStep,
    shapeStep,
    shapeTextIn,
    slideStep,
    stepInShapes,
} from "../../steps.ts";
import { slideNamed } from "./slides.ts";

/** A presentation path's first step: the shapes on a slide, or in its speaker notes. */
const shapesStep = z.union([slideStep, notesStep]);

/** A path to the shapes on a slide or in its speaker notes, as the table and shape tools take it. */
export const slideShapesPath = z
    .tuple([shapesStep])
    .describe(
        "Where they are: `[{ slide }]`, the slide's id, or `[{ notes }]`, the slide's id, for its speaker notes.",
    );

/** A path to a text in a presentation, as the text tools take it. */
export const slideTextPath = z
    .tuple([shapesStep, z.union([shapeStep, cellStep])])
    .describe(
        "The path to the text, as read_slides and find_text give it: `{ slide }`, or `{ notes }` for its speaker " +
            "notes, by the slide's id; then `{ shape }`, or `{ table, row, column }`, a cell by its table's id and " +
            "its row and column from 1.",
    );

/** A path to the shapes on a slide or in its speaker notes. */
export type SlideShapesPath = z.output<typeof slideShapesPath>;

/** A path to a text in a presentation. */
export type SlideTextPath = z.output<typeof slideTextPath>;

/** The codes of the `ToolError`s a path to a text in a presentation rejects with. */
export const SLIDE_TEXT_ERRORS = ["no_slide", "no_shape", "no_text", "no_table", "no_cell"] as const;

/** How a presentation's table is deleted whole, which deleting its last row or column won't do. */
export const DELETING_TABLE = "delete_shapes deletes the table";

/**
 * The shapes `step` reaches: a slide's, or its speaker notes'. Rejects with a
 * `no_slide` `ToolError` for a slide there isn't.
 */
export function treeAt(session: WasmSession, step: SlideStep | NotesStep): TreeAt {
    const container: ShapeContainerRef = "notes" in step ? { notes: step.notes } : { slide: step.slide };
    const slide = "notes" in step ? step.notes : step.slide;
    slideNamed(session, slide);
    return {
        tree: session.presentation.model.shapeTree(container).dump() ?? undefined,
        name: "notes" in step ? `slide ${slide}'s notes page` : `slide ${slide}`,
        edit: (command) => ({ presentation: { editShape: { container, command } } }),
        select: (selection) => ({ presentation: { shapes: { container, selection } } }),
    };
}

/**
 * The text `at` reaches: a shape's, or a table cell's. Rejects with a
 * `no_slide` `ToolError` for a slide there isn't, `no_shape` for a shape it
 * hasn't, `no_text` for one that holds no text, `no_table` for a shape that
 * isn't a table and `no_cell` for a cell it hasn't.
 */
export function slideTextAt(session: WasmSession, [first, second]: SlideTextPath): PathText {
    const tree = treeAt(session, first);
    return "shape" in second ? shapeTextIn(tree, second.shape) : cellInTree(tree, second, DELETING_TABLE);
}

/**
 * The path to the text `selection` selects in a shape on a slide or in its
 * notes, and the range it runs between, as a search match's selection gives
 * it. Undefined for shapes or cells selected whole, or what's no longer there.
 */
export function slideStepsOf(
    session: WasmSession,
    selection: UDocSelection,
): ({ at: [SlideStep | NotesStep, ShapeStep | CellStep] } & Range) | undefined {
    if (!("presentation" in selection)) return undefined;
    const { presentation } = selection;
    if (typeof presentation !== "object" || !("shapes" in presentation)) return undefined;
    const { container, selection: shapes } = presentation.shapes;
    const tree = session.presentation.model.shapeTree(container).dump();
    const found = tree && stepInShapes(tree, shapes);
    if (!found) return undefined;
    const first = "notes" in container ? { notes: container.notes } : { slide: container.slide };
    return { at: [first, found.step], ...found.range };
}
