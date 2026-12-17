// What an export prints, and how it goes on paper, where that isn't in its file.

import type { PresentationPrintLayout, ProjectPaper, ProjectView } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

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
    /** The view of a project schedule that prints: its tasks beside their Gantt,
     *  `"task"`, or its resources, `"resource"`. Default the one it shows in,
     *  `"task"` as it opens. */
    view?: ProjectView | undefined;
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

/** The plane each view of a schedule shows its table on, checked alike. */
const VIEW_PLANES: Readonly<Record<ProjectView, number>> = { task: 0, resource: 3 };

/** Every view of a schedule, by its name. */
export const VIEWS = Object.keys(VIEW_PLANES) as readonly ProjectView[];

/** The plane a schedule shows `view`'s table on. */
export function tablePlaneOf(view: ProjectView): number {
    if (!VIEWS.includes(view)) throw new UDocError("invalidRequest", `a schedule has no view ${JSON.stringify(view)}`);
    return VIEW_PLANES[view];
}
