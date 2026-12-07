/** A picture a tool gives back, as MCP's image content is: its bytes in base64, and their type. */
export interface ToolImage {
    readonly type: "image";
    /** The picture's type, such as `image/png`. */
    readonly mimeType: string;
    /** The picture's bytes, in base64. */
    readonly data: string;
}

/** Part of what a tool gives a model, as MCP's content is: text, or a picture. */
export type ToolContent = { readonly type: "text"; readonly text: string } | ToolImage;

/**
 * What a tool returned, `output`, as content for a model: its JSON as text,
 * then each picture in it, in order, as a picture of its own, since a model
 * sees a picture only given as one. In the text, a picture's place names it:
 * `"[image 1]"` for the first.
 */
export function toolContent(output: unknown): ToolContent[] {
    const images: ToolImage[] = [];
    const text = JSON.stringify(output, (_key, value: unknown) => {
        if (!isImage(value)) return value;
        images.push({ type: "image", mimeType: value.mimeType, data: value.data });
        return `[image ${images.length}]`;
    });
    return [{ type: "text", text }, ...images];
}

function isImage(value: unknown): value is ToolImage {
    if (typeof value !== "object" || value === null) return false;
    const { type, mimeType, data } = value as Partial<Record<keyof ToolImage, unknown>>;
    return type === "image" && typeof mimeType === "string" && typeof data === "string";
}
