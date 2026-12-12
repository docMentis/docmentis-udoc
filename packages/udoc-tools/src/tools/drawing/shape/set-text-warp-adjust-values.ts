import type { ShapeNode, TextWarp } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital } from "../../../address.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { guidesOf } from "../../../geometry.ts";
import { defineTool } from "../../../tool.ts";
import { recording, UNTRACKED } from "../../../track.ts";
import { type OfficeShapes, shapesChanged, shapesIn, shapesNow } from "./office.ts";

/** The adjust values that tune shapes' text warps set, the rest kept: the engine's `setTextWarpAdjustValues`. */
export function setTextWarpAdjustValues<Address extends z.ZodRawShape, Code extends string, Now extends z.ZodRawShape>(
    office: OfficeShapes<Address, Code, Now>,
) {
    return defineTool({
        name: "set_text_warp_adjust_values",
        description:
            `Tunes the warp the text of ${office.what} is drawn through, such as WordArt's arch or wave, as one ` +
            "step to undo, as dragging its handle does: each adjust value given, by the warp's name for it, `adj` " +
            "for a warp with one and `adj1`, `adj2` for one with more; the others as they are." +
            ` Returns ${office.nowSaid}.` +
            (office.docType === "wordprocessing" ? UNTRACKED : ""),
        input: z.strictObject({
            ...office.address,
            adjust: z
                .record(z.string(), z.int())
                .refine((given) => Object.keys(given).length > 0, { message: "Give at least one adjust value." })
                .describe(
                    "The adjust values, by name, each in the warp's own units: most a share of the text's box in " +
                        "100000ths, and an angle in 60000ths of a degree.",
                ),
        }),
        output: shapesNow(office),
        errors: [
            ...office.errors,
            ...(office.docType === "wordprocessing" ? (["untrackable"] as const) : []),
            "no_warp",
            "layout_not_ready",
        ],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            const { adjust } = input as unknown as { adjust: Record<string, number> };
            const commands = shapesIn(session, office, input).trees.flatMap((tree) =>
                tree.shapes.map(({ id, node, name }) => {
                    const warp = warpOf(node, name);
                    const own = Object.fromEntries(
                        (warp.adjustValues ?? []).flatMap(({ name: key, formula }) => {
                            const value = /^val (-?\d+)$/u.exec(formula.trim());
                            return value ? [[key, Number(value[1])]] : [];
                        }),
                    );
                    return tree.edit({ setTextWarpAdjustValues: { id, values: guidesOf({ ...own, ...adjust }) } });
                }),
            );
            executeAll(session, commands, recording(session, context));
            return await shapesChanged(session, office, input, context);
        },
    });
}

/** The warp `node`'s own text body names. Rejects with a `no_warp` `ToolError`, naming `name`, for one naming none. */
export function warpOf(node: ShapeNode, name: string): TextWarp {
    const warp = "shape" in node ? node.shape.textBody?.properties.warp : undefined;
    if (!warp) throw new ToolError("no_warp", `${capital(name)}'s text is drawn through no warp to tune.`);
    return warp;
}
