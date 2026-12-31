// The `udoc` command line, parsed.
//
// Nothing here imports a sibling at runtime, so the tests load it from `src`.

import { basename, extname } from "node:path";
import { parseArgs } from "node:util";

import { PAPERS, PRINT_VIEWS, savedFormat } from "@docmentis/udoc-node/internal";
import type { ExportFormat, ExportOptions, FileFormat } from "@docmentis/udoc-node";

export const USAGE = `Usage: udoc render <input> [--page <n>] [--scale <s>] [--out <file.png|file.svg>]
       udoc export <input> --out <file.pdf>
       udoc save <input> --out <file>
       udoc page-count <input>

Commands:
  render            render one page of a document to a PNG or an SVG
  export            export a document as a PDF of its laid-out pages
  save              save a document faithfully, in the format --out's
                    extension names: one of its own (.pdf, .pptx, …), or .udoc
                    (a beta format: a later release may not open it)
  page-count        print how many pages the document has

The format is detected from the bytes; a .csv, .tsv, .tab, .psv, .txt, .md,
.markdown, .html, .htm or .eml's from its extension.
Counting pages and exporting lay out the whole document; rendering lays it out
only as far as the page asked for.

Options (render):
  -p, --page <n>    page to render, counting from 1 (default 1)
  -s, --scale <s>   output pixels per point, for a PNG; 1 is 72 DPI (default 1)
  -o, --out <file>  where to write it, a .png or a .svg; its extension names
                    the format (default <input-name>_page_<n>.png)

Options (export):
  -o, --out <file>  where to write it, a .pdf
      --sheets <n,…>
                    the sheets of a workbook to print, counting from 1, as 1,3
                    (default every sheet); any other document ignores it
      --view <view>
                    what prints: of a presentation, normal, its slides, or
                    notes-page, each slide with its notes (default normal); of a
                    project schedule, task, its tasks beside their Gantt chart,
                    resource, its resources, task-usage, the tasks and the
                    resources on each beside their hours of work over time,
                    resource-usage, the resources and their tasks beside theirs,
                    resource-histogram, the resources beside bars of theirs,
                    network-diagram, the tasks in boxes joined by their
                    dependencies, or calendar, the tasks as bars over the days
                    of each month (default task); any other document ignores it
      --paper <size>
                    the paper a project schedule prints on, on its side:
                    letter, tabloid, a4 or a3 (default letter); any other
                    document ignores it

Options (save):
  -o, --out <file>  where to write it; its extension names the format
      --break-signatures
                    save a signed PDF even where that leaves its signatures out,
                    as saving one from a .udoc does; without it, that fails

Options:
      --password <p>
                    the password a protected document opens with: a Word,
                    PowerPoint, Excel, OpenDocument, Pages, Numbers or
                    Keynote file's, or a PDF's user or owner password
      --delimiter <c>
                    the character a .csv's fields are split by: the input's,
                    and for save the output's (default: detected on open, and
                    on save the one the input was split by, else a comma)
  -h, --help        show this help
      --version     show the version

Environment:
  UDOC_LICENSE      commercial license key; without one, free mode, where the
                    engine activates online each time a document opens and
                    reports usage
  UDOC_DOMAIN       the domain that license is issued for
  UDOC_DISABLE_TELEMETRY
                    1 or true to stop reporting usage; honored only with a
                    license, and ignored in free mode
`;

/** What the command line asks for. */
export type Invocation =
    | { command: "help" }
    | { command: "version" }
    | RenderInvocation
    | ExportInvocation
    | SaveInvocation
    | PageCountInvocation;

/** What every command that opens a document takes. */
interface OpenInvocation {
    input: string;
    /** The password `input` opens with, if it needs one. */
    password?: string;
    /** The character `input`'s fields are split by, for a CSV. */
    delimiter?: string;
}

export interface PageCountInvocation extends OpenInvocation {
    command: "page-count";
}

export interface SaveInvocation extends OpenInvocation {
    command: "save";
    out: string;
    /** The format `out`'s extension names — a file format, or `"udoc"` for a package. */
    format: FileFormat | "udoc";
    /** The character `out`'s fields are split by, for a CSV. */
    outDelimiter?: string;
    /** Whether a PDF may lose its signatures. */
    breakSignatures?: boolean;
}

export interface RenderInvocation extends OpenInvocation {
    command: "render";
    /** Counting from 1, as the user wrote it. */
    page: number;
    /** Output pixels per point, for a PNG. */
    scale: number;
    out: string;
    /** The format `out`'s extension names. */
    format: "png" | "svg";
}

export interface ExportInvocation extends OpenInvocation {
    command: "export";
    out: string;
    /** The format `out`'s extension names. */
    format: ExportFormat;
    /** What of the document prints, and how it goes on paper. */
    options: ExportOptions;
}

/** A command line asking for nothing `udoc` can do. The message says why. */
export class UsageError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "UsageError";
    }
}

export function parseInvocation(argv: readonly string[]): Invocation {
    let parsed;
    try {
        parsed = parseArgs({
            args: [...argv],
            allowPositionals: true,
            options: {
                page: { type: "string", short: "p" },
                scale: { type: "string", short: "s" },
                out: { type: "string", short: "o" },
                sheets: { type: "string" },
                view: { type: "string" },
                paper: { type: "string" },
                password: { type: "string" },
                delimiter: { type: "string" },
                "break-signatures": { type: "boolean" },
                help: { type: "boolean", short: "h" },
                version: { type: "boolean" },
            },
        });
    } catch (error) {
        throw new UsageError(error instanceof Error ? error.message : String(error));
    }
    const { values, positionals } = parsed;
    if (values.help) return { command: "help" };
    if (values.version) return { command: "version" };

    const [command, ...operands] = positionals;
    const password = values.password !== undefined ? { password: values.password } : {};
    if (command !== "export" && (values.sheets ?? values.view ?? values.paper) !== undefined) {
        throw new UsageError("--sheets, --view and --paper are for export");
    }
    const breakSignatures = values["break-signatures"] ?? false;
    if (command !== "save" && breakSignatures) throw new UsageError("--break-signatures is for save");
    const { delimiter } = values;
    /** `--delimiter` for `input`, which takes one only as a CSV. */
    const inputDelimiter = (input: string) => {
        if (delimiter === undefined) return {};
        if (!isCsv(input)) throw new UsageError("--delimiter is for a .csv input");
        return { delimiter };
    };
    switch (command) {
        case undefined:
            throw new UsageError("no command given");
        case "render": {
            if (operands.length !== 1) throw new UsageError("render takes exactly one input document");
            const input = operands[0]!;
            const page = pageOf(values.page);
            const scale = scaleOf(values.scale);
            const out = values.out ?? defaultOut(input, page);
            const format = renderFormatOf(out);
            if (format === "svg" && values.scale !== undefined) throw new UsageError("--scale is for a PNG");
            return {
                command: "render",
                input,
                page,
                scale,
                out,
                format,
                ...password,
                ...inputDelimiter(input),
            };
        }
        case "export": {
            if (operands.length !== 1) throw new UsageError("export takes exactly one input document");
            if (values.page !== undefined || values.scale !== undefined) {
                throw new UsageError("--page and --scale are for render");
            }
            if (values.out === undefined) throw new UsageError("export needs --out, a .pdf");
            const input = operands[0]!;
            if (extname(values.out).toLowerCase() !== ".pdf") {
                throw new UsageError(`--out ${JSON.stringify(values.out)} isn't a .pdf, which export writes`);
            }
            return {
                command: "export",
                input,
                out: values.out,
                format: "pdf",
                options: {
                    ...(values.sheets !== undefined ? { sheets: sheetsOf(values.sheets) } : {}),
                    ...(values.view !== undefined ? { view: viewOf(values.view) } : {}),
                    ...(values.paper !== undefined ? { paper: paperOf(values.paper) } : {}),
                },
                ...password,
                ...inputDelimiter(input),
            };
        }
        case "save": {
            if (operands.length !== 1) throw new UsageError("save takes exactly one input document");
            if (values.page !== undefined || values.scale !== undefined) {
                throw new UsageError("--page and --scale are for render");
            }
            if (values.out === undefined) throw new UsageError("save needs --out, whose extension names the format");
            const input = operands[0]!;
            const format = saveFormatOf(values.out);
            if (delimiter !== undefined && !isCsv(input) && format !== "csv") {
                throw new UsageError("--delimiter is for a .csv, in or out");
            }
            return {
                command: "save",
                input,
                out: values.out,
                format,
                ...password,
                ...(delimiter !== undefined && isCsv(input) ? { delimiter } : {}),
                ...(delimiter !== undefined && format === "csv" ? { outDelimiter: delimiter } : {}),
                ...(breakSignatures ? { breakSignatures } : {}),
            };
        }
        case "page-count": {
            if (operands.length !== 1) throw new UsageError("page-count takes exactly one input document");
            // Accepted by the parser for `render`, but meaningless here — say
            // so rather than silently ignore what the user asked for.
            if (values.page !== undefined || values.scale !== undefined || values.out !== undefined) {
                throw new UsageError("--page, --scale and --out are for render");
            }
            const input = operands[0]!;
            return { command: "page-count", input, ...password, ...inputDelimiter(input) };
        }
        default:
            throw new UsageError(`unknown command ${JSON.stringify(command)}`);
    }
}

/** Whether `path` names a CSV by its extension. */
function isCsv(path: string): boolean {
    return extname(path).slice(1).toLowerCase() === "csv";
}

function pageOf(value: string | undefined): number {
    if (value === undefined) return 1;
    const page = Number(value);
    if (!Number.isInteger(page)) throw new UsageError(`--page takes a whole number, got ${JSON.stringify(value)}`);
    if (page < 1) throw new UsageError("page numbers count from 1");
    return page;
}

function scaleOf(value: string | undefined): number {
    if (value === undefined) return 1;
    const scale = Number(value);
    if (!Number.isFinite(scale) || scale <= 0) {
        throw new UsageError(`--scale takes a positive number, got ${JSON.stringify(value)}`);
    }
    return scale;
}

/** The indices of the sheets `--sheets` names, its numbers counting from 1. */
function sheetsOf(value: string): number[] {
    if (!/^[1-9]\d*(,[1-9]\d*)*$/.test(value)) {
        throw new UsageError(`--sheets takes sheet numbers, counting from 1, as 1,3, got ${JSON.stringify(value)}`);
    }
    return value.split(",").map((sheet) => Number(sheet) - 1);
}

/** The view `--view` names, its words joined by a dash as options' are. */
function viewOf(value: string): NonNullable<ExportOptions["view"]> {
    const named = (view: string) => view.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    const view = PRINT_VIEWS.find((known) => named(known) === value.toLowerCase());
    if (view === undefined) {
        throw new UsageError(`--view takes one of ${PRINT_VIEWS.map(named).join(", ")}, got ${JSON.stringify(value)}`);
    }
    return view;
}

function paperOf(value: string): NonNullable<ExportOptions["paper"]> {
    const paper = PAPERS.find((known) => known === value.toLowerCase());
    if (paper === undefined) {
        throw new UsageError(`--paper takes one of ${PAPERS.join(", ")}, got ${JSON.stringify(value)}`);
    }
    return paper;
}

function saveFormatOf(out: string): FileFormat | "udoc" {
    const format = savedFormat(out);
    if (format === undefined) {
        throw new UsageError(`--out ${JSON.stringify(out)} doesn't name a format save writes`);
    }
    return format;
}

/** The format `render` writes to `out`, named by its extension. */
function renderFormatOf(out: string): "png" | "svg" {
    const ext = extname(out).slice(1).toLowerCase();
    if (ext === "png" || ext === "svg") return ext;
    throw new UsageError(`--out ${JSON.stringify(out)} isn't a .png or a .svg, which render writes`);
}

/** `<input-name>_page_<page>.png`, in the working directory. */
function defaultOut(input: string, page: number): string {
    return `${basename(input, extname(input)) || "page"}_page_${page}.png`;
}
