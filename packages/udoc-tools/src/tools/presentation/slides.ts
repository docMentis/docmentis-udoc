import type { WasmSession } from "@docmentis/udoc-wasm";

/** What every slide's entry says of it, whatever else a tool tells of it. */
export interface SlideHead {
    n: number;
    id: string;
    layout?: string;
    hidden?: true;
}

/** Each slide layout's name, by its id: those of every slide master, which loads them all, and no slide. */
export function layoutNames(session: WasmSession): Map<string, string> {
    return new Map(
        session.presentation.model.slideMasters
            .summary()
            .flatMap(({ slideLayouts }) => slideLayouts.flatMap(({ id, name }) => (name ? [[id, name] as const] : []))),
    );
}

/** Slide `id`, numbered `n`: the name of its slide layout and whether it's hidden. Loads the slide. */
export function slideHead(
    session: WasmSession,
    id: string,
    n: number,
    layouts: ReadonlyMap<string, string>,
): SlideHead {
    const slide = session.presentation.model.slide(id);
    const layout = layouts.get(slide.slideLayoutId());
    return { n, id, ...(layout !== undefined ? { layout } : {}), ...(!slide.show() ? { hidden: true as const } : {}) };
}
