import type { Binding } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { execute } from "../../edit.ts";
import { slideStep } from "../../steps.ts";
import { defineTool } from "../../tool.ts";
import { tagGiven } from "../drawing/binding/bind-text.ts";
import { type Listed, bindingListed, inState, listed } from "../drawing/binding/office.ts";
import { presentationBindings } from "./bindings.ts";
import { shapeOn } from "./shapes.ts";

/** Binds shapes of a template's slide by a condition, which keeps each where it holds. */
export const presentationSetShapeBinding = defineTool({
    name: "set_shape_binding",
    description:
        "Makes shapes on a template's slide binding places, as one step to undo, as the editor's Bind on a " +
        "shape does: each by a condition, `{{#if deal.international}}`, which a fill keeps the shape where it " +
        "holds and takes it away where it doesn't, a group with every shape in it. A shape takes a condition " +
        "only: bind_text binds its text. Returns each binding place, as list_bindings gives it.",
    input: z.strictObject({
        at: z.tuple([slideStep]).describe("Where they are: `[{ slide }]`, the slide's id."),
        shapes: z.array(z.string()).min(1).describe("The shapes' ids, as read_slides gives them."),
        tag: z.string().describe("The condition's tag: `{{#if deal.international}}`, or `{{#if not deal.secured}}`."),
    }),
    output: z.object({
        bound: z
            .array(bindingListed(presentationBindings))
            .describe("Each binding place it made, in the order given, as list_bindings gives it."),
    }),
    errors: ["not_template", "bad_tag", "no_slide", "no_shape"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { at: [{ slide }], shapes, tag }) => {
        inState(session, presentationBindings, "template", "only a template's shapes are bound.");
        const { condition } = tagGiven(tag, "the tag", ["condition"]) as Extract<Binding, { condition: unknown }>;
        const ids = [...new Set(shapes)];
        for (const id of ids) shapeOn(session, slide, id);
        execute(session, {
            presentation: {
                editShape: { container: { slide }, command: { setShapeBinding: { ids, binding: { condition } } } },
            },
        });
        const entries = new Map(listed(session, presentationBindings).map((entry) => [entry.id, entry]));
        return { bound: ids.map((id) => entries.get(id) ?? ({ id, tag } as Listed)) as never };
    },
});
