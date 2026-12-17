import type { TextCharacterProperties, TextComplexFieldKind, TextSpan } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { EQUATION_WRITTEN } from "../../equation.ts";
import { pageParagraphProperties, paragraphProperties } from "../../text-properties.ts";
import type { OfficeText } from "../drawing/text/office.ts";
import { EDIT_TEXT_ERRORS, editTextAt, editTextPath, textStepsOf } from "./address.ts";
import {
    type WordTextPropertiesRead,
    type WordTextRead,
    wordText,
    wordTextProperties,
    wordTextAreas,
    wordTextPropertiesRead,
    wordTextRead,
} from "./read-text.ts";
import { wordprocessingPages } from "./pages.ts";
import { paragraphStyle } from "./styles.ts";
import { WORD_TRACKING } from "../../track.ts";

/** A paragraph a tool writes in a Word document: its text, and its style. */
const paragraph = {
    text: z
        .string()
        .describe(`Its text. A line's end in it makes a paragraph of each line, in its style. ${EQUATION_WRITTEN}`),
    style: z
        .string()
        .min(1)
        .optional()
        .describe(
            "The name of its paragraph style, such as `heading 2` or `List Bullet`, as read_text gives one. " +
                "Absent to keep the style where it goes.",
        ),
};

/**
 * A Word field spelled with the field code `instruction`, of kind `kind`, as
 * Insert Field writes one: its two marks, the code's format the character
 * format where it goes, which the value it works out takes; no value held
 * between them yet, which Word and the pages work out.
 */
function coded(kind: TextComplexFieldKind, instruction: string) {
    return (characters: TextCharacterProperties, mint: () => string): TextSpan[] => [
        {
            complexFieldStart: {
                field: { id: mint(), kind, instruction, instructionProperties: characters },
                properties: characters,
            },
        },
        { complexFieldEnd: { properties: characters } },
    ];
}

/** Where a text is in a Word document, as the text tools take it. */
const address = { at: editTextPath };

/**
 * How a Word document names its texts for the text tools: a section's body, a
 * header's or a footer's text, a table cell's in it, or a shape's in a drawing
 * in it, and so on, a level a step. A section's body is too much to replace or
 * delete whole, and its paragraphs have styles.
 */
export const wordprocessingText = {
    docType: "wordprocessing",
    tracking: WORD_TRACKING,
    address,
    text: wordText,
    paragraph,
    where: "the text `at` reaches",
    all: "all of a header's, a footer's, a table cell's or a shape's text",
    reads: "read_text",
    errors: EDIT_TEXT_ERRORS,
    paragraphProperties: { ...paragraphProperties, ...pageParagraphProperties },
    textAt: (session, { at }) => editTextAt(session, at),
    readText: (session, { at }, stretches) => wordTextRead(session, at, stretches),
    properties: wordTextProperties,
    readProperties: (session, { at }, stretch) => wordTextPropertiesRead(session, at, stretch),
    pages: { ...wordprocessingPages, noun: "page" },
    areas: (session, { at }, range) => wordTextAreas(session, at, range),
    unlaid:
        "the tools find the body's text laid out, its table cells' and its text boxes', no deeper, and a text box's " +
        "only where the layout places it. render_pages renders the pages whole.",
    whole: ({ at }) => at.length > 1 || !("section" in at[0]),
    style: paragraphStyle,
    fields: {
        page: { said: "the number of the page it's on, Word's PAGE", spans: coded("page", " PAGE ") },
        pages: { said: "how many pages the document has, Word's NUMPAGES", spans: coded("numPages", " NUMPAGES ") },
    },
    addressOf: textStepsOf,
} as const satisfies OfficeText<
    typeof address,
    typeof paragraph,
    (typeof EDIT_TEXT_ERRORS)[number],
    typeof paragraphProperties & typeof pageParagraphProperties,
    WordTextRead,
    WordTextPropertiesRead,
    typeof WORD_TRACKING
>;
