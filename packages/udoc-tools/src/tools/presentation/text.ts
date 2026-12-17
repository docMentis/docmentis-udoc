import * as z from "zod";

import { EQUATION_WRITTEN } from "../../equation.ts";
import { paragraphProperties } from "../../text-properties.ts";
import type { OfficeText } from "../drawing/text/office.ts";
import { SLIDE_TEXT_ERRORS, slideStepsOf, slideTextAt, slideTextPath } from "./address.ts";
import { presentationSlides } from "./place.ts";
import {
    type SlideTextPropertiesRead,
    type SlideTextRead,
    slideText,
    slideTextProperties,
    slideTextAreas,
    slideTextPropertiesRead,
    slideTextRead,
} from "./read-slides.ts";
import { NO_TRACKING } from "../../track.ts";

/** Where a text is in a presentation, as the text tools take it. */
const address = { at: slideTextPath };

/**
 * How a presentation names its texts for the text tools: a shape's, on a
 * slide or in its speaker notes, or a table cell's. A shape without text is
 * given some by the tools that write it.
 */
export const presentationText = {
    docType: "presentation",
    tracking: NO_TRACKING,
    address,
    text: slideText as z.ZodType<SlideTextRead>,
    paragraph: {
        text: z.string().describe(`Its text. A line's end in it makes a paragraph of each line. ${EQUATION_WRITTEN}`),
    },
    where: "the text `at` reaches",
    all: "all of it",
    reads: "read_slides",
    errors: SLIDE_TEXT_ERRORS,
    paragraphProperties,
    textAt: (session, { at }) => slideTextAt(session, at),
    readText: (session, { at }, stretches) => slideTextRead(session, at, stretches),
    properties: slideTextProperties,
    readProperties: (session, { at }, stretch) => slideTextPropertiesRead(session, at, stretch),
    pages: { ...presentationSlides, noun: "slide" },
    areas: (session, { at }, range) => slideTextAreas(session, at, range),
    unlaid: "speaker notes aren't laid out on their slide, and read_slides gives their text.",
    whole: () => true,
    fields: {
        page: {
            said: "the number of the slide it's on, PowerPoint's Slide Number",
            spans: (properties, mint) => [{ simpleField: { id: mint(), kind: "page", properties } }],
        },
    },
    addressOf: slideStepsOf,
} as const satisfies OfficeText<
    typeof address,
    { text: z.ZodString },
    (typeof SLIDE_TEXT_ERRORS)[number],
    typeof paragraphProperties,
    SlideTextRead,
    SlideTextPropertiesRead,
    typeof NO_TRACKING
>;
