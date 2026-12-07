import type { WasmSession } from "@docmentis/udoc-wasm";

import { ToolError } from "../../error.ts";

/**
 * The id of the paragraph style `name` names: by its name, in any case, as
 * read_document gives it, or by its id. Rejects with a `no_style`
 * `ToolError`, naming the styles in the document's gallery, for one it hasn't.
 */
export function paragraphStyle(session: WasmSession, name: string): string {
    const styles = session.paragraphStyleSummaries();
    const lower = name.toLowerCase();
    const found =
        styles.find((style) => style.id === name) ?? styles.find((style) => style.name.toLowerCase() === lower);
    if (found) return found.id;
    const gallery = styles.filter((style) => style.inGallery).map((style) => `\`${style.name}\``);
    throw new ToolError(
        "no_style",
        `The document has no paragraph style named \`${name}\`. Those in its style gallery: ${gallery.join(", ")}.`,
    );
}

/** The id of the document's default paragraph style, such as `Normal`. Undefined for a document without styles. */
export function defaultStyle(session: WasmSession): string | undefined {
    return session.paragraphStyleSummaries().find((style) => style.default)?.id;
}
