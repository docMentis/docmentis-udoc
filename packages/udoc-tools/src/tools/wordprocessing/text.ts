import type { UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { pageParagraphProperties, paragraphProperties } from "../../text-properties.ts";
import type { OfficeText } from "../drawing/text/office.ts";
import { sectionAddress, sectionAddressOf, sectionTextAt } from "./address.ts";
import { paragraphStyle } from "./styles.ts";

/** A paragraph a tool writes in a Word document: its text, and its style. */
const paragraph = {
    text: z.string().describe("Its text. A line's end in it makes a paragraph of each line, in its style."),
    style: z
        .string()
        .min(1)
        .optional()
        .describe(
            "The name of its paragraph style, such as `heading 2` or `List Bullet`, as read_document gives one. " +
                "Absent to keep the style where it goes.",
        ),
};

/**
 * How a Word document names its texts for the text tools: a section's body, a
 * table cell's in it, or a text box's. A section's body is too much to
 * replace or delete whole, and its paragraphs have styles.
 */
export const wordprocessingText = {
    docType: "wordprocessing",
    address: sectionAddress,
    paragraph,
    where: "a section's text, a table cell's with `table`, `row` and `column`, or a text box's with `drawing`",
    all: "all of a table cell's or a text box's text",
    reads: "read_document",
    written: "",
    errors: ["no_section", "no_table", "no_cell", "no_drawing", "no_text"],
    paragraphProperties: { ...paragraphProperties, ...pageParagraphProperties },
    textAt: sectionTextAt,
    whole: (address: { table?: string | undefined; drawing?: string | undefined }) =>
        address.table !== undefined || address.drawing !== undefined,
    style: paragraphStyle,
    addressOf: (session: WasmSession, selection: UDocSelection) =>
        "wordprocessing" in selection ? sectionAddressOf(session, selection.wordprocessing) : undefined,
} as const satisfies OfficeText<
    typeof sectionAddress,
    typeof paragraph,
    "no_section" | "no_table" | "no_cell" | "no_drawing" | "no_text",
    typeof paragraphProperties & typeof pageParagraphProperties
>;
