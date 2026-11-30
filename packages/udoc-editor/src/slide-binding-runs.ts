// A deck's slide binding places as the thumbnails bracket them: a run for each,
// and for each of a choice's options and its otherwise, a step of its choice's
// bracket, each labelled as a binding bar would be. An instance's empty one is
// a run holding no slide, where its slides would be written, and its parts are
// no steps.
import type { SlideBindingRun } from "@docmentis/udoc-ui/internal";
import type { Binding, SlideBindingRange } from "@docmentis/udoc-wasm";

/** `ranges` as the thumbnails bracket them, each labelled by `label`. */
export function slideBindingRuns(
    ranges: readonly SlideBindingRange[],
    label: (binding: Binding) => string,
): SlideBindingRun[] {
    return ranges.flatMap((range) => {
        const run = (id: string, start: number, end: number, binding: Binding, part: boolean): SlideBindingRun => ({
            id,
            start,
            end,
            depth: range.depth,
            label: label(binding),
            part,
        });
        const { otherwise, slides } = range;
        if (slides.start === slides.end) return [run(range.id, slides.start, slides.end, range.binding, false)];
        return [
            run(range.id, slides.start, slides.end, range.binding, false),
            ...range.options.map((option) =>
                run(option.id, option.slides.start, option.slides.end, { option: option.binding }, true),
            ),
            ...(otherwise
                ? [run(otherwise.id, otherwise.slides.start, otherwise.slides.end, { otherwise: {} }, true)]
                : []),
        ];
    });
}

/** A slide binding place a slide is in, as its brackets and bars name it, and
 *  for a choice of slides, the part the slide is in. */
export interface SlidePlace {
    readonly id: string;
    readonly binding: Binding;
    readonly part: { readonly id: string; readonly binding: Binding } | null;
}

/** The slide binding places among `ranges` slide `page` is in, outermost
 *  first; an empty one holds no slide. */
export function slidePlacesAt(ranges: readonly SlideBindingRange[], page: number): SlidePlace[] {
    const holds = (slides: { start: number; end: number }) => slides.start <= page && page < slides.end;
    return ranges
        .filter((range) => holds(range.slides))
        .map((range) => {
            const option = range.options.find((option) => holds(option.slides));
            const otherwise = range.otherwise && holds(range.otherwise.slides) ? range.otherwise : null;
            const part = option
                ? { id: option.id, binding: { option: option.binding } }
                : otherwise
                  ? { id: otherwise.id, binding: { otherwise: {} } }
                  : null;
            return { id: range.id, binding: range.binding, part };
        });
}
