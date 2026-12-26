// A motion path of one's own, as an agent gives and is given it: the points it goes
// through, from where its shape stands, in points of the slide.
import type { AnimationPreset, Path, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { animationName } from "../../animations.ts";
import { round } from "../../box.ts";
import { ToolError } from "../../error.ts";
import { pathOf, pointsOf } from "../../motion-path.ts";
import { slideSizeOf } from "./shapes.ts";

/** A motion path of one's own, as the tools take one. */
export const pathInput = z.strictObject({
    points: z
        .array(z.strictObject({ x: z.number(), y: z.number() }))
        .min(1)
        .max(100)
        .describe(
            "The points it goes through, in order, each as how far it is from where the shape stands, in points: `x` " +
                "to the right and `y` down, less than 0 for left and up. It starts where the shape stands, so leave " +
                "that out.",
        ),
    curved: z.boolean().optional().describe("Whether it bends through the points. Absent for straight lines."),
    closed: z.boolean().optional().describe("Whether it goes on from its last point back to where the shape stands."),
    backwards: z
        .boolean()
        .optional()
        .describe(
            "Whether it's walked from its last point to where the shape stands, for a shape that comes from there.",
        ),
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
    const { points, curved, closed, backwards } = read;
    return {
        path: {
            points: points.map(({ x, y }) => ({ x: round(x * width), y: round(y * height) })),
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
    const { points, curved = false, closed = false, backwards = false } = given;
    const offsets = points.map(({ x, y }) => ({ x: x / width, y: y / height }));
    const drawn = pathOf({ points: offsets, curved, closed, backwards }, { width, height });
    if (drawn) return drawn;
    throw noPath(
        "The `path` goes nowhere: its points are how far from where the shape stands it goes, in points, not where " +
            "on the slide, and at least one is to be further than 1 from 0, 0.",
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
