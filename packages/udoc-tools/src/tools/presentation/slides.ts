import type { UDocOutcome, WasmSession } from "@docmentis/udoc-wasm";

import { ToolError } from "../../error.ts";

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
    return { n, id, ...(layout !== undefined ? { layout } : {}), ...(slide.hidden() ? { hidden: true as const } : {}) };
}

/**
 * `ids`, checked against the presentation's slides: each once, in the order
 * given. Rejects with a `no_slide` `ToolError` naming those no slide has.
 */
export function slidesNamed(session: WasmSession, ids: readonly string[]): string[] {
    const slides = new Set(session.presentation.model.root.slideIds());
    const unknown = ids.filter((id) => !slides.has(id));
    if (unknown.length > 0) {
        const named = unknown.map((id) => `\`${id}\``).join(", ");
        throw new ToolError(
            "no_slide",
            `No slide has the id ${named}: it may have been deleted. get_structure gives each slide's.`,
        );
    }
    return [...new Set(ids)];
}

/** `id`, checked against the presentation's slides, as `slidesNamed` checks it. */
export function slideNamed(session: WasmSession, id: string): string {
    return slidesNamed(session, [id])[0]!;
}

/** Each of `ids` with its number, as the presentation now orders them. */
export function numbered(session: WasmSession, ids: readonly string[]): { n: number; id: string }[] {
    const order = session.presentation.model.root.slideIds();
    return ids.map((id) => ({ n: order.indexOf(id) + 1, id }));
}

/** The ids of the slides an edit's `outcome` says it inserted, in order: none for another edit's. */
export function insertedSlides(outcome: UDocOutcome | undefined): string[] {
    if (!outcome || !("presentation" in outcome) || !("slideEdited" in outcome.presentation)) return [];
    const edited = outcome.presentation.slideEdited.outcome;
    return "slidesInserted" in edited ? edited.slidesInserted.ids : [];
}

/**
 * The id of the slide layout named `name`, matched as written or else in any
 * case: where two slide masters each have one, the one in the slide master of
 * slide `along`'s. Rejects with a `no_layout` `ToolError` where none is named so.
 */
export function layoutNamed(session: WasmSession, name: string, along: string | undefined): string {
    const masters = session.presentation.model.slideMasters.summary();
    const layouts = masters.flatMap(({ slideLayouts }) => slideLayouts.map((layout) => ({ ...layout, slideLayouts })));
    const fold = (text: string) => text.trim().toLowerCase();
    let named = layouts.filter((layout) => layout.name === name);
    if (named.length === 0)
        named = layouts.filter((layout) => layout.name !== null && fold(layout.name) === fold(name));
    if (named.length === 0) {
        throw new ToolError(
            "no_layout",
            `No slide layout is named \`${name}\`. The presentation's slide layouts: ${layoutList(session)}.`,
        );
    }
    const its = along !== undefined ? session.presentation.model.slide(along).slideLayoutId() : undefined;
    return (named.find(({ slideLayouts }) => slideLayouts.some(({ id }) => id === its)) ?? named[0]!).id;
}

/** The names of the presentation's slide layouts, each once, for a model to choose from. */
export function layoutList(session: WasmSession): string {
    const names = session.presentation.model.slideMasters
        .summary()
        .flatMap(({ slideLayouts }) => slideLayouts.flatMap(({ name }) => (name ? [name] : [])));
    return [...new Set(names)].map((name) => `\`${name}\``).join(", ");
}
