// The colors a dialog shows and writes, and the dropdown picking one: the Fill
// dialog's, and the Effects dialog's.

import type { PaintColor } from "@docmentis/udoc-wasm";
import {
    buildPaintPanel,
    createDropdownButton,
    displayToActivePaint,
    ICON_FILL,
    paintSwatch,
    resolvedColorDisplay,
} from "@docmentis/udoc-ui/internal";
import type { DropdownButton, ThemeSwatch, UIShellHost } from "@docmentis/udoc-ui/internal";
import type { I18n } from "../i18n/index.js";
import { colorOpacity, withOpacity } from "../opacity.js";
import { drawingColorOf, paintToDrawingColor } from "../paint.js";

/** A color a dialog shows and writes: the model's, and the `#rrggbb` it paints as. */
export interface Paint {
    color: PaintColor;
    hex: string;
}

export const BLACK: Paint = { color: { base: { sRgb: { r: 0, g: 0, b: 0 } }, transforms: [] }, hex: "#000000" };
export const WHITE: Paint = { color: { base: { sRgb: { r: 255, g: 255, b: 255 } }, transforms: [] }, hex: "#ffffff" };

/** What `paint` paints as, its opacity too, as a CSS `#rrggbbaa`. */
export function cssOf({ color, hex }: Paint): string {
    const alpha = Math.round(colorOpacity(color) * 255);
    return `${hex}${alpha.toString(16).padStart(2, "0")}`;
}

/** `paint` at `opacity`. */
export function atOpacity<T extends Paint>(paint: T, opacity: number): T {
    return { ...paint, color: withOpacity(paint.color, opacity) };
}

/** `paint` in the color `picked`, at the opacity it had. */
export function recolored<T extends Paint>(paint: T, { color, hex }: Paint): T {
    return atOpacity({ ...paint, color, hex }, colorOpacity(paint.color));
}

/** A theme slot's color, as the pickers give it, or `fallback` where the theme has none. */
export function themePaint(theme: readonly ThemeSwatch[], slot: string, fallback: Paint, flat: boolean): Paint {
    const swatch = theme.find((each) => each.slot === slot);
    if (!swatch) return fallback;
    const color = flat
        ? drawingColorOf(swatch.hex)
        : paintToDrawingColor({ kind: "theme", slot, hex: swatch.hex, transforms: [] });
    return color ? { color, hex: swatch.hex } : fallback;
}

/** The color dropdown of what `shown` says, picking another into `onPick`. Its
 *  recents are among those `host`'s ribbon keeps for `channel`. */
export function createColorDropdown(
    host: Pick<UIShellHost, "recentPaint" | "pushRecent">,
    i18n: I18n,
    cfg: {
        label: string;
        channel: () => "fill" | "stroke";
        /** The theme's colors: none where there is no theme. */
        theme: () => readonly ThemeSwatch[];
        /** Whether a theme color is picked as the color it shows. */
        flat?: () => boolean;
        shown: () => Paint;
        onPick: (paint: Paint) => void;
    },
): DropdownButton {
    const { label, channel, shown, onPick } = cfg;
    const dd = createDropdownButton(
        { icon: paintSwatch(ICON_FILL, { kind: "solid", hex: shown().hex }), label, field: true },
        {
            menuLabel: label,
            onOpen: () =>
                buildPaintPanel(dd.menu, {
                    i18n,
                    variant: "fill",
                    theme: cfg.theme(),
                    recent: host.recentPaint[channel()],
                    active: displayToActivePaint(resolvedColorDisplay(shown().color, shown().hex)),
                    stroke: null,
                    none: false,
                    onPick: (spec) => {
                        dd.controller.close();
                        if (spec.kind === "none") return;
                        host.pushRecent(channel(), spec.hex);
                        const color = cfg.flat?.() ? drawingColorOf(spec.hex) : paintToDrawingColor(spec);
                        if (color) onPick({ color, hex: spec.hex });
                    },
                }),
        },
    );
    return dd;
}
