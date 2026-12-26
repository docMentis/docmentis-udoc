// A motion path of one's own, as an agent gives and is given it: the points it goes
// through, each from where its shape stands, in points of the slide.
import type { AnimationPreset, Path, Point, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { animationName } from "../../animations.ts";
import { round } from "../../box.ts";
import { ToolError } from "../../error.ts";
import { pathOf, pointsOf } from "../../motion-path.ts";
import { slideSizeOf } from "./shapes.ts";

const point = z.strictObject({ x: z.number(), y: z.number() });

/** A motion path of one's own, as the tools take one. */
export const pathInput = z.strictObject({
    points: z
        .array(point)
        .min(1)
        .max(100)
        .describe(
            "The points it goes through, in order, each as how far it is from where the shape stands, in points: `x` " +
                "to the right and `y` down, less than 0 for left and up. Where it starts isn't one of them.",
        ),
    from: point
        .optional()
        .describe(
            "Where it starts, counted as its points are. Absent for where the shape stands. The shape is there at once " +
                "as the path begins: for one that goes on from another path, give where that ended, its `moves`.",
        ),
    curved: z.boolean().optional().describe("Whether it bends through the points. Absent for straight lines."),
    closed: z.boolean().optional().describe("Whether it goes on from its last point back to where it starts."),
    backwards: z
        .boolean()
        .optional()
        .describe("Whether it's walked from its last point to where it starts, for a shape that comes from there."),
});

/** A motion path as a tool is given it, or gives it. */
export type PathGiven = z.output<typeof pathInput>;

/** The preset that goes along a path of one's own. */
export const CUSTOM = { class: "path", key: "custom" } as const;

/** The `path` of a tool that takes a preset. */
export const pathGiven = pathInput
    .optional()
    .describe("The path the preset `custom` of the class `path` goes along: needed with it, refused with any other.");

/** Whether `preset` goes along a path of its own. */
export function isCustom(preset: Pick<AnimationPreset, "class" | "key">): boolean {
    return preset.class === CUSTOM.class && preset.key === CUSTOM.key;
}

/** `going`, a shape's path, as the tools take one: nothing where they couldn't. */
export function pathRead(session: WasmSession, going: Path): { path?: PathGiven } {
    const { width, height } = slideSizeOf(session);
    const read = pointsOf(going, { width, height });
    if (!read) return {};
    const { from, points, curved, closed, backwards } = read;
    const at = ({ x, y }: Point): Point => ({ x: round(x * width), y: round(y * height) });
    return {
        path: {
            points: points.map(at),
            ...(from ? { from: at(from) } : {}),
            ...(curved ? { curved } : {}),
            ...(closed ? { closed } : {}),
            ...(backwards ? { backwards } : {}),
        },
    };
}

/** The `no_path` `ToolError` that says `says`. */
export function noPath(says: string): ToolError {
    return new ToolError("no_path", says);
}

/** The path `given` says, as the engine takes it. Rejects with a `no_path` `ToolError` for one that goes nowhere. */
export function pathDrawn(session: WasmSession, given: PathGiven): Path {
    const { width, height } = slideSizeOf(session);
    const { points, from = { x: 0, y: 0 }, curved = false, closed = false, backwards = false } = given;
    const offset = ({ x, y }: Point): Point => ({ x: x / width, y: y / height });
    const going = { from: offset(from), points: points.map(offset), curved, closed, backwards };
    const drawn = pathOf(going, { width, height });
    if (drawn) return drawn;
    throw noPath(
        "The `path` goes nowhere: its points are how far from where the shape stands it goes, in points, not where " +
            "on the slide, and at least one is to be further than 1 from where it starts.",
    );
}

/**
 * The path that goes with `preset`, null for one that goes its own way or none.
 * Rejects with a `no_path` `ToolError` for the `custom` one without its `path`,
 * and for a `path` with any other.
 */
export function pathWith(session: WasmSession, preset: AnimationPreset, given: PathGiven | undefined): Path | null {
    if (isCustom(preset)) {
        if (given) return pathDrawn(session, given);
        throw noPath("`custom` goes along a path of your own: give it in `path`.");
    }
    if (!given) return null;
    throw noPath(
        `\`${animationName(preset)}\` goes no way but its own. A \`path\` goes with the preset \`custom\` of the ` +
            "class `path`.",
    );
}
