// Where in a document an edit was made, for the person's view to go there: as
// the edit's own input or answer names it, by the names every tool of
// udoc-tools uses for a page, a slide or a sheet.

import type { UDocType } from "@docmentis/udoc-node";

/** A place, with a slide by its id, whose number moves as slides do. */
export type Place =
    | { readonly page: number }
    | { readonly slide: string }
    | { readonly sheet: string; readonly range?: string };

/** Where a tool given `input`, which answered with `output`, edited a document of `docType`, where either says. */
export function placeOf(docType: UDocType, input: unknown, output: unknown): Place | undefined {
    const answer = (output ?? {}) as Readonly<Record<string, unknown>>;
    switch (docType) {
        case "presentation": {
            // A slide it made, moved or pasted is told with its number; any
            // other is named by its id, in the path to what's on it.
            const number = isPage(answer["n"]) ?? find(answer["slides"], "n", isPage);
            const page = number ?? find(answer["pasted"], "number", isPage);
            if (page !== undefined) return { page };
            const slide =
                find(output, "slide", isText) ?? find(input, "slide", isText) ?? find(input, "slides", firstText);
            return slide !== undefined ? { slide } : undefined;
        }
        case "spreadsheet": {
            // A sheet it made is told by its name.
            const sheet = find(output, "sheet", isText) ?? isText(answer["name"]) ?? find(input, "sheet", isText);
            if (sheet === undefined) return undefined;
            const range = find(output, "range", isText) ?? find(input, "range", isText) ?? find(input, "cell", isText);
            return range !== undefined ? { sheet, range } : { sheet };
        }
        case "wordprocessing": {
            // Only the layout after the edit says which page it's on.
            const page = find(output, "page", isPage);
            return page !== undefined ? { page } : undefined;
        }
        default: {
            // A page put in goes `at` a place among the pages; a form's field is told with its page.
            const given = find(input, "page", isPage) ?? find(input, "pages", firstPage) ?? find(input, "at", isPage);
            const page = given ?? find(output, "page", isPage);
            return page !== undefined ? { page } : undefined;
        }
    }
}

/** What `take` makes of the first value under `key` in `value`, outermost first, that it takes. */
function find<T>(value: unknown, key: string, take: (value: unknown) => T | undefined): T | undefined {
    if (typeof value !== "object" || value === null) return undefined;
    if (!Array.isArray(value) && key in value) {
        const taken = take((value as Record<string, unknown>)[key]);
        if (taken !== undefined) return taken;
    }
    for (const inner of Object.values(value)) {
        const found = find(inner, key, take);
        if (found !== undefined) return found;
    }
    return undefined;
}

const isPage = (value: unknown) => (Number.isInteger(value) && (value as number) >= 1 ? (value as number) : undefined);
const isText = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);
const firstPage = (value: unknown) => (Array.isArray(value) ? isPage(value[0]) : undefined);
const firstText = (value: unknown) => (Array.isArray(value) ? isText(value[0]) : undefined);
