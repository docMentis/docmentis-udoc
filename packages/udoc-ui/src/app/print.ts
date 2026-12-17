// Printing through the browser, ported from the udoc-viewer's: a hidden iframe
// holds what to print — the PDF itself, for the browser's own viewer to print
// as vectors, or the pages rendered to images, one per sheet — and its window
// is asked to print.

import type { ProjectView } from "@docmentis/udoc-wasm";

/** How finely a printed page is rendered: 150, 300 or 600 DPI. */
export type PrintQuality = "draft" | "standard" | "high";

/**
 * A view to print, named as the call that shows it names it: a deck's slides,
 * `"normal"`, or each one's notes page, `"notesPage"`, as `setPresentationView`
 * does; or a schedule's tasks beside their Gantt, `"task"`, its resources,
 * `"resource"`, the hours of work over time of either, `"taskUsage"` or
 * `"resourceUsage"`, the resources' hours as bars, `"resourceHistogram"`, its
 * tasks in boxes joined by their dependencies, `"networkDiagram"`, or its tasks as
 * bars over the days of each month, `"calendar"`, as `setProjectView` does.
 */
export type PrintView = "normal" | "notesPage" | ProjectView;

/**
 * How a schedule's Gantt, or its hours of work over time, is spread over the
 * paper: its whole timescale fitted across one sheet, `"fitted"`, or at the
 * zoom it shows at, carrying on over as many sheets as it takes, `"asShown"`.
 * Fitted, hours of work are counted in the finest units whose numbers fit.
 */
export type PrintTimescale = "fitted" | "asShown";

/** A size of paper a schedule prints on, on its side. */
export type PrintPaper = "letter" | "tabloid" | "a4" | "a3";

/**
 * How a document goes on paper, where that is the reader's pick and not in its
 * file: the open document's, or one print's or export's. Every field is a
 * schedule's, and any other document ignores it; each says what a document opens
 * with.
 */
export interface PrintSetup {
    /** The size of the paper a schedule prints on, on its side. Opens at
     *  `"letter"` or `"a4"`, by the browser's language. */
    paper?: PrintPaper;
    /** How a schedule's timescale is spread over the paper. Opens at `"fitted"`. */
    timescale?: PrintTimescale;
}

/**
 * Options for `exportToBytes`: what of the document goes in, and how it goes on
 * paper, for that export alone. A field of {@link PrintSetup} left out is as
 * `setPrintSetup` has it.
 */
export interface ExportOptions extends PrintSetup {
    /** The sheets of a workbook to print, as 0-based indices, in the order
     *  printed. Default every sheet, the hidden ones too. Any other document
     *  ignores it. */
    sheets?: readonly number[];
    /** The view of a deck or a schedule to print, whichever is on screen. Default
     *  a deck's slides, `"normal"`, and a schedule's tasks, `"task"`. Any other
     *  document ignores it. */
    view?: PrintView;
}

/** Options for `print`: those of an export, for that print alone, the pages and
 *  the quality. */
export interface PrintOptions extends ExportOptions {
    /** The pages to print, as 0-based indices, in the order printed: of a
     *  workbook, counted through those of `sheets`. Default every page. */
    pages?: readonly number[];
    /** How finely to render the pages. Default `"standard"`. */
    quality?: PrintQuality;
}

/** A page of paper a print goes on: page `page` of those that print what plane
 *  `plane` shows. */
export interface PaperPage {
    readonly plane: number;
    readonly page: number;
}

/** The paper a print goes on: its pages, in order, and which of them is on
 *  screen, or null where none is. */
export interface Paper {
    readonly pages: readonly PaperPage[];
    readonly current: number | null;
}

/** The countries whose paper is US Letter, as CLDR lists them. */
const LETTER_COUNTRIES = ["BZ", "CA", "CL", "CO", "CR", "GT", "MX", "NI", "PA", "PH", "PR", "SV", "US", "VE"];

/** The paper a printer holds where `locale`, a tag `Intl` takes, is read: US Letter or A4. */
export function paperOf(locale: string): PrintPaper {
    const { region } = new Intl.Locale(locale).maximize();
    return region !== undefined && LETTER_COUNTRIES.includes(region) ? "letter" : "a4";
}

/** Dots per inch each quality renders a page at. */
export const PRINT_DPI: Record<PrintQuality, number> = { draft: 150, standard: 300, high: 600 };

/** A page rendered to print: its image, and its size on paper in inches. */
export interface PrintPage {
    url: string;
    width: number;
    height: number;
}

/** Encode `bitmap`, a page rendered at `dpi`, as a PNG to print, and close it. */
export async function printPageOf(bitmap: ImageBitmap, dpi: number): Promise<PrintPage> {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type: "image/png" });
    return { url: URL.createObjectURL(blob), width: canvas.width / dpi, height: canvas.height / dpi };
}

/**
 * Print the PDF `bytes` through the browser's own PDF viewer — the document's
 * vectors, not a rendering of them. `title` names the print job.
 */
export async function printPdf(bytes: Uint8Array<ArrayBuffer>, title: string | undefined): Promise<void> {
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const frame = hiddenFrame();
    const loaded = new Promise<void>((resolve) => {
        frame.onload = () => resolve();
    });
    frame.src = url;
    await loaded;
    printFrame(frame, title, [url]);
}

/**
 * Print `pages`, each an image filling a sheet of its own size. `title` names
 * the print job. The pages' URLs are revoked once printed.
 */
export async function printImages(pages: readonly PrintPage[], title: string | undefined): Promise<void> {
    const frame = hiddenFrame();
    const doc = frame.contentDocument;
    if (!doc) {
        frame.remove();
        for (const page of pages) URL.revokeObjectURL(page.url);
        throw new Error("print: the print frame has no document");
    }
    // The sheet takes the first page's size, as the viewer's did; a page of
    // another size still fills a sheet of its own.
    const first = pages[0]!;
    const style = doc.createElement("style");
    style.textContent =
        `@page { size: ${first.width}in ${first.height}in; margin: 0; }` +
        "* { margin: 0; padding: 0; }" +
        ".page { overflow: hidden; break-after: page; }" +
        ".page:last-child { break-after: auto; }" +
        "img { display: block; width: 100%; height: 100%; }";
    doc.head.append(style);
    if (title !== undefined) doc.title = title;
    const images = pages.map((page) => {
        const sheet = doc.createElement("div");
        sheet.className = "page";
        sheet.style.width = `${page.width}in`;
        sheet.style.height = `${page.height}in`;
        const image = doc.createElement("img");
        image.src = page.url;
        sheet.append(image);
        doc.body.append(sheet);
        return image;
    });
    await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
    printFrame(
        frame,
        title,
        pages.map((page) => page.url),
    );
}

/** An iframe out of sight, attached so its window can print. */
function hiddenFrame(): HTMLIFrameElement {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.position = "fixed";
    frame.style.left = "-9999px";
    frame.style.top = "-9999px";
    frame.style.width = "0";
    frame.style.height = "0";
    document.body.append(frame);
    return frame;
}

/**
 * Ask `frame`'s window to print, under `title` — the page's title is what a
 * browser names the job — then remove the frame and revoke `urls`.
 */
function printFrame(frame: HTMLIFrameElement, title: string | undefined, urls: readonly string[]): void {
    const pageTitle = document.title;
    if (title !== undefined) document.title = title;
    frame.contentWindow?.print();
    // After the print dialog has taken what it prints, as the viewer did.
    setTimeout(() => {
        document.title = pageTitle;
        for (const url of urls) URL.revokeObjectURL(url);
        frame.remove();
    }, 1000);
}
