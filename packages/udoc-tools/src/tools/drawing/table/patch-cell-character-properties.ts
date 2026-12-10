import * as z from "zod";

import { cellRefs } from "../../../table.ts";
import { type CharacterGiven, characterPatch, characterProperties, givesProperty } from "../../../text-properties.ts";
import { defineTool } from "../../../tool.ts";
import { cellsGiven, type OfficeTable, tableChanged, tableIn, tableNow } from "./office.ts";

/** Character properties set on the text of a table's cells, the rest kept: the engine's `patchCellCharacterProperties`. */
export function patchCellCharacterProperties<
    Address extends z.ZodRawShape,
    Code extends string,
    Properties extends z.ZodRawShape,
    Read,
>(office: OfficeTable<Address, Code, Properties, Read>) {
    return defineTool({
        name: "patch_cell_character_properties",
        description:
            "Sets character properties of all the text of a table's cells, as one step to undo, as the editor's " +
            "Text tab does with the cells selected: each one given, of the cells in `rows` and `columns`, such as " +
            "a header row made bold, or every cell where neither is given. The rest stay as they were. Rows and " +
            `columns count from 1, as ${office.reads} gives the table's cells. patch_character_properties sets ` +
            "them on part of one cell's text.",
        input: z.strictObject({ ...office.address, ...cellsGiven, ...characterProperties }).refine(givesProperty, {
            message: `Give at least one property to set: ${Object.keys(characterProperties).join(", ")}.`,
        }),
        output: tableNow(office),
        errors: [...office.errors, "no_cell", "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const table = tableIn(session, office, input);
            const { rows, columns } = input as unknown as { rows?: number[]; columns?: number[] };
            const cells = cellRefs(table, rows, columns);
            const props = characterPatch(input as CharacterGiven, office.docType);
            session.execute(table.edit({ patchCellCharacterProperties: { cells, properties: { props } } }));
            return await tableChanged(session, office, input, context);
        },
    });
}
