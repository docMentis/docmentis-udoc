import * as z from "zod";

import { paragraphProperties } from "../../text-properties.ts";
import type { OfficeText } from "../drawing/text/office.ts";
import { SLIDE_TEXT_ERRORS, slideStepsOf, slideTextAt, slideTextPath } from "./address.ts";

/** Where a text is in a presentation, as the text tools take it. */
const address = { at: slideTextPath };

/**
 * How a presentation names its texts for the text tools: a shape's, on a
 * slide or in its speaker notes, or a table cell's. A shape without text is
 * given some by the tools that write it.
 */
export const presentationText = {
    docType: "presentation",
    address,
    paragraph: { text: z.string().describe("Its text. A line's end in it makes a paragraph of each line.") },
    where: "the text `at` reaches",
    all: "all of it",
    reads: "read_slides",
    written: "Text longer than what it replaces can overflow its shape: render_slides shows whether it fits.",
    errors: SLIDE_TEXT_ERRORS,
    paragraphProperties,
    textAt: (session, { at }) => slideTextAt(session, at),
    whole: () => true,
    addressOf: slideStepsOf,
} as const satisfies OfficeText<
    typeof address,
    { text: z.ZodString },
    (typeof SLIDE_TEXT_ERRORS)[number],
    typeof paragraphProperties
>;
