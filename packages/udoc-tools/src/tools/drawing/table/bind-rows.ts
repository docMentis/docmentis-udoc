import type { TableBindingRow } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../../edit.ts";
import { rowAt } from "../../../table.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type Listed, type OfficeBindings, bindingListed, inState, listed } from "../automation/office.ts";
import { type PlaceGiven, placeGiven } from "../automation/tags.ts";
import { type OfficeTable, minting, tableChanged, tableIn, tableNow } from "./office.ts";

/** The kinds of binding a tag binding rows makes: a variable binds text, so not one. */
const PLACES = ["repeat", "condition", "choice"];

/** Binds a run of a template's table's rows: a repeat, a condition or a choice around them. */
export function bindRows<Address extends z.ZodRawShape, Code extends string, Read>(
    office: OfficeBindings,
    table: OfficeTable<Address, Code, z.ZodRawShape, Read>,
) {
    return defineTool({
        name: "bind_rows",
        description:
            "Makes a run of a template's table's rows a binding place, as one step to undo, as the editor's Bind " +
            "on rows does: a repeat, `{{#holding in holdings}}`, which a fill writes the rows again for each item " +
            "in, their cells' bindings bound to it; a condition, `{{#if deal.secured}}`, which keeps the rows " +
            "where it holds; or a choice, `{{#choose fund.rating}}`, the rows its first option's, `option`. A run " +
            "cutting across a binding place grows to take it whole. Rows count from 1, as " +
            `${table.reads} gives the table's cells, those in binding places too. Returns the binding place, as ` +
            "list_bindings gives it, and the table now." +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...table.address,
            rows: z
                .object({
                    from: z.int().min(1).describe("The first row it is to hold, counting from 1."),
                    to: z.int().min(1).describe("The last, the same row for one."),
                })
                .describe("The rows it is to hold."),
            tag: z
                .string()
                .describe(
                    "Its tag: a repeat's, `{{#holding in holdings}}`, with no `join` or `last`; a condition's, " +
                        "`{{#if deal.secured}}`; or a choice's, `{{#choose fund.rating}}`.",
                ),
            option: z
                .string()
                .optional()
                .describe('A choice\'s first option\'s tag, `{{:when "low" "medium"}}`. Only for a choice.'),
        }),
        output: z.object({
            bound: bindingListed(office).describe("The binding place it made, as list_bindings gives it."),
            ...tableNow(table).shape,
        }),
        errors: [
            "not_template",
            "bad_tag",
            ...table.errors,
            "no_cell",
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(session, office, "template", "only a template's rows are bound.");
            const { rows, tag, option } = input as unknown as {
                rows: { from: number; to: number };
                tag: string;
                option?: string;
            };
            const given = placeGiven(tag, option, PLACES, "rows");
            const at = tableIn(session, table, input);
            const ends = [rowAt(at, rows.from).id, rowAt(at, rows.to).id];
            const mint = minting(session);
            const id = mint();
            execute(
                session,
                at.edit({ bindRows: { rows: ends, place: rowPlace(given, id, mint) } }),
                recording(session, context),
            );
            const bound = listed(session, office).find((entry) => entry.id === id) ?? ({ id, tag } as Listed);
            return { bound, ...(await tableChanged(session, table, input, context)) } as never;
        },
    });
}

/** The row binding place, by id `id`, binding what `given` does, a choice's option by an id `mint` gives. */
function rowPlace({ binding, option }: PlaceGiven, id: string, mint: () => string): TableBindingRow {
    if ("repeat" in binding) return { repeat: { id, binding: binding.repeat } };
    if ("condition" in binding) return { condition: { id, binding: binding.condition } };
    if (!("choice" in binding) || !option) throw new Error("A row binding place is a repeat, a condition or a choice.");
    return { choice: { id, binding: binding.choice, options: [{ id: mint(), binding: option }] } };
}
