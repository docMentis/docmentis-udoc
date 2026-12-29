import type {
    ShapeGraphicFrameLocks,
    TextDrawingWrapDistance,
    TextFloatingPlacement,
    UDocCommand,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { settled } from "../../settle.ts";
import { defineTool } from "../../tool.ts";
import { recording, UNTRACKED } from "../../track.ts";
import { shapesChanged, shapesNow } from "../drawing/shape/office.ts";
import {
    floatingOf,
    floatingPlacement,
    type FloatingPlacementGiven,
    LOCKS,
    WRAP_DISTANCE,
} from "./drawing-settings.ts";
import { wordDrawingsRead } from "./read-text.ts";
import type { EditTextPath } from "./address.ts";
import { drawingsAt, wordprocessingShapes } from "./shapes.ts";

const office = wordprocessingShapes;

/** Where drawings are, as the tools setting a drawing's own settings take them: the text, and their ids. */
const address = {
    at: office.address.at,
    drawings: z
        .array(z.string())
        .min(1)
        .describe("The drawings' ids, as read_text gives them among a paragraph's drawings."),
};

/** What a description calls the drawings a tool sets. */
const WHAT = "drawings in the text `at` reaches: its pictures, text boxes and shapes";

/** The errors of a tool that sets a drawing's own settings. */
const ERRORS = [...office.errors, "untrackable", "layout_not_ready"] as const;

/** What a drawing tool's description ends with: what it answers, and that Track Changes can't record it. */
const ENDING = ` Returns ${office.nowSaid}; read_shape_properties reads each one's settings.${UNTRACKED}`;

/** The farthest a side's clearance goes, in points: 22 inches, Word's page. */
const FARTHEST = 1584;

/** How a drawing stands in the text set: in its line, or floating on its page: the engine's `setDrawingPlacement`. */
export const wordprocessingSetDrawingPlacement = defineTool({
    name: "set_drawing_placement",
    description:
        `Sets how ${WHAT} stand in the text, as one step to undo, as Word's Wrap Text and Position do: ` +
        "`inline`, in its line as a character, or floating on its page, placed as `placement` says, with the " +
        "text wrapping around it as `wrap` says. A floating one keeps each field not given. One in the line now " +
        "starts where it stands on its page, measured from the page, or at its paragraph's start where it isn't " +
        "laid out, in front of the text, as `wrap: none` has it, and may overlap others. read_shape_properties " +
        `gives each one's placement as this takes it.${ENDING}`,
    input: z.strictObject({
        ...address,
        placement: z
            .union([z.literal("inline"), floatingPlacement])
            .describe("`inline`, or a floating placement: its fields, each optional."),
    }),
    output: shapesNow(office),
    errors: ERRORS,
    readOnly: false,
    docTypes: [office.docType],
    run: async (session, input, context) => {
        const { at, drawings, placement } = input as unknown as z.output<z.ZodObject<typeof address>> & {
            placement: "inline" | FloatingPlacementGiven;
        };
        const { placed, edit } = drawingsAt(session, { at, drawings });
        const revision = recording(session, context);
        const commands: UDocCommand[] = [];
        for (const { drawing, offset } of placed) {
            if (placement === "inline") {
                commands.push(edit(offset, { setDrawingPlacement: { placement: "inline" } }));
                continue;
            }
            const was = drawing.placement;
            // One made to float may overlap others, as one Word makes float may.
            const floating =
                typeof was === "object" && "floating" in was
                    ? was.floating
                    : {
                          ...(placement.horizontal && placement.vertical ? {} : await standing(drawing.id)),
                          allowOverlap: true,
                      };
            commands.push(
                edit(offset, { setDrawingPlacement: { placement: { floating: floatingOf(placement, floating) } } }),
            );
        }
        executeAll(session, commands, revision);
        return await shapesChanged(session, office, { at, shapes: drawings }, context);

        /** Where drawing `id`, in its line now, stands on its page, measured from the page: none where it isn't laid out. */
        async function standing(id: string): Promise<TextFloatingPlacement> {
            const [read] = await settled(context, () => wordDrawingsRead(session, at, [id]));
            if (read?.x === undefined || read.y === undefined) return {};
            return {
                horizontal: { relativeTo: "page", alignment: { absolute: read.x } },
                vertical: { relativeTo: "page", alignment: { absolute: read.y } },
            };
        }
    },
});

/** A drawing's size set: the engine's `setDrawingExtents`. */
export const wordprocessingSetDrawingExtents = defineTool({
    name: "set_drawing_extents",
    description:
        `Sets the size of ${WHAT}, as one step to undo, as Word's Height and Width do: the box each ` +
        "takes in the text, with what it draws scaled to fill it. One whose proportions are locked, as " +
        "read_shape_properties' `locks` has `noChangeAspect`, as a picture's usually are, keeps them: given one " +
        "side, the other follows; given both, each is as given. One not locked keeps the side not given." +
        ENDING,
    input: z
        .strictObject({
            ...address,
            width: z.number().gt(0).max(FARTHEST).optional().describe("Its width, in points."),
            height: z.number().gt(0).max(FARTHEST).optional().describe("Its height, in points."),
        })
        .refine((given) => given.width !== undefined || given.height !== undefined, {
            message: "Give `width`, `height` or both.",
        }),
    output: shapesNow(office),
    errors: ERRORS,
    readOnly: false,
    docTypes: [office.docType],
    run: async (session, input, context) => {
        const { at, drawings, width, height } = input as unknown as z.output<z.ZodObject<typeof address>> & {
            width?: number;
            height?: number;
        };
        const { placed, edit } = drawingsAt(session, { at, drawings });
        const commands = placed.map(({ drawing, offset }) => {
            const was = drawing.extents;
            const locked = drawing.locks?.noChangeAspect === true && was.width > 0 && was.height > 0;
            const extents = {
                width: width ?? (locked && height !== undefined ? (height * was.width) / was.height : was.width),
                height: height ?? (locked && width !== undefined ? (width * was.height) / was.width : was.height),
            };
            return edit(offset, { setDrawingExtents: { extents } });
        });
        executeAll(session, commands, recording(session, context));
        return await shapesChanged(session, office, { at, shapes: drawings }, context);
    },
});

/** How far a drawing's text keeps clear of it set: the engine's `setDrawingWrapDistance`. */
export const wordprocessingSetDrawingWrapDistance = defineTool({
    name: "set_drawing_wrap_distance",
    description:
        `Sets how far the text keeps clear of ${WHAT} on each side, as one step to undo, as Word's ` +
        "Distance from text does: each side given, the others as they are. It shows on a floating one whose " +
        "text wraps around it; read_shape_properties' `wrapDistance` gives each one's." +
        ENDING,
    input: z
        .strictObject({
            ...address,
            ...(Object.fromEntries(
                Object.entries(WRAP_DISTANCE).map(([side, said]) => [
                    side,
                    z.number().min(0).max(FARTHEST).optional().describe(said),
                ]),
            ) as Record<keyof TextDrawingWrapDistance, z.ZodOptional<z.ZodNumber>>),
        })
        .refine((given: object) => Object.keys(WRAP_DISTANCE).some((side) => side in given), {
            message: `Give at least one side: ${Object.keys(WRAP_DISTANCE).join(", ")}.`,
        }),
    output: shapesNow(office),
    errors: ERRORS,
    readOnly: false,
    docTypes: [office.docType],
    run: async (session, input, context) => {
        const { at, drawings, ...given } = input as unknown as z.output<z.ZodObject<typeof address>> &
            Partial<TextDrawingWrapDistance>;
        const { placed, edit } = drawingsAt(session, { at, drawings });
        const commands = placed.map(({ drawing, offset }) => {
            const was = drawing.distance ?? { top: 0, bottom: 0, left: 0, right: 0 };
            const distance = {
                top: given.top ?? was.top,
                bottom: given.bottom ?? was.bottom,
                left: given.left ?? was.left,
                right: given.right ?? was.right,
            };
            return edit(offset, { setDrawingWrapDistance: { distance } });
        });
        executeAll(session, commands, recording(session, context));
        return await shapesChanged(session, office, { at, shapes: drawings }, context);
    },
});

/** The edits a drawing refuses set: the engine's `setDrawingLocks`. */
export const wordprocessingSetDrawingLocks = defineTool({
    name: "set_drawing_locks",
    description:
        `Sets which edits ${WHAT} refuse, as one step to undo, as Word's Lock aspect ratio does: each ` +
        "lock given on or off, the others as they are. read_shape_properties' `locks` gives those on." +
        ENDING,
    input: z.strictObject({
        ...address,
        locks: z
            .strictObject(
                Object.fromEntries(LOCKS.map((lock) => [lock, z.boolean().optional()])) as Record<
                    (typeof LOCKS)[number],
                    z.ZodOptional<z.ZodBoolean>
                >,
            )
            .refine((given) => Object.keys(given).length > 0, { message: "Give at least one lock." })
            .describe(
                "Each lock on or off: `noChangeAspect`, its proportions kept as it's resized; `noMove`; " +
                    "`noResize`; `noSelect`; `noGroup`; `noDrilldown`, its shapes not selected into.",
            ),
    }),
    output: shapesNow(office),
    errors: ERRORS,
    readOnly: false,
    docTypes: [office.docType],
    run: async (session, input, context) => {
        const { at, drawings, locks } = input as unknown as z.output<z.ZodObject<typeof address>> & {
            locks: Partial<Record<(typeof LOCKS)[number], boolean>>;
        };
        const { placed, edit } = drawingsAt(session, { at, drawings });
        const commands = placed.map(({ drawing, offset }) => {
            const set: ShapeGraphicFrameLocks = { ...(drawing.locks ?? {}) };
            for (const lock of LOCKS) {
                const on = locks[lock];
                if (on === true) set[lock] = true;
                if (on === false) delete set[lock];
            }
            return edit(offset, { setDrawingLocks: { locks: set } });
        });
        executeAll(session, commands, recording(session, context));
        return await shapesChanged(session, office, { at, shapes: drawings }, context);
    },
});

/** The fields that name one drawing and where in its text it goes. */
const moving = {
    at: office.address.at,
    drawing: z.string().describe("The drawing's id, as read_text gives it among a paragraph's drawings."),
    to: z
        .int()
        .min(0)
        .describe("Where in the text it goes: an offset, as read_text gives them, counted before the move."),
};

/** The one drawing `drawing` in the text `at` reaches, found as the shape tools find drawings. */
function oneDrawing(session: WasmSession, at: EditTextPath, drawing: string) {
    const { placed, editText } = drawingsAt(session, { at, drawings: [drawing] });
    const { drawing: found, offset } = placed[0]!;
    const placement = found.placement;
    const floating = typeof placement === "object" && "floating" in placement ? placement.floating : undefined;
    return { drawing: found, offset, floating, editText };
}

/** A drawing moved through its text: the engine's `moveDrawing`. */
export const wordprocessingMoveDrawing = defineTool({
    name: "move_drawing",
    description:
        "Moves a drawing in a Word document's text to another place in it, as one step to undo, as a drag of it " +
        "in Word does: one in its line stands at `to`, as a character typed there would; a floating one is " +
        "anchored at `to`, and stands where its placement puts it from there, or where `placement` puts it, " +
        "its fields given and the rest as they are. The drawing keeps its id. Returns the drawing, as " +
        `read_text gives it now.${UNTRACKED}`,
    input: z.strictObject({
        ...moving,
        placement: floatingPlacement
            .optional()
            .describe(
                "For a floating one, where it stands from its new anchor: set_drawing_placement's fields, each optional.",
            ),
    }),
    output: shapesNow(office),
    errors: [...ERRORS, "not_floating"],
    readOnly: false,
    docTypes: [office.docType],
    run: async (session, input, context) => {
        const {
            at,
            drawing: id,
            to,
            placement,
        } = input as {
            at: EditTextPath;
            drawing: string;
            to: number;
            placement?: FloatingPlacementGiven;
        };
        const { offset, floating, editText } = oneDrawing(session, at, id);
        if (placement && !floating) {
            throw new ToolError(
                "not_floating",
                `Drawing ${id} stands in its line, so it takes no placement: set_drawing_placement floats it.`,
            );
        }
        const command = editText({
            moveDrawing: {
                offset,
                to: { offset: to },
                ...(placement && floating ? { placement: floatingOf(placement, floating) } : {}),
            },
        });
        executeAll(session, [command], recording(session, context));
        return await shapesChanged(session, office, { at, shapes: [id] }, context);
    },
});

/** What a floating drawing's position is measured from that moves with its anchor. */
const WITH_ANCHOR = new Set(["column", "character", "paragraph", "line"]);

/** A floating drawing's anchor moved onto another paragraph, the drawing staying put: the engine's `moveDrawingAnchor`. */
export const wordprocessingMoveDrawingAnchor = defineTool({
    name: "move_drawing_anchor",
    description:
        "Moves the anchor of a floating drawing in a Word document's text to another place in it, as one step " +
        "to undo, as a drag of its anchor in Word does: the paragraph it's anchored in is the one at `to`, " +
        "which it moves with as the text reflows, and the drawing stays where it stands on its page. Where its " +
        "position is measured from its anchor's column, character, paragraph or line, it's measured from the " +
        "page instead, where it stands now; from the page or a margin, it's as it was. One whose anchor is " +
        "locked, as read_shape_properties' `locked` has it, stays. Returns the drawing, as read_text gives it " +
        `now.${UNTRACKED}`,
    input: z.strictObject(moving),
    output: shapesNow(office),
    errors: [...ERRORS, "not_floating", "locked_anchor"],
    readOnly: false,
    docTypes: [office.docType],
    run: async (session, input, context) => {
        const { at, drawing: id, to } = input as { at: EditTextPath; drawing: string; to: number };
        const { offset, floating, editText } = oneDrawing(session, at, id);
        if (!floating) {
            throw new ToolError(
                "not_floating",
                `Drawing ${id} stands in its line, so it has no anchor of its own: move_drawing moves it.`,
            );
        }
        if (floating.locked) {
            throw new ToolError(
                "locked_anchor",
                `Drawing ${id}'s anchor is locked to its paragraph: set_drawing_placement with \`locked: false\` unlocks it.`,
            );
        }
        const placement: TextFloatingPlacement = { ...floating };
        const anchored = (axis: { relativeTo: string } | undefined, fallback: string) =>
            WITH_ANCHOR.has(axis?.relativeTo ?? fallback);
        if (
            !floating.simplePosition &&
            (anchored(floating.horizontal, "column") || anchored(floating.vertical, "paragraph"))
        ) {
            const [read] = await settled(context, () => wordDrawingsRead(session, at, [id]));
            if (read?.x !== undefined && read.y !== undefined) {
                if (anchored(floating.horizontal, "column")) {
                    placement.horizontal = { relativeTo: "page", alignment: { absolute: read.x } };
                }
                if (anchored(floating.vertical, "paragraph")) {
                    placement.vertical = { relativeTo: "page", alignment: { absolute: read.y } };
                }
            }
        }
        const command = editText({ moveDrawingAnchor: { offset, to: { offset: to }, placement } });
        executeAll(session, [command], recording(session, context));
        return await shapesChanged(session, office, { at, shapes: [id] }, context);
    },
});
