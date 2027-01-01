// The numbers a reader sees for a deck's slides, and where the slide of a
// number stands. An index counts from 0; a slide's number counts from the one
// the deck gives its first slide (`UIState.firstSlideNumber`), which is 1
// unless it says another. Any other document's pages count from 1, so they are
// numbered here too, their first being 1.

/** The number a reader sees for the slide or page at `index`, where the first
 *  has the number `first`. */
export function slideNumber(index: number, first: number): number {
    return first + index;
}

/** The index of the slide or page a reader calls `number`, where the first has
 *  the number `first` — outside the document for a number none has. */
export function indexOfSlideNumber(number: number, first: number): number {
    return number - first;
}

/** What stands after a slide's number for the `count` slides or pages there
 *  are, as in "5 of 5–8": the first and the last number, as PowerPoint's status
 *  bar gives them, or how many there are where they count from 1. `format`
 *  writes each number, in a language's own digits where it has them. */
export function slideCountLabel(count: number, first: number, format: (number: number) => string = String): string {
    if (first === 1 || count === 0) return format(count);
    return count === 1 ? format(first) : `${format(first)}–${format(slideNumber(count - 1, first))}`;
}

/** The index of the slide or page whose number is typed in `input`, the first
 *  having the number `first`, or null where none of the `count` has it. */
export function parsePageNumber(input: string, count: number, first: number): number | null {
    // Nothing typed is no number, where `Number` reads 0.
    const index = input.trim() === "" ? NaN : indexOfSlideNumber(Number(input), first);
    return Number.isInteger(index) && index >= 0 && index < count ? index : null;
}

/**
 * The indices of the slides or pages a list like `1,3,5-8` names by their
 * numbers, the first having the number `first` — sorted and without repeats, or
 * null where it names none, or one that none of the `count` has.
 */
export function parsePageList(input: string, count: number, first: number): number[] | null {
    const indices = new Set<number>();
    for (const part of input.split(",")) {
        if (!part.trim()) continue;
        const bounds = part.split("-").map((bound) => parsePageNumber(bound, count, first));
        const [from, to = from] = bounds;
        if (bounds.length > 2 || from == null || to == null || from > to) return null;
        for (let index = from; index <= to; index++) indices.add(index);
    }
    return indices.size === 0 ? null : [...indices].sort((a, b) => a - b);
}
