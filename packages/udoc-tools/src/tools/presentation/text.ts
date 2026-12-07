import type { UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { paragraphProperties } from "../../text-properties.ts";
import type { OfficeText } from "../drawing/text/office.ts";
import { slideAddress, slideAddressOf, slideTextAt } from "./address.ts";

/**
 * How a presentation names its texts for the text tools: a shape's, on a
 * slide or in its speaker notes, or a table cell's. A shape without text is
 * given some by the tools that write it.
 */
export const presentationText = {
    docType: "presentation",
    address: slideAddress,
    paragraph: { text: z.string().describe("Its text. A line's end in it makes a paragraph of each line.") },
    where: "a shape's text, a table cell's with `row` and `column`, or a shape's in the speaker notes with `notes`",
    all: "all of it",
    reads: "read_slides",
    written: "Text longer than what it replaces can overflow its shape: render_slides shows whether it fits.",
    errors: ["no_slide", "no_shape", "no_text", "no_table", "no_cell"],
    paragraphProperties,
    textAt: slideTextAt,
    whole: () => true,
    addressOf,
} as const satisfies OfficeText<
    typeof slideAddress,
    { text: z.ZodString },
    "no_slide" | "no_shape" | "no_text" | "no_table" | "no_cell",
    typeof paragraphProperties
>;

/** The address of the text `selection` selects in a shape on a slide or in its notes, and its range. */
function addressOf(session: WasmSession, selection: UDocSelection) {
    if (!("presentation" in selection)) return undefined;
    const { presentation } = selection;
    if (typeof presentation !== "object" || !("shapes" in presentation)) return undefined;
    return slideAddressOf(session, presentation.shapes.container, presentation.shapes.selection);
}
