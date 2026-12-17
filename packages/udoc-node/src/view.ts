// The views a session shows its document in, each a plane of the engine's.

/** How a Word document shows: `"pages"`, its pages; `"pageless"`, its body on
 *  one page as tall as its text. */
export type WordprocessingView = "pages" | "pageless";

/** How a deck shows: `"normal"`, its slides; `"notesPage"`, the page each slide's
 *  notes print on; `"slideMaster"`, its slide masters, each followed by its slide
 *  layouts. */
export type PresentationView = "normal" | "notesPage" | "slideMaster";

/** How a worksheet shows: `"normal"`, its grid; `"pageLayout"`, the paper it
 *  prints on. */
export type SheetView = "normal" | "pageLayout";

/** How a schedule shows: `"normal"`, its table; `"pageLayout"`, the paper it
 *  prints on. */
export type ProjectView = "normal" | "pageLayout";

/** A view of one doc type's, as a session asks its worker to show it. */
export type ViewAsked =
    | { docType: "wordprocessing"; view: WordprocessingView }
    | { docType: "presentation"; view: PresentationView }
    | { docType: "spreadsheet"; view: SheetView }
    | { docType: "project"; view: ProjectView };
