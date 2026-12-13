import type { UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { range, rangeIn } from "../../address.ts";
import { ToolError } from "../../error.ts";
import type { OfficeShapes } from "./shape/office.ts";
import { type CellGiven, type OfficeTable, blockGiven, blockOf } from "./table/office.ts";
import { type OfficeText, RANGE_ERRORS, addressIn, rangeGivenIn, storyOf } from "./text/office.ts";

/**
 * What copy and paste take in an Office document, as the text, table and
 * shape tools name it: a range of a text, a block of a table's cells, or
 * shapes. Each doc type's copy and paste take one of them, and copy as the
 * editor's Copy would with it selected, paste as its Paste would.
 */
export interface OfficeClipboard {
    readonly text: Pick<OfficeText, "address" | "errors" | "textAt">;
    readonly table: Pick<OfficeTable, "address" | "errors" | "tableAt">;
    readonly shapes: Pick<OfficeShapes, "address" | "errors" | "shapesAt">;
}

/** A range of a text, as copy and paste take it, in `office`'s documents. */
export function textGiven<Address extends z.ZodRawShape>(office: { text: { address: Address } }) {
    return z.strictObject({ ...office.text.address, ...range });
}

/** A block of a table's cells, as copy and paste take it, in `office`'s documents. */
export function cellsGiven<Address extends z.ZodRawShape>(office: { table: { address: Address } }) {
    return z.strictObject({ ...office.table.address, ...blockGiven });
}

/** Shapes, as copy takes them, in `office`'s documents. */
export function shapesGiven<Address extends z.ZodRawShape>(office: { shapes: { address: Address } }) {
    return z.strictObject({ ...office.shapes.address });
}

/** The codes of the `ToolError`s finding a range of a text, a block of cells or shapes rejects with. */
export function officeErrors(office: OfficeClipboard) {
    return [
        ...office.text.errors,
        ...office.table.errors,
        ...office.shapes.errors,
        ...RANGE_ERRORS,
        "no_text",
        "no_cell",
        "not_together",
    ] as const;
}

/**
 * The selection of the range of a text `given` names, in `office`'s
 * documents. To copy: between its `start` and `end`, all of it where neither
 * is given, its last paragraph's end too, as all of it selected is. To paste
 * over: the range given, or a place at the end of all of it where none is.
 * Rejects as the text tools finding a range do, and with a `no_text`
 * `ToolError` for a shape without text.
 */
export function textSelected(
    session: WasmSession,
    office: OfficeClipboard,
    given: object,
    pasting: boolean,
): UDocSelection {
    const at = office.text.textAt(session, addressIn(office.text, given));
    const story = storyOf(at, pasting ? "insert_text gives it text first." : "nothing in it copies.");
    const asked = rangeGivenIn(given);
    const { start, end } = rangeIn(story, at.name, asked, !pasting);
    const none = asked.start === undefined && asked.end === undefined && asked.quote === undefined;
    return at.select({ range: { story: story.id, anchor: pasting && none ? end : start, focus: end } });
}

/**
 * The selection of the block of a table's cells `given` names, in `office`'s
 * documents. Rejects as the table tools finding a block do.
 */
export function cellsSelected(session: WasmSession, office: OfficeClipboard, given: object): UDocSelection {
    const table = office.table.tableAt(session, addressIn(office.table, given));
    const { from, to } = given as { from: CellGiven; to: CellGiven };
    return table.select({ cells: { table: table.table.id, ...blockOf(table, from, to) } });
}

/**
 * The selection of the shapes `given` names, in `office`'s documents, where
 * they're in one shape tree, as the editor selects shapes. Rejects as the
 * shape tools finding shapes do, and with a `not_together` `ToolError` for
 * shapes of more than one tree, such as a Word document's two drawings.
 */
export function shapesSelected(session: WasmSession, office: OfficeClipboard, given: object): UDocSelection {
    const [tree, ...others] = office.shapes.shapesAt(session, addressIn(office.shapes, given)).trees;
    if (!tree || others.length > 0) {
        throw new ToolError(
            "not_together",
            "The shapes are in different drawings, which aren't copied together: copy those of one drawing, or " +
                "the text the drawings are in, which takes them whole.",
        );
    }
    return tree.select({ shapes: [...new Set(tree.shapes.map(({ id }) => id))] });
}
