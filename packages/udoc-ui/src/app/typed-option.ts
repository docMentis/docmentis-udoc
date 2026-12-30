/**
 * Where typing goes in a list of options.
 */

/** The option of `labels` that `typed` goes to from the one at `from`: the next that
 *  starts with it, or, for one letter pressed again and again, the next in turn. -1 for
 *  none. */
export function typedOption(labels: readonly string[], typed: string, from: number): number {
    const text = typed.toLowerCase();
    const repeats = [...text].every((letter) => letter === text[0]);
    const start = repeats ? text[0]! : text;
    for (let i = 0; i < labels.length; i++) {
        // A word being typed may stay where it is; a letter moves on.
        const at = (Math.max(0, from) + (repeats && from >= 0 ? i + 1 : i)) % labels.length;
        if (labels[at]!.toLowerCase().startsWith(start)) return at;
    }
    return -1;
}
