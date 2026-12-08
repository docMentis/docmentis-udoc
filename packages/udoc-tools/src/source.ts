/**
 * Where a text a tool read is in the document: the story it's in, by its id,
 * and the range of it, as the engine counts offsets; the page or the slide
 * it's on, counting from 1; and whether it's in the slide's speaker notes.
 * Each is absent where the tool doesn't know it: a PDF's text has no story,
 * and a Word document's reads no page.
 */
export interface TextSource {
    /** The id of the story the text is in: a section's body, a cell's, a shape's. */
    readonly story?: string | undefined;
    /** Where in the story the text starts. Absent for the story's start. */
    readonly start?: number | undefined;
    /** Where in the story it ends. Absent for the story's end. */
    readonly end?: number | undefined;
    /** The page it's on, counting from 1. */
    readonly page?: number | undefined;
    /** The slide it's on, counting from 1, or whose speaker notes it's in. */
    readonly slide?: number | undefined;
    /** True for text in the slide's speaker notes, which aren't on the slide. */
    readonly notes?: true | undefined;
}

/** The URI of a {@link TextSource}: `udoc:text?story=…&start=…&end=…`, with its page or slide, and `notes=true`. */
export function sourceUri(source: TextSource): string {
    const params = new URLSearchParams();
    for (const key of KEYS) {
        const value = source[key];
        if (value !== undefined) params.set(key, String(value));
    }
    if (source.notes) params.set("notes", "true");
    return `${SCHEME}${params}`;
}

/**
 * The {@link TextSource} that `uri`, a `source` a tool gave with a text,
 * names. Undefined for one that isn't a `udoc:text` URI.
 */
export function parseSource(uri: string): TextSource | undefined {
    if (!uri.startsWith(SCHEME)) return undefined;
    const params = new URLSearchParams(uri.slice(SCHEME.length));
    const story = params.get("story");
    const numbers = Object.fromEntries(
        (["start", "end", "page", "slide"] as const).flatMap((key) => {
            const given = params.get(key);
            const value = given ? Number(given) : NaN;
            return Number.isInteger(value) && value >= 0 ? [[key, value]] : [];
        }),
    ) as Pick<TextSource, "start" | "end" | "page" | "slide">;
    return { ...(story ? { story } : {}), ...numbers, ...(params.get("notes") === "true" ? { notes: true } : {}) };
}

/**
 * What a person calls where `source` is: `Slide 2`, `Slide 2 notes`, `Page 3`,
 * or the document's `Text` where neither is known.
 */
export function sourceTitle(source: TextSource): string {
    if (source.slide !== undefined) return `Slide ${source.slide}${source.notes ? " notes" : ""}`;
    if (source.page !== undefined) return `Page ${source.page}`;
    return "Text";
}

/**
 * The text range `selection`, a `UDocSelection`, ends in, whatever its doc
 * type: the story it's in, by id, and where in it the range starts and ends,
 * in order. Undefined for a selection of no text, such as shapes, cells, or a
 * PDF's text, which no story holds.
 */
export function textRangeOf(selection: unknown): { story: string; start: number; end: number } | undefined {
    if (typeof selection !== "object" || selection === null) return undefined;
    const { story, anchor, focus } = selection as { story?: unknown; anchor?: unknown; focus?: unknown };
    if (typeof story === "string" && isPointer(anchor) && isPointer(focus)) {
        return {
            story,
            start: Math.min(anchor.offset, focus.offset),
            end: Math.max(anchor.offset, focus.offset),
        };
    }
    for (const value of Object.values(selection)) {
        const range = textRangeOf(value);
        if (range !== undefined) return range;
    }
    return undefined;
}

const SCHEME = "udoc:text?";

/** A source's keys, in the order its URI gives them. */
const KEYS = ["story", "start", "end", "page", "slide"] as const;

function isPointer(value: unknown): value is { offset: number } {
    return typeof value === "object" && value !== null && typeof (value as { offset?: unknown }).offset === "number";
}
