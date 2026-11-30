// The angle a rotation grip's drag shows beside the pointer: the grabbed
// object's turn on its page, in whole degrees, as the engine writes it to the
// file. Pure — `grips.ts` draws what this says.
import type { Affine } from "@docmentis/udoc-ui/internal";

/**
 * The turn of an object placed by `transform` (its `local → page` map) once
 * spun a further `delta` radians about its center: clockwise, in whole
 * degrees, in [0, 360). Page space runs y-down, so clockwise is as the page
 * shows it, the way PowerPoint counts a shape's rotation.
 *
 * Read off the object's x-edge, as the engine reads `@rot` back off a
 * placement: a mirrored map counts as flipped horizontally and turned, so a
 * flip doesn't add 180° to the angle shown.
 */
export function turnedDegrees(transform: Affine, delta: number): number {
    const [a, b, c, d] = transform;
    const sign = a * d - b * c < 0 ? -1 : 1;
    const turn = Math.atan2(sign * b, sign * a) + delta;
    const degrees = Math.round((turn * 180) / Math.PI) % 360;
    // `+ 0` folds a rounded -0 into 0.
    return (degrees < 0 ? degrees + 360 : degrees) + 0;
}
