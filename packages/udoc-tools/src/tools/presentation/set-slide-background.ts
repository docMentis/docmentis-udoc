import type { PaintFill } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { COLORS, color, paint } from "../../paint.ts";
import { defineTool } from "../../tool.ts";
import { slidesNamed } from "./slides.ts";

/** A gradient's color stop, as the tool takes one. */
const stop = z.strictObject({
    color,
    position: z
        .number()
        .min(0)
        .max(100)
        .describe("Where the color stands along the gradient, in percent: 0 at its start, 100 at its end."),
});

const gradient = z.strictObject({
    type: z
        .enum(["linear", "radial"])
        .describe("`linear`, along a line across the slide, or `radial`, out from its center."),
    angle: z
        .number()
        .min(0)
        .max(360)
        .optional()
        .describe(
            "A linear gradient's direction, in degrees clockwise: 0 runs left to right, 90 top to bottom, " +
                "the default.",
        ),
    stops: z.array(stop).min(2).max(10).describe("Its colors, each where it stands, from 2 to 10 of them."),
});

const picture = z.strictObject({
    data: z.string().describe("The picture's bytes, in base64."),
    mimeType: z.string().describe("The picture's type, such as `image/png` or `image/jpeg`."),
});

/** A gradient as the slide's fill: a radial one spreads from the slide's center. */
function gradientFill({ type, angle, stops }: z.infer<typeof gradient>): PaintFill {
    const center = { left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 };
    return {
        gradient: {
            stops: stops.map((stop) => ({ position: stop.position / 100, color: paint(stop.color) })),
            shade:
                type === "radial"
                    ? { path: { kind: "circle", fillTo: center } }
                    : { linear: { angle: angle ?? 90, scaled: false } },
            tileRect: null,
            flip: "none",
            rotateWithShape: true,
        },
    };
}

/** `data`, base64, as bytes. */
function bytesOf(data: string): Uint8Array {
    return Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
}

/** Slides given a background of their own, or their layout's again, as the editor's Background does. */
export const presentationSetSlideBackground = defineTool({
    name: "set_slide_background",
    description:
        "Gives slides a background of their own, as one step to undo, as the editor's Background does: a color, " +
        "a gradient, or a picture stretched over the slide. Or takes their own away, so their layout's shows again.",
    input: z.strictObject({
        slides: z.array(z.string()).min(1).describe("The ids of the slides, as get_structure gives them."),
        background: z
            .union([color, z.literal("layout"), z.strictObject({ gradient }), z.strictObject({ picture })])
            .describe(
                `What they're painted with: a color, ${COLORS} Or \`{ gradient }\`, \`{ picture }\`, or ` +
                    "`layout`, for their layout's background.",
            ),
    }),
    output: z.object({}),
    errors: ["no_slide"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slides, background }) => {
        const ids = slidesNamed(session, slides);
        if (typeof background === "object" && "picture" in background) {
            const { data, mimeType } = background.picture;
            session.setSlideBackgroundImage(ids, bytesOf(data), mimeType);
            return {};
        }
        const set =
            background === "layout"
                ? { ids }
                : {
                      ids,
                      fill:
                          typeof background === "string"
                              ? { solid: paint(background) }
                              : gradientFill(background.gradient),
                  };
        session.execute({ presentation: { editSlide: { command: { setSlideBackground: set } } } });
        return {};
    },
});
