import { slideCountLabel, slideNumber } from "../slide-number.js";
import type { I18n } from "./i18n/index.js";
import type { DocProfile } from "./profiles.js";

/** "Slide 5 of 12", or "Page 5 of 12", for a screen reader: the one at `index` of the
 *  `count` there are, the first having the number `first` — "Page 5" while their `count`
 *  isn't known. */
export function pageAnnouncement(
    i18n: I18n,
    pageNoun: DocProfile["pageNoun"],
    index: number,
    count: number | null,
    first: number,
): string {
    const number = slideNumber(index, first);
    const slide = pageNoun === "Slide";
    if (count === null) return i18n.t(slide ? "thumbnails.slide" : "thumbnails.page", { page: number });
    // As a message writes a number of its own.
    const { format } = new Intl.NumberFormat(i18n.locale, { useGrouping: false });
    const of = { count: slideCountLabel(count, first, format) };
    return slide
        ? i18n.t("announcement.slide", { slide: number, ...of })
        : i18n.t("announcement.page", { page: number, ...of });
}
