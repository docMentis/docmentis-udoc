// Where in the document what a reader clicks goes: an outline item, a link or a
// widget's action.

import type { Action, Destination } from "@docmentis/udoc-wasm";

/** Where `target` goes in the document, to be tried in turn: its destination, or
 *  its `GoTo` action's structure element, which PDF 2.0 puts first, and then its
 *  page. Empty for any other action — some kinds of which serialize as a bare
 *  string, which `in` can't test. */
export function destinationsOf(target: { action: Action | null; destination: Destination | null }): Destination[] {
    if (target.destination) return [target.destination];
    const kind = target.action?.kind;
    if (typeof kind !== "object" || !("goTo" in kind)) return [];
    const { structureDestination, destination } = kind.goTo;
    const goes: Destination[] = [];
    if (structureDestination) goes.push({ structure: structureDestination });
    if (destination) goes.push(destination);
    return goes;
}
