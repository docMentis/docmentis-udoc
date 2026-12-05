// The separators a new repeat within a paragraph writes between its items, as
// a list is written in the UI's language, by the locale's own list patterns
// (`Intl.ListFormat`) rather than words of the editor's message packs.

/** How a list in `locale` joins its items: `join` between two, as a list of
 *  three writes it, and `last` before the last, as a list of two does — so
 *  "A, B and C" and "A and B" in English, never "A, and B"; "A、B和C" in
 *  Chinese. */
export function listSeparators(locale: string): { join: string; last: string } {
    const format = new Intl.ListFormat(locale, { type: "conjunction" });
    const between = (items: string[]) =>
        format.formatToParts(items).find((part) => part.type === "literal")?.value ?? ", ";
    return { join: between(["A", "B", "C"]), last: between(["A", "B"]) };
}
