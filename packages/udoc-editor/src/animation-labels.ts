// What the Animation tab, the Animation Panel and the marks on the slide call what an
// animation plays on: a shape by its text, as someone looking at the slide knows it,
// and only one with none by the name its file gives it.
import type { Message } from "@docmentis/udoc-ui/internal";
import type { Animation } from "@docmentis/udoc-wasm";
import type { I18n, MessageKey } from "./i18n/index.js";
import type { ShownAnimations } from "./worker/protocol.js";

/** `text`, cut to `length` characters, saying so. */
function cut(text: string, length: number): string {
    const characters = [...text];
    return characters.length > length ? `${characters.slice(0, length).join("").trimEnd()}…` : text;
}

/** What the shape `id` of `shown` is called, its text cut to `length` characters:
 *  with its name after it where one of another name says the same. */
export function shapeLabel(shown: ShownAnimations, id: string, i18n: I18n, length = Infinity): string {
    const label = shown.shapes[id];
    if (!label?.text) return label?.name || i18n.t(`animationShape.${label?.kind ?? "shape"}`);
    const { text, name } = label;
    const shared = Object.values(shown.shapes).some((other) => other.text === text && other.name !== name);
    return shared && name ? `${cut(text, length)} (${name})` : cut(text, length);
}

/** The most of its shape's text a trigger's label says, in characters. */
const TRIGGER_LENGTH = 40;

/** What the animations a click on the shape `id` of `shown` plays start on. */
export function triggerLabel(shown: ShownAnimations, id: string, i18n: I18n): Message<MessageKey> {
    return ["animationPanel.onClickOf", { shape: shapeLabel(shown, id, i18n, TRIGGER_LENGTH) }];
}

/** The paragraphs of its shape `animation` plays on, by number, or null for the
 *  whole of it. */
function paragraphNumbers({ target }: Animation, i18n: I18n): string | null {
    if (!target?.paragraphs) return null;
    const [first, last] = [target.paragraphs.first + 1, target.paragraphs.last + 1];
    return first === last
        ? i18n.t("animationPanel.paragraph", { number: first })
        : i18n.t("animationPanel.paragraphs", { first, last });
}

/** What `animation` of `shown` plays on: the text of its paragraphs, their number
 *  where they have none, or its shape. */
export function animationTarget(shown: ShownAnimations, animation: Animation, i18n: I18n): string {
    const { target } = animation;
    if (!target) return i18n.t("animationPanel.noShape");
    if (!target.paragraphs) return shapeLabel(shown, target.shape, i18n);
    return shown.paragraphs[target.shape]?.[target.paragraphs.first]?.text || paragraphNumbers(animation, i18n) || "";
}

/** Where what `animation` of `shown` plays on is: its shape by name, and the
 *  numbers of its paragraphs. Null where that is all {@link animationTarget} says. */
export function animationPlace(shown: ShownAnimations, animation: Animation, i18n: I18n): string | null {
    const { target } = animation;
    if (!target) return null;
    const { name = "" } = shown.shapes[target.shape] ?? {};
    const place = [name, paragraphNumbers(animation, i18n)].filter(Boolean).join(", ");
    return place && place !== animationTarget(shown, animation, i18n) ? place : null;
}

/** What playing `repeats` often is called. */
export function repeatLabel(repeats: Animation["repeats"], locale: string): Message<MessageKey> {
    if (typeof repeats === "string") return `animationRepeat.${repeats}`;
    if ("for" in repeats) return ["animationRepeat.for", { time: secondsLabel(repeats.for, locale) }];
    return repeats.times === 1 ? "animationRepeat.once" : ["animationRepeat.times", { times: repeats.times }];
}

/** How long one that takes `duration` milliseconds, null for no time to speak of, and
 *  `repeats` so often plays, as `2s ×3`: nothing for one there at once, the once. */
export function lastingLabel(duration: number | null, repeats: Animation["repeats"], i18n: I18n): string {
    const turn = duration === null ? "" : secondsLabel(duration, i18n.locale);
    if (typeof repeats === "string") return `${turn} ∞`.trim();
    if ("for" in repeats) {
        const time = secondsLabel(repeats.for, i18n.locale);
        return turn ? i18n.t("animationPanel.playsFor", { duration: turn, time }) : time;
    }
    return repeats.times === 1 ? turn : `${turn} ×${i18n.t(repeatLabel(repeats, i18n.locale))}`.trim();
}

/** `milliseconds` in seconds, with their unit. */
export function secondsLabel(milliseconds: number, locale: string): string {
    return new Intl.NumberFormat(locale, {
        style: "unit",
        unit: "second",
        unitDisplay: "narrow",
        maximumFractionDigits: 2,
    }).format(milliseconds / 1000);
}
