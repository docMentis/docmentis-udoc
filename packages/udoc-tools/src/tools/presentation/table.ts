import type { TableCommand, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { gridOf } from "../../table.ts";
import { storyText } from "../../text.ts";
import type { OfficeTable, TableAt } from "../drawing/table/office.ts";
import { shapeOn } from "./shapes.ts";
import { presentationText } from "./text.ts";

/** Where a table is in a presentation: the graphic frame on a slide that holds it. */
const address = {
    slide: z.string().describe("The id of the slide the table is on."),
    shape: z.string().describe("The table's id, as read_slides gives it."),
};

/**
 * How a presentation names its tables for the table tools: a table is a
 * shape on a slide, a graphic frame holding it, deleted whole as a shape is.
 */
export const presentationTable = {
    docType: "presentation",
    address,
    reads: "read_slides",
    deletes: "delete_shapes deletes a table whole",
    errors: ["no_slide", "no_shape", "no_table"],
    paragraphProperties: presentationText.paragraphProperties,
    cellText: storyText,
    tableAt,
} as const satisfies OfficeTable<
    typeof address,
    "no_slide" | "no_shape" | "no_table",
    typeof presentationText.paragraphProperties
>;

/**
 * The table shape `shape` on slide `slide` holds. Rejects as `shapeOn` does,
 * and with a `no_table` `ToolError` for a shape that isn't a table.
 */
function tableAt(session: WasmSession, { slide, shape }: { slide: string; shape: string }): TableAt {
    const { node } = shapeOn(session, slide, shape);
    if (!("graphicFrame" in node) || !("table" in node.graphicFrame.graphic)) {
        throw new ToolError(
            "no_table",
            `Shape ${shape} isn't a table: read_slides gives a table's cells as \`table\`.`,
        );
    }
    const grid = gridOf(node.graphicFrame.graphic.table, `table ${shape}`, "delete_shapes deletes the table");
    const edit = (command: TableCommand): UDocCommand => ({
        presentation: { editShape: { container: { slide }, command: { editShapeTable: { id: shape, command } } } },
    });
    return { ...grid, edit };
}
