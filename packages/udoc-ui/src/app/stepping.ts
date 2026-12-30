/**
 * What a number's field steps to, by its buttons and its arrow keys.
 */

/** How a field's number steps, and what it stays between. */
export interface Steps {
    readonly step: number;
    readonly min?: number;
    readonly max?: number;
}

/** `value` a step up for a `direction` of 1, or down for -1: to the nearest whole step
 *  that way, and no further than `min` and `max`. */
export function stepped(value: number, direction: 1 | -1, { step, min = -Infinity, max = Infinity }: Steps): number {
    const steps = value / step;
    const nearest = Math.round(steps);
    // As near a whole step as a float comes to one it was stepped to.
    const isWhole = Math.abs(steps - nearest) < 1e-6;
    const next = isWhole ? nearest + direction : direction > 0 ? Math.ceil(steps) : Math.floor(steps);
    // Less what a float's product adds: 3 steps of 0.1 are 0.3.
    return Math.min(max, Math.max(min, Number((next * step).toFixed(6))));
}
