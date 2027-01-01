import * as z from "zod";

import { defineTool } from "../../tool.ts";
import { type AnimationRead, animationRead, animationsRead } from "./animations.ts";

/** The most characters of animations one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** A slide's animations, as read. */
interface SlideRead {
    n: number;
    id: string;
    fixed?: true;
    animations: AnimationRead[];
}

/** What slides play, as the Animation Panel lists it. */
export const presentationReadAnimations = defineTool({
    name: "read_animations",
    description:
        "Reads the animations slides `from` to `to` play in a slide show, all of them by default, as the editor's " +
        "Animation Panel lists them: in the order they play, each with the shape or the paragraphs it plays on, what " +
        "it plays, what starts it, the click it plays at and how long after that it starts, `at`, how long it takes, " +
        "how often it plays, and where a path takes its shape. Those the show plays come first, then those a click " +
        "on a shape plays, shape by shape. A slide that plays none is left out. The transition a slide arrives by " +
        "is in read_slides. No tool shows an animation playing: a rendered slide has everything on it.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first slide to read."),
        to: z.int().min(1).optional().describe("The number of the last slide to read. Absent for the last of all."),
    }),
    output: z.object({
        slides: z
            .array(
                z.object({
                    n: z.int().min(1).describe("Its number, counting from 1, as get_structure counts."),
                    id: z.string().describe("Its id."),
                    fixed: z
                        .literal(true)
                        .optional()
                        .describe(
                            "Present where its animations can't be added to or changed, only deleted, all of them " +
                                "together: the file lays them out in a way no list gives.",
                        ),
                    animations: z.array(animationRead).describe("Its animations, in the order they play."),
                }),
            )
            .describe("Those of the slides that play any."),
        next: z
            .int()
            .min(1)
            .optional()
            .describe(
                "The number of the next slide to read, where this stopped short of `to` to keep its answer " +
                    "short: read again from it. Absent where it read through `to`.",
            ),
    }),
    readOnly: true,
    docTypes: ["presentation"],
    run: async (session, { from, to }) => {
        const { model } = session.presentation;
        const ids = model.root.slideIds();
        const last = Math.min(to ?? ids.length, ids.length);
        const slides: SlideRead[] = [];
        let size = 0;
        for (let n = from; n <= last; n++) {
            const id = ids[n - 1]!;
            const { list, editable } = model.slide(id).animations();
            if (list.length === 0) continue;
            const slide: SlideRead = {
                n,
                id,
                ...(editable ? {} : { fixed: true }),
                animations: animationsRead(session, id, list),
            };
            size += JSON.stringify(slide).length;
            // Always at least one slide, however much it plays.
            if (size > LIMIT && slides.length > 0) return { slides, next: n };
            slides.push(slide);
        }
        return { slides };
    },
});
