// The file formats at run time. The schema's `FileFormat` is a type only, so a
// host that receives one as text — a query parameter, a command-line flag —
// checks it here.
//
// Nothing here imports a sibling at runtime, so the tests can load it from `src`.

import { extname } from "node:path";

import type { FileFormat } from "@docmentis/udoc-wasm";

/** Every file format, held to the engine's `FileFormat`: a format added there
 *  or dropped from it fails to typecheck here. */
const FILE_FORMATS = {
    pdf: true,
    docx: true,
    docm: true,
    dotx: true,
    dotm: true,
    doc: true,
    dot: true,
    txt: true,
    md: true,
    html: true,
    eml: true,
    rtf: true,
    odt: true,
    ott: true,
    fodt: true,
    pages: true,
    template: true,
    pptx: true,
    pptm: true,
    potx: true,
    potm: true,
    ppsx: true,
    ppsm: true,
    ppt: true,
    pot: true,
    pps: true,
    odp: true,
    otp: true,
    fodp: true,
    odg: true,
    otg: true,
    fodg: true,
    key: true,
    kth: true,
    xlsx: true,
    xlsm: true,
    xltx: true,
    xltm: true,
    xls: true,
    xlt: true,
    ods: true,
    ots: true,
    fods: true,
    numbers: true,
    nmbtemplate: true,
    csv: true,
    tsv: true,
    psv: true,
    jpg: true,
    png: true,
    gif: true,
    bmp: true,
    tiff: true,
    webp: true,
    svg: true,
    emf: true,
    wmf: true,
    mpp: true,
    mspdi: true,
    xer: true,
    pmxml: true,
} satisfies Record<FileFormat, true>;

/** Whether `value` is a file format's name (`"pdf"`, `"pptx"`, `"jpg"`, …). */
export function isFileFormat(value: string): value is FileFormat {
    return Object.hasOwn(FILE_FORMATS, value);
}

/**
 * The format `path`'s extension names when the bytes can't say it: a CSV's, a
 * TSV's, a PSV's, a text file's, a Markdown file's or an email's, which have no
 * signature to detect, an HTML file's, which needn't open with the
 * `<!DOCTYPE html>` or `<html>` one is detected by, a PowerPoint 97–2003
 * template's or slide show's, which hold what a `.ppt` does, or a Pages or
 * Numbers template's or a Keynote theme's, which hold what the app's document
 * does. `undefined` for any other file.
 */
export function signaturelessFormat(path: string): FileFormat | undefined {
    switch (extension(path)) {
        case "csv":
            return "csv";
        case "tsv":
        case "tab":
            return "tsv";
        case "psv":
            return "psv";
        case "txt":
            return "txt";
        case "md":
        case "markdown":
            return "md";
        case "html":
        case "htm":
            return "html";
        case "eml":
            return "eml";
        case "pot":
            return "pot";
        case "pps":
            return "pps";
        case "template":
            return "template";
        case "nmbtemplate":
            return "nmbtemplate";
        case "kth":
            return "kth";
        default:
            return undefined;
    }
}

/** Each extension a document saves under, and the format it names. */
const SAVED_FORMATS: Readonly<Record<string, FileFormat | "udoc">> = {
    pdf: "pdf",
    docx: "docx",
    docm: "docm",
    dotx: "dotx",
    dotm: "dotm",
    txt: "txt",
    md: "md",
    markdown: "md",
    html: "html",
    htm: "html",
    pptx: "pptx",
    pptm: "pptm",
    potx: "potx",
    potm: "potm",
    ppsx: "ppsx",
    ppsm: "ppsm",
    xlsx: "xlsx",
    xlsm: "xlsm",
    xltx: "xltx",
    xltm: "xltm",
    csv: "csv",
    tsv: "tsv",
    tab: "tsv",
    psv: "psv",
    jpg: "jpg",
    jpeg: "jpg",
    png: "png",
    gif: "gif",
    bmp: "bmp",
    tif: "tiff",
    tiff: "tiff",
    webp: "webp",
    svg: "svg",
    emf: "emf",
    wmf: "wmf",
    udoc: "udoc",
};

/**
 * The format a document saves as under `path`'s extension, a file format or
 * `"udoc"` for a package: `undefined` for one no document saves as.
 */
export function savedFormat(path: string): FileFormat | "udoc" | undefined {
    const ext = extension(path);
    return Object.hasOwn(SAVED_FORMATS, ext) ? SAVED_FORMATS[ext] : undefined;
}

function extension(path: string): string {
    return extname(path).slice(1).toLowerCase();
}
