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
