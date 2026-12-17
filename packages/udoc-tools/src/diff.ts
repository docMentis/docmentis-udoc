import { isEquation } from "./equation.ts";

/**
 * Scripts written without spaces between words, whose characters are each a
 * token of their own: a run of them is no word to compare whole.
 */
const SPACELESS =
    "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}";

/**
 * A token: a character of a script written without spaces; a word, letters,
 * marks and digits of any other script; or any other one character, a space,
 * a punctuation mark, a line's end.
 */
const TOKEN = new RegExp(`[${SPACELESS}]|(?:(?![${SPACELESS}])[\\p{L}\\p{M}\\p{N}])+|[\\s\\S]`, "gu");

/** A token of a text, and the UTF-16 indices it runs between. */
export interface Token {
    readonly text: string;
    readonly start: number;
    readonly end: number;
}

/** `text`'s tokens, in order, which run through it end to end. */
export function tokensOf(text: string): Token[] {
    return [...text.matchAll(TOKEN)].map((match) => ({
        text: match[0],
        start: match.index,
        end: match.index + match[0].length,
    }));
}

/**
 * A stretch of a text's old tokens, `from` up to `to`, that a rewrite
 * changes, and the stretch of its new tokens, `nextFrom` up to `nextTo`, that
 * it writes in their place.
 */
export interface Change {
    readonly from: number;
    readonly to: number;
    readonly nextFrom: number;
    readonly nextTo: number;
}

/** The most pairs of tokens the comparison weighs, past which what differs is changed whole. */
const COMPARED = 1_000_000;

/**
 * The changes turning `old`, a text's tokens, into `next`'s, in order: each
 * stretch of `old` that `next` doesn't keep, empty where `next` only adds,
 * with the stretch of `next` in its place, the tokens both keep being the most
 * there can be. A stretch kept between two changes that holds no word, only
 * spaces and punctuation, doesn't part them: the two are one change.
 */
export function changesBetween(old: readonly string[], next: readonly string[]): Change[] {
    let first = 0;
    while (first < old.length && first < next.length && old[first] === next[first]) first++;
    let last = 0;
    while (
        last < old.length - first &&
        last < next.length - first &&
        old[old.length - 1 - last] === next[next.length - 1 - last]
    ) {
        last++;
    }
    const oldEnd = old.length - last;
    const nextEnd = next.length - last;
    if (first === oldEnd && first === nextEnd) return [];
    const kept = keptBetween(old.slice(first, oldEnd), next.slice(first, nextEnd));
    // Each change lies between two tokens kept, those before `first` and after the ends among them.
    const pairs = [[first - 1, first - 1], ...kept.map(([i, j]) => [first + i, first + j]), [oldEnd, nextEnd]];
    const changes: Change[] = [];
    for (let k = 1; k < pairs.length; k++) {
        const [i0, j0] = pairs[k - 1]!;
        const [i1, j1] = pairs[k]!;
        if (i1! - i0! > 1 || j1! - j0! > 1) changes.push({ from: i0! + 1, to: i1!, nextFrom: j0! + 1, nextTo: j1! });
    }
    return joined(changes, old);
}

/**
 * The tokens `old` and `next` both keep, the most there can be, each as the
 * pair of its indices in them, in order: none where weighing every pair
 * would cost more than {@link COMPARED}.
 */
function keptBetween(old: readonly string[], next: readonly string[]): [number, number][] {
    const [n, m] = [old.length, next.length];
    if (n === 0 || m === 0 || n * m > COMPARED) return [];
    // How many tokens old[i..] and next[j..] keep, at most, in a row of `m + 1` a token of `old`.
    const most = new Uint16Array((n + 1) * (m + 1));
    for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
            most[i * (m + 1) + j] =
                old[i] === next[j]
                    ? most[(i + 1) * (m + 1) + j + 1]! + 1
                    : Math.max(most[(i + 1) * (m + 1) + j]!, most[i * (m + 1) + j + 1]!);
        }
    }
    const kept: [number, number][] = [];
    let [i, j] = [0, 0];
    while (i < n && j < m) {
        if (old[i] === next[j]) kept.push([i++, j++]);
        else if (most[(i + 1) * (m + 1) + j]! >= most[i * (m + 1) + j + 1]!) i++;
        else j++;
    }
    return kept;
}

/** `changes`, in order, each two that only spaces and punctuation of `old` part made one. */
function joined(changes: readonly Change[], old: readonly string[]): Change[] {
    const out: Change[] = [];
    for (const change of changes) {
        const before = out.at(-1);
        const between = before ? old.slice(before.to, change.from) : [];
        if (before && !between.some(isWord))
            out[out.length - 1] = { ...change, from: before.from, nextFrom: before.nextFrom };
        else out.push(change);
    }
    return out;
}

/** Whether `token` is a word, a character of one in a script written without spaces, or an equation. */
function isWord(token: string): boolean {
    return isEquation(token) || /[\p{L}\p{N}]/u.test(token);
}
