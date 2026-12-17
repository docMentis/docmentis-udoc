// What an export prints, and how it goes on paper, where that isn't in its file.

import type { PresentationPrintLayout, ProjectPaper } from "@docmentis/udoc-wasm";

/**
 * What of a document an export prints, and how it goes on paper, where that
 * isn't in its file. Every field is one doc type's, and any other document
 * ignores it; each says its default.
 */
export interface ExportOptions {
    /** The sheets of a workbook to print, as 0-based indices, in the order they
     *  go in. Default every sheet, the hidden ones too. */
    sheets?: readonly number[] | undefined;
    /** What of a deck prints: its slides, `"slides"`, or each one's notes page,
     *  `"notesPages"`. Default `"slides"`. */
    layout?: PresentationPrintLayout | undefined;
    /** The size of the paper a project schedule prints on, on its side. Default `"letter"`. */
    paper?: ProjectPaper | undefined;
}

/** Every print layout of a deck, by its name: `satisfies` fails the build when the engine's list changes. */
export const PRINT_LAYOUTS = Object.keys({
    slides: true,
    notesPages: true,
} satisfies Record<PresentationPrintLayout, true>) as readonly PresentationPrintLayout[];

/** Every size of paper, by its name, checked alike. */
export const PAPERS = Object.keys({
    letter: true,
    tabloid: true,
    a4: true,
    a3: true,
} satisfies Record<ProjectPaper, true>) as readonly ProjectPaper[];
