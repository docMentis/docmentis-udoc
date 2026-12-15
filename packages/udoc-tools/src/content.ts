import { parseSource, sourceTitle } from "./source.ts";

export { parseSource, textRangeOf } from "./source.ts";
export type { TextSource } from "./source.ts";

/** A picture a tool gives back, as MCP's image content is: its bytes in base64, and their type. */
export interface ToolImage {
    readonly type: "image";
    /** The picture's type, such as `image/png`. */
    readonly mimeType: string;
    /** The picture's bytes, in base64. */
    readonly data: string;
}

/**
 * Text of the document a tool gives back, with where it is: a source a model
 * can cite, as the Claude API's search results are, and a host can show the
 * person, finding it with `parseSource`.
 */
export interface ToolSource {
    readonly type: "source";
    /** Where the text is: the `udoc:text` URI the tool gave with it, which `parseSource` reads. */
    readonly source: string;
    /** What a person calls where it is: `Slide 2`, `Page 3`, or `Text` where neither is known. */
    readonly title: string;
    /** The text, a line per paragraph. */
    readonly text: string;
}

/** Part of what a tool gives a model, as MCP's content is: text, a picture, or a source. */
export type ToolContent = { readonly type: "text"; readonly text: string } | ToolImage | ToolSource;

/** How {@link toolContent} numbers what it gives. */
export interface ToolContentOptions {
    /**
     * The number of the first source, 1 unless given. A host that gives a
     * model the sources of several tool results together, as the Claude API
     * has it give them after all of a turn's tool results, numbers each
     * result's on from the last's.
     */
    readonly firstSource?: number;
    /**
     * Whether to give the document's texts as sources. `false` is for a host
     * whose model has no way to cite one, as over MCP: each text stays in the
     * JSON, its `source` dropped. `true` unless given.
     */
    readonly sources?: boolean;
}

/**
 * What a tool returned, `output`, as content for a model: its JSON as text,
 * then each picture in it, in order, as a picture of its own, since a model
 * sees a picture only given as one, then each text of the document it read,
 * in order, as a source a model can cite. In the JSON, a picture's place names
 * it, `"[image 1]"` for the first, and a source's text's place names it,
 * `"[source 1]"` for the first unless `options` number them on from another:
 * a source is a text that has a `source` beside it, which it takes with it. An
 * empty text stays in the JSON, its `source` dropped, as every text does where
 * `options` asks for no sources.
 */
export function toolContent(output: unknown, options: ToolContentOptions = {}): ToolContent[] {
    const first = options.firstSource ?? 1;
    const images: ToolImage[] = [];
    const sources: ToolSource[] = [];
    const text = JSON.stringify(output, function (this: unknown, key: string, value: unknown) {
        if (isImage(value)) {
            images.push({ type: "image", mimeType: value.mimeType, data: value.data });
            return `[image ${images.length}]`;
        }
        if (!isSourced(this)) return value;
        if (key === "source") return undefined;
        if (key === "text" && this.text.trim() && options.sources !== false) {
            const where = parseSource(this.source)!;
            sources.push({ type: "source", source: this.source, title: sourceTitle(where), text: this.text });
            return `[source ${first + sources.length - 1}]`;
        }
        return value;
    });
    return [{ type: "text", text }, ...images, ...sources];
}

function isImage(value: unknown): value is ToolImage {
    if (typeof value !== "object" || value === null) return false;
    const { type, mimeType, data } = value as Partial<Record<keyof ToolImage, unknown>>;
    return type === "image" && typeof mimeType === "string" && typeof data === "string";
}

/** Whether `holder` holds a text and its source: what `toolContent` gives as a source. */
function isSourced(holder: unknown): holder is { text: string; source: string } {
    if (typeof holder !== "object" || holder === null) return false;
    const { text, source } = holder as { text?: unknown; source?: unknown };
    return typeof text === "string" && typeof source === "string" && parseSource(source) !== undefined;
}
