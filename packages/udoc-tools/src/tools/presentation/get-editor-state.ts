import type { UDocSelection, PresentationSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { editorState, editorStateDescription, editorStateOutput } from "../../editor-state.ts";
import { shapeSelection, tellShape } from "../../selection.ts";
import { defineTool } from "../../tool.ts";
import { type AnimationRead, animationRead, animationsAnswer } from "./animations.ts";

const slide = z.object({
    id: z.string().describe("Its id: `at`'s `{ slide }` or `{ notes }`, and one of the slide tools' `slides`."),
    number: z
        .int()
        .min(1)
        .describe(
            "Its number, counting from 1, as get_structure counts. People see the same number, unless " +
                "get_structure gives a `firstSlideNumber`.",
        ),
});

/** A slide, by its id and number. */
type SlideTold = z.output<typeof slide>;

/** An animation selected, by its id and what tells it from the slide's others. */
const animation = animationRead.pick({
    id: true,
    click: true,
    trigger: true,
    shape: true,
    name: true,
    paragraphs: true,
    preset: true,
    class: true,
});

/** What's selected, as get_editor_state tells it. */
export const selected = z.union([
    z.object({ slides: z.array(slide).describe("Slides, whole, in order.") }),
    z.object({
        slideSections: z
            .array(
                z.object({
                    name: z.string().describe("Its name."),
                    slides: z.array(slide).describe("Its slides, in order."),
                }),
            )
            .describe("Sections of slides, whole, with their slides."),
    }),
    z.object({
        animations: z
            .object({
                slide: slide.describe("The slide that plays them."),
                animations: z
                    .array(animation)
                    .describe("Those of its animations, in the order they play, as read_animations gives them."),
            })
            .describe("Animations of a slide, picked in the list of them: what plays, not the shapes it plays on."),
    }),
    z.object({
        shapes: z
            .object({
                slide: slide.describe("The slide it's on, or in the speaker notes of."),
                notes: z
                    .literal(true)
                    .optional()
                    .describe("Present where it's in the slide's speaker notes: `at`'s first step is `{ notes }`."),
                selection: shapeSelection,
            })
            .describe("What's selected on a slide or in its speaker notes."),
    }),
]);

/** The one doc type this `get_editor_state` is for. */
const TYPES = ["presentation"] as const;

/** What's open, the mode the agent is in, and who's in the presentation, where and on what. */
export const presentationGetEditorState = defineTool({
    name: "get_editor_state",
    description: editorStateDescription(
        "the slide they're on and what they've selected, nested as the editor holds it: slides, sections of " +
            "slides, animations of one slide, or on one slide or in its speaker notes, shapes whole or what's selected in a shape's text " +
            "or a table, a cell's text in it, say. Each level is named by id, with a number or a name, and the " +
            "innermost has the text selected. The levels on the way down give the steps of `at` the editing tools " +
            "take: the slide's `id` as `{ slide }`, or `{ notes }` in its speaker notes, then the shape's `id` as " +
            "`{ shape }`, or the table's with the cell's `row` and `column` as `{ table, row, column }`; the " +
            "range's `start` and `end` go beside it. What they've selected is what they mean by \"this\" or " +
            '"here".',
    ),
    input: z.strictObject({}),
    output: editorStateOutput(TYPES, "`pptx`, say, or `potx` for a template", {
        slide: slide
            .optional()
            .describe(
                "The slide they're on: where their selection is, else their pointer, or in the editor you share, " +
                    "the slide in view.",
            ),
        selected: selected.optional().describe("What they've selected. Absent for nothing."),
    }),
    readOnly: true,
    docTypes: TYPES,
    run: async (session, _input, context) => {
        const ids = session.presentation.model.root.slideIds();
        const numbers = new Map(ids.map((id, index) => [id, index + 1]));
        return editorState(session, TYPES, context, (selection, at) => {
            const told =
                selection !== undefined && "presentation" in selection
                    ? tell(session, selection.presentation, numbers)
                    : {};
            // Every plane but the slide masters' has a page per slide, in slide order.
            const id = at !== undefined && session.planeKind(at.plane) !== "slideMasters" ? ids[at.page] : undefined;
            const pointed = at !== undefined && id !== undefined ? { id, number: at.page + 1 } : undefined;
            const slide = told.slide ?? pointed ?? told.first;
            return {
                ...(slide !== undefined ? { slide } : {}),
                ...(told.selected !== undefined ? { selected: told.selected } : {}),
            };
        });
    },
});

/**
 * A selection, told level by level: what's selected, the slide it's on where
 * it's on one, and the first slide it names where it names slides whole.
 * Nothing for a slide deleted since; the slide alone for shapes gone from it.
 */
function tell(
    session: WasmSession,
    selection: PresentationSelection,
    numbers: ReadonlyMap<string, number>,
): { selected?: z.output<typeof selected>; slide?: SlideTold; first?: SlideTold } {
    const slidesOf = (ids: readonly string[]): SlideTold[] =>
        ids.flatMap((id) => {
            const number = numbers.get(id);
            return number !== undefined ? [{ id, number }] : [];
        });
    if (selection === "none") return {};
    if ("slides" in selection) {
        const slides = slidesOf(selection.slides.ids).sort((a, b) => a.number - b.number);
        const [first] = slides;
        return first === undefined ? {} : { selected: { slides }, first };
    }
    if ("slideSections" in selection) {
        const ids = new Set(selection.slideSections.ids);
        const sections = session.presentation.model.root
            .slideSectionList()
            .sections.filter((section) => ids.has(section.id))
            .map(({ name, slideIds }) => ({ name, slides: slidesOf(slideIds) }));
        const first = sections
            .flatMap(({ slides }) => slides)
            .reduce<SlideTold | undefined>((a, b) => (a === undefined || b.number < a.number ? b : a), undefined);
        return sections.length === 0 ? {} : { selected: { slideSections: sections }, ...(first ? { first } : {}) };
    }
    if ("animations" in selection) {
        const { slide: id, ids } = selection.animations;
        const [slide] = slidesOf([id]);
        if (!slide) return {};
        const { animations } = animationsAnswer(session, id, ids);
        if (animations.length === 0) return { slide };
        return { slide, selected: { animations: { slide, animations: animations.map(brief) } } };
    }
    const { container, selection: inside } = selection.shapes;
    const id = "notes" in container ? container.notes : container.slide;
    const number = numbers.get(id);
    if (number === undefined) return {};
    const slide = { id, number };
    const tree = session.presentation.model.shapeTree(container).dump();
    const told = tree && tellShape(tree, inside);
    if (!told) return { slide };
    const notes = "notes" in container ? { notes: true as const } : {};
    return { slide, selected: { shapes: { slide, ...notes, selection: told } } };
}

/** `read` less what doesn't tell it from the slide's other animations. */
function brief({
    id,
    click,
    trigger,
    shape,
    name,
    paragraphs,
    preset,
    class: of,
}: AnimationRead): z.output<typeof animation> {
    return {
        id,
        click,
        ...(trigger !== undefined ? { trigger } : {}),
        ...(shape !== undefined ? { shape } : {}),
        ...(name !== undefined ? { name } : {}),
        ...(paragraphs ? { paragraphs } : {}),
        ...(preset ? { preset } : {}),
        ...(of !== undefined ? { class: of } : {}),
    };
}

/** What `selection` selects, told as get_editor_state tells it. Undefined for nothing, and what's gone. */
export function selectedIn(session: WasmSession, selection: UDocSelection): z.output<typeof selected> | undefined {
    if (!("presentation" in selection)) return undefined;
    const numbers = new Map(session.presentation.model.root.slideIds().map((id, index) => [id, index + 1]));
    return tell(session, selection.presentation, numbers).selected;
}
