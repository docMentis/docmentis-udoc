import * as z from "zod";

/** A time in seconds, as PowerPoint's fields give one, of the engine's milliseconds. */
export function seconds(time: number): number {
    return time / 1000;
}

/** The engine's milliseconds, of a time in seconds. */
export function milliseconds(time: number): number {
    return Math.round(time * 1000);
}

/** How long a transition or an animation takes, in seconds, as PowerPoint takes it. */
export const DURATION = z.number().min(0.01).max(59);

/** `name` without its case, its spaces and its signs, so that `Fly In` names `flyIn`. */
export function folded(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]/gu, "");
}
