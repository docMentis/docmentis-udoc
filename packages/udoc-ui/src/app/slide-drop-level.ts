// Where in a deck's slide binding places a drag of slides in the thumbnails
// lands them: among the binding places open at the gap it drops into — those
// the slides on both sides share, and those the slide above ends or the slide
// below begins — the pointer's distance from the strip's edge picks how deep,
// and its side of the gap which of those ending above or beginning below.

import type { SlideBindingLevel } from "@docmentis/udoc-wasm";
import type { SlideBindingRun } from "./state.js";

/** The level a drop of slides lands them at, and how many binding places
 *  deep it stands, which the drop line indents by. */
export interface SlideDropLevel {
    readonly level: SlideBindingLevel;
    readonly depth: number;
}

/** The level a drop of slides into `gap` — before the slide at that index —
 *  lands at, among `runs`, the deck's slide binding places, `depth` binding
 *  places deep where they are open that deep, and on the side of the gap the
 *  pointer is: `above` takes those the slide above ends, else those the slide
 *  below begins. The binding places the slides on both sides share hold them
 *  whatever `depth` asks. `null` where no binding place is open at the gap, so
 *  the drop names no level. */
export function slideDropLevel(
    runs: readonly SlideBindingRun[],
    gap: number,
    depth: number,
    above: boolean,
): SlideDropLevel | null {
    const places = runs.filter((run) => !run.part && run.start < run.end);
    const shared = places.filter((run) => run.start < gap && gap < run.end).sort((a, b) => a.depth - b.depth);
    const side = places
        .filter((run) => (above ? run.end === gap : run.start === gap))
        .filter((run) => run.depth >= shared.length)
        .sort((a, b) => a.depth - b.depth);
    const touching = places.some((run) => run.end === gap || run.start === gap);
    if (shared.length === 0 && !touching) return null;
    const innermost = shared.at(-1);
    const base: SlideDropLevel = {
        level: innermost ? { in: { bindingPlace: innermost.id } } : "top",
        depth: shared.length,
    };
    const deepest = side.filter((run) => run.depth + 1 <= depth).at(-1);
    return deepest ? { level: { in: { bindingPlace: deepest.id } }, depth: deepest.depth + 1 } : base;
}
