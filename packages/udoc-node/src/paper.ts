// What an export prints, and how it goes on paper, where that isn't in its file.

import type { PresentationPrintLayout, ProjectPaper, ProjectView } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

/**
 * A view to print, named as the call that shows it names it: a deck's slides,
 * `"normal"`, or each one's notes page, `"notesPage"`, as `setPresentationView`
 * does; or a project schedule's tasks beside their Gantt, `"task"`, its
 * resources, `"resource"`, the hours of work over time of either, `"taskUsage"`
 * or `"resourceUsage"`, the resources' hours as bars, `"resourceHistogram"`, its
 * tasks in boxes joined by their dependencies, `"networkDiagram"`, or its tasks as
 * bars over the days of each month, `"calendar"`, as `setProjectView` does.
 */
export type PrintView = "normal" | "notesPage" | ProjectView;

/**
 * What of a document an export prints, and how it goes on paper, where that
 * isn't in its file. Every field is for some doc types, and any other document
 * ignores it; each says its default.
 */
export interface ExportOptions {
    /** The sheets of a workbook to print, as 0-based indices, in the order they
     *  go in. Default every sheet, the hidden ones too. */
    sheets?: readonly number[] | undefined;
    /** The view of a deck or a project schedule to print, whichever it shows in.
     *  Default a deck's slides, `"normal"`, and a schedule's tasks, `"task"`. */
    view?: PrintView | undefined;
    /** The size of the paper a project schedule prints on, on its side. Default `"letter"`. */
    paper?: ProjectPaper | undefined;
}

/** Every size of paper, by its name: `satisfies` fails the build when the engine's list changes. */
export const PAPERS = Object.keys({
    letter: true,
    tabloid: true,
    a4: true,
    a3: true,
} satisfies Record<ProjectPaper, true>) as readonly ProjectPaper[];

/** The print layout each view of a deck prints by. */
const DECK_LAYOUTS = {
    normal: "slides",
    notesPage: "notesPages",
} satisfies Record<Exclude<PrintView, ProjectView>, PresentationPrintLayout>;

/** The plane each view of a schedule opens on, its table's, its network diagram's or
 *  its calendar's, checked as the papers are. */
const PROJECT_PLANES = {
    task: 0,
    resource: 3,
    resourceUsage: 5,
    taskUsage: 8,
    resourceHistogram: 11,
    networkDiagram: 14,
    calendar: 16,
} satisfies Record<ProjectView, number>;

/** Every view of a schedule, by its name. */
export const PROJECT_VIEWS = Object.keys(PROJECT_PLANES) as readonly ProjectView[];

/** Every view that prints, by its name. */
export const PRINT_VIEWS = Object.keys({ ...DECK_LAYOUTS, ...PROJECT_PLANES }) as readonly PrintView[];

/** The print layout a deck prints `view` by. */
export function deckLayoutOf(view: PrintView): PresentationPrintLayout {
    return viewIn<PresentationPrintLayout>(DECK_LAYOUTS, view, "a deck prints no view");
}

/** The plane a schedule opens `view` on. */
export function projectPlaneOf(view: PrintView): number {
    return viewIn<number>(PROJECT_PLANES, view, "a schedule has no view");
}

/** What `views` has for `view`. Refuses one that isn't among them, for `refusal`. */
export function viewIn<T>(views: Readonly<Record<string, T>>, view: string, refusal: string): T {
    if (!Object.hasOwn(views, view)) {
        throw new UDocError("invalidRequest", `${refusal} ${JSON.stringify(view)}`);
    }
    return views[view]!;
}
