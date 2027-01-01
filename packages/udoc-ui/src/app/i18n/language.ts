// Which pack of messages a locale reads, and which language the UI's words are
// then in. Tags are as `Intl` writes them.

/** `locale`'s language and the script it is written in — `zh-Hant` for
 *  `zh-HK` and `zh-TW` alike, `pt-Latn` for `pt` and `pt-BR`. */
function languageScript(locale: string): string {
    const { language, script } = new Intl.Locale(locale).maximize();
    return `${language}-${script}`;
}

/** The tag of the pack `locale` reads, of those in `tags`: its own, else the
 *  one in its language and script — so `zh-HK` reads `zh-TW`, and `pt`
 *  `pt-BR` — else English. */
export function packTagFor(tags: readonly string[], locale: string): string {
    if (tags.includes(locale)) return locale;
    const wanted = languageScript(locale);
    return tags.find((tag) => languageScript(tag) === wanted) ?? "en";
}

/**
 * The language the UI's words are in where `locale` reads the pack of tag
 * `packTag`: `locale`, its region too, or English where that stands in. Null
 * where the host's `translations` are laid over English standing in: they may
 * be in `locale`'s language or reword the English, and only the host knows.
 */
export function wordsLanguage(locale: string, packTag: string, translations: object = {}): string | null {
    if (languageScript(packTag) === languageScript(locale)) return locale;
    return Object.keys(translations).length > 0 ? null : packTag;
}
