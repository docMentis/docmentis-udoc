import type { ShapeContainerRef, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { shapesIn } from "../../shapes.ts";
import { gridOf } from "../../table.ts";
import { bodyStory } from "../../text.ts";
import type { NO_TRACKING } from "../../track.ts";
import { type OfficeBindings, type Report, refId } from "../drawing/automation/office.ts";
import { slideShapesPath, slideTextPath } from "./address.ts";
import type { SlideTextRead } from "./read-slides.ts";
import { presentationTable } from "./table.ts";
import { presentationText } from "./text.ts";

/**
 * How a presentation holds its bindings: binding places in its shapes' text
 * and its tables' cells', around a table's rows, on a shape, and around
 * whole slides.
 */
export const presentationBindings: OfficeBindings<{ at: typeof slideTextPath }, typeof NO_TRACKING, SlideTextRead> = {
    docType: "presentation",
    noun: "presentation",
    text: presentationText,
    table: presentationTable,
    at: z.union([slideTextPath, slideShapesPath]),
    automation: (session) => session.presentation.model.automation.dump(),
    report: (session): Report => {
        const { model } = session.presentation;
        const { schema, entries } = model.automation.bindings();
        const slides = model.root.slideIds();
        return {
            schema,
            entries: entries.map((entry) => {
                if ("tag" in entry) {
                    const { location, text, path, error } = entry.tag;
                    return { tag: { selection: session.searchMatchSelection(location), text, path, error } };
                }
                const { bindingPlace, slide, binding, path, error, options = [], otherwise } = entry.place;
                return {
                    place: {
                        ref: bindingPlace,
                        slide: slides[slide],
                        binding,
                        path,
                        error,
                        options: [
                            ...options.map((option) => ({ id: refId(option.id), binding: { option: option.binding } })),
                            ...(otherwise ? [{ id: refId(otherwise), binding: { otherwise: {} } }] : []),
                        ],
                    },
                };
            }),
        };
    },
    *texts(session) {
        for (const { container, shape } of slideShapes(session)) {
            const first = "notes" in container ? { notes: container.notes } : { slide: container.slide };
            const story = bodyStory(shape.textBody);
            if (story) yield { address: { at: [first, { shape: shape.id }] as z.output<typeof slideTextPath> }, story };
            if (!shape.graphic || !("table" in shape.graphic)) continue;
            const grid = gridOf(shape.graphic.table, "", "");
            for (const [r, { cells }] of grid.rows.entries()) {
                for (const [c, cell] of cells.entries()) {
                    const step = { table: shape.id, row: r + 1, column: c + 1 };
                    yield { address: { at: [first, step] as z.output<typeof slideTextPath> }, story: cell };
                }
            }
        }
    },
    *tables(session) {
        for (const { container, shape } of slideShapes(session)) {
            if (!shape.graphic || !("table" in shape.graphic) || "notes" in container) continue;
            yield { address: { at: [{ slide: container.slide }], table: shape.id }, table: shape.graphic.table };
        }
    },
    slidesOf(session, id) {
        const ids = session.presentation.model.root.slideIds();
        const range = rangesOf(session).find((candidate) => candidate.id === id);
        return range && ids.slice(range.slides.start, range.slides.end);
    },
};

/** Each slide binding place of `session`'s presentation, its options and otherwise too, with the slides it holds. */
function rangesOf(session: WasmSession): { id: string; slides: { start: number; end: number } }[] {
    return session.presentation.model.automation
        .slideBindingRanges()
        .flatMap((range) => [range, ...range.options, ...(range.otherwise ? [range.otherwise] : [])]);
}

/**
 * The ids of the options and otherwise of every choice of slides, each once:
 * the engine mints a new one's, so a tool making one finds it as the id new
 * here.
 */
export function slideOptionIds(session: WasmSession): Set<string> {
    return new Set(
        session.presentation.model.automation
            .slideBindingRanges()
            .flatMap((range) => [
                ...range.options.map(({ id }) => id),
                ...(range.otherwise ? [range.otherwise.id] : []),
            ]),
    );
}

/** Each shape on each slide and its notes page, in slide order, a slide's before its notes', with what holds it. */
function* slideShapes(session: WasmSession) {
    const { model } = session.presentation;
    for (const slide of model.root.slideIds()) {
        for (const container of [{ slide }, { notes: slide }] as ShapeContainerRef[]) {
            const tree = model.shapeTree(container).dump();
            if (!tree) continue;
            for (const shape of shapesIn(tree)) yield { container, shape };
        }
    }
}
