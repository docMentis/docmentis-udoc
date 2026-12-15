import * as z from "zod";

import {
    OFFICE_PICTURES,
    PICTURE_ERRORS,
    alt,
    picture,
    pictureFile,
    pictureShape,
    pictureSides,
    pictureSize,
    staged,
} from "../../picture.ts";
import { changedNow, substitutionsOutput } from "../../settle.ts";
import { slideStep } from "../../steps.ts";
import { defineTool } from "../../tool.ts";
import { minting } from "../drawing/table/office.ts";
import { type ShapeRead, slideShape, slideShapesRead } from "./read-slides.ts";
import { insertOnTop, slideSizeOf } from "./shapes.ts";
import { slideNamed } from "./slides.ts";

/** The widest and the tallest PowerPoint makes a slide, in points: 56 inches. */
const MOST = 4032;

/** A picture on a slide, as the editor's Insert Picture puts one. */
export const presentationInsertPicture = defineTool({
    name: "insert_picture",
    description:
        `Inserts a picture on a slide, on top of its shapes, as one step to undo, as Insert Picture does: ${OFFICE_PICTURES}, ` +
        "from its file or its bytes. It goes in at its own size, scaled down to fit the slide, and centred, " +
        "unless `x`, `y`, `width` or `height` say otherwise. Returns it as read_slides gives it: where it stands " +
        "and how big it is. set_shape_transform moves and sizes it, reorder_shapes puts it behind other shapes, " +
        "set_shape_line outlines it, and set_shape_placeholder makes it fill a placeholder of the slide's layout: " +
        "with `keepPlace`, or it's stretched to the placeholder's size. " +
        "For a picture behind all of a slide, set_slide_background takes one.",
    input: z.strictObject({
        at: z.tuple([slideStep]).describe("Where it goes: `[{ slide }]`, the slide's id."),
        picture,
        x: z.number().optional().describe("How far its left edge is from the slide's, in points. Absent to centre it."),
        y: z.number().optional().describe("How far its top edge is from the slide's, in points. Absent to centre it."),
        ...pictureSides(MOST),
        alt,
    }),
    output: z.object({
        shape: (slideShape as z.ZodType<ShapeRead>).describe(
            "The picture, as read_slides gives it, laid out: where it stands on the slide.",
        ),
        substitutions: substitutionsOutput,
    }),
    errors: ["no_slide", ...PICTURE_ERRORS, "layout_not_ready"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { at: [step], picture: given, x, y, alt: says, ...sides }, context) => {
        const file = await pictureFile(context, given);
        slideNamed(session, step.slide);
        const slide = slideSizeOf(session);
        const image = staged(session, file);
        const { width, height } = pictureSize(image.size, slide, sides);
        const id = minting(session)();
        const box = { x: x ?? (slide.width - width) / 2, y: y ?? (slide.height - height) / 2, width, height };
        insertOnTop(session, step, { picture: pictureShape(id, image.id, box, says) });
        return await changedNow(session, context, "read_slides", () => ({
            shape: slideShapesRead(session, step, [id])[0]!,
        }));
    },
});
