/**
 * Where item `at` of an outline is after an edit, by the titles of all its items
 * `before` and `after` it. Its own title wouldn't always tell: two items may have
 * the same one, and a heading's number is part of it and changes with those above.
 * So it is where the titles down to it, or from it on, are unchanged; else the
 * only one of its title; else as far on as the edit added items, or took them away.
 */
export function outlinePlaceAfterEdit(before: readonly string[], after: readonly string[], at: number): number {
    let same = 0;
    while (same <= at && before[same] === after[same]) same++;
    if (same > at) return at;
    const moved = at + after.length - before.length;
    if (before.slice(at).every((title, i) => title === after[moved + i])) return moved;
    const title = before[at]!;
    const found = after.indexOf(title);
    const once = [before, after].every((titles) => titles.indexOf(title) === titles.lastIndexOf(title));
    if (found >= 0 && once) return found;
    // Not above the last item that is where it was.
    return Math.min(Math.max(moved, same - 1, 0), after.length - 1);
}
