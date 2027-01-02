// The Format panel's Fill section, and what its Line section paints with: the kind
// a fill is, none, a color, a gradient (linear, radial, rectangular or along its
// shape's outline), a preset pattern, or a picture, stretched or tiled, and the
// rows of the kind it is. Each change goes to what is selected as it is made. Where
// that differs, a color or an opacity goes to each alone, and the rest to all alike.

import type { PaintBlipFill, PaintRelativeRect, PaintTile } from "@docmentis/udoc-wasm";
import {
    buildOpacityInput,
    createButton,
    createSegmentButton,
    ICON_ADD,
    ICON_REMOVE,
    on,
    wireRadioGroup,
} from "@docmentis/udoc-ui/internal";
import type { ThemeSwatch, UIShellHost } from "@docmentis/udoc-ui/internal";
import {
    CENTER,
    colorAt,
    fillOf,
    focusOf,
    GALLERY,
    hatchImage,
    rampOf,
    seedFill,
    shared,
    sharedKind,
    solidFill,
    solidOf,
    stateOf,
    stretchedImage,
} from "../fill-edit.js";
import type { FillKind, FillOptions, FillState, GradientType, Stop } from "../fill-edit.js";
import type { I18n, MessageKey } from "../i18n/index.js";
import { colorOpacity, pictureOpacity, pictureWithOpacity } from "../opacity.js";
import { stretchedPicture } from "../slide-shape.js";
import type { ShownFill } from "../worker/protocol.js";
import { createCheck, createChoice, createNumberField, createSection, formatRow, showWhile } from "./format-rows.js";
import type { Section } from "./format-rows.js";
import { atOpacity, createColorDropdown, recolored } from "./paint-fields.js";
import type { Paint } from "./paint-fields.js";

/** The kinds, in the order the panel offers them. */
const KINDS: readonly { value: FillKind; label: MessageKey }[] = [
    { value: "none", label: "effects.none" },
    { value: "solid", label: "fill.solid" },
    { value: "gradient", label: "fill.gradient" },
    { value: "pattern", label: "fill.pattern" },
    { value: "picture", label: "fill.picture" },
];

/** The ways a gradient runs, in the order the panel offers them. */
const TYPES = [
    { value: "linear", label: "fill.linear" },
    { value: "circle", label: "fill.radial" },
    { value: "rect", label: "fill.rectangular" },
    { value: "shape", label: "fill.path" },
] as const satisfies readonly { value: GradientType; label: string }[];

/** The fewest and the most stops a gradient takes. */
const MIN_STOPS = 2;
const MAX_STOPS = 10;

/** The least and the most a tiled picture is scaled to, in percent. */
const MIN_SCALE = 1;
const MAX_SCALE = 1000;

/** The checks a see-through color is shown over, as the opacity strip's is. */
const CHECKS = "repeating-conic-gradient(#c4c4c4 0% 25%, #fff 0% 50%) 0 0 / 8px 8px";

/** A picture tiled from the target's top left corner, at its own size. */
const TILE: PaintTile = { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1, flip: "none", align: "topLeft" };

/** The angles a linear gradient's tiles offer, the way each runs: clockwise from left to right. */
const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/** How far each key moves a stop, in percent. */
const STOP_KEYS: Partial<Record<string, number>> = {
    ArrowLeft: -1,
    ArrowDown: -1,
    ArrowRight: 1,
    ArrowUp: 1,
    PageDown: -10,
    PageUp: 10,
    Home: -100,
    End: 100,
};

/** The points a radial or rectangular gradient spreads from, each as the inset rectangle closing on it. */
const DIRECTIONS = [
    { label: "fill.fromCenter", fillTo: CENTER },
    { label: "fill.fromTopLeft", fillTo: { left: 0, top: 0, right: 1, bottom: 1 } },
    { label: "fill.fromTopRight", fillTo: { left: 1, top: 0, right: 0, bottom: 1 } },
    { label: "fill.fromBottomLeft", fillTo: { left: 0, top: 1, right: 1, bottom: 0 } },
    { label: "fill.fromBottomRight", fillTo: { left: 1, top: 1, right: 0, bottom: 0 } },
] as const;

/** What a fill's section is of, and what it gives what it changes to. */
export interface FillSectionConfig {
    /** Its heading. */
    label: string;
    /** What fills it edits. */
    options: FillOptions;
    /** The theme's colors, for the color pickers. */
    theme(): readonly ThemeSwatch[];
    /** Bring the picture in `file` into the document, for a fill to show, and
     *  resolve with its id. */
    stage(file: File): Promise<string>;
    /** Give each fill shown what `change` makes of it. */
    onChange(change: (own: ShownFill | null) => ShownFill): void;
    /** Hear of the section opened or closed. */
    onToggle(expanded: boolean): void;
    /** The rows under the fill's own, there while there is one. */
    more?: HTMLElement[];
}

/** A fill's section. */
export interface FillSection extends Section {
    /** Show `fills`, each of what is selected, null for one not known: as before,
     *  or, `fresh`, of something else. */
    show(fills: readonly (ShownFill | null)[], fresh: boolean): void;
    destroy(): void;
}

/** A group of rows, shown and drawn while it is `isOn`. */
interface Rows {
    el: HTMLElement;
    draw(): void;
}

/** Build a fill's section. Its colors are among those `host`'s ribbon keeps as picked lately. */
export function createFillSection(
    host: Pick<UIShellHost, "recentPaint" | "pushRecent">,
    i18n: I18n,
    config: FillSectionConfig,
): FillSection {
    const { options, theme, onChange } = config;

    // --- state ---
    let fills: readonly (ShownFill | null)[] = [];
    // The fills as last shown or given, to tell others by.
    let said = "";
    // The kind they are, null where they differ.
    let kind: FillKind | null = null;
    let state: FillState = seedFill(null, [], options);
    // The stop the stop's rows edit.
    let selected = 0;
    // Which target is shown, to leave a picture still coming in for the one before.
    let target = 0;

    /** Give each fill what `change` makes of it. */
    function give(change: (own: ShownFill | null) => ShownFill): void {
        fills = fills.map(change);
        said = JSON.stringify(fills);
        draw();
        onChange(change);
    }

    /** Give them all the fill the state is, once `changed`: none for a picture not yet chosen. */
    function change(changed: Partial<FillState>): void {
        state = { ...state, ...changed };
        kind = state.kind;
        const fill = fillOf(state);
        if (fill) give(() => fill);
        else draw();
    }

    // --- rows ---
    const dropdowns: Array<{ destroy(): void }> = [];

    /** The row of the color `shown` is, picking another into `onPick`. */
    function colorRow(label: string, shown: () => Paint | null, onPick: (paint: Paint) => void) {
        const dd = createColorDropdown(host, i18n, {
            label,
            channel: options.line ? "stroke" : "fill",
            theme,
            flat: options.flat ?? false,
            shown,
            onPick,
        });
        dropdowns.push(dd);
        return { el: formatRow(label, dd.el), draw: () => dd.draw() };
    }

    /** An opacity's row, another going to `onInput`. A flat target has none. */
    function opacityRow(onInput: (opacity: number) => void) {
        const input = buildOpacityInput({ i18n, value: 1, onInput });
        const el = formatRow(i18n.t("command.annotationOpacity"), input.el);
        showWhile(el, !options.flat);
        return { ...input, el };
    }

    function group(rows: HTMLElement[], draw: () => void): Rows {
        const el = document.createElement("div");
        el.className = "udoc-format__rows";
        el.append(...rows);
        return { el, draw };
    }

    function solidRows(): Rows {
        const paints = () => fills.flatMap((fill) => solidOf(fill) ?? []);
        const hex = () => shared(paints().map((paint) => paint.hex));
        const color = colorRow(
            i18n.t("fill.color"),
            () => (hex() === null ? null : state.solid),
            (paint) => {
                // The color leads the gradient and the pattern too, should they be picked next.
                const [first, ...others] = state.stops;
                state = {
                    ...state,
                    solid: recolored(state.solid, paint),
                    foreground: recolored(state.foreground, paint),
                    stops: [recolored(first!, paint), ...others],
                };
                give((own) => solidFill(recolored(solidOf(own) ?? state.solid, paint)));
            },
        );
        const opacity = opacityRow((value) => {
            state = { ...state, solid: atOpacity(state.solid, value) };
            give((own) => solidFill(atOpacity(solidOf(own) ?? state.solid, value)));
        });
        return group([color.el, opacity.el], () => {
            color.draw();
            opacity.setColor(hex() ?? state.solid.hex);
            opacity.setValue(shared(paints().map((paint) => colorOpacity(paint.color))));
        });
    }

    /** A grid of tiles called `label`, one of them picked, each picking its value into `onPick`. */
    function tiles<T>(label: string, values: readonly { value: T; label: string }[], onPick: (value: T) => void) {
        const el = document.createElement("div");
        el.className = "udoc-format__tiles";
        el.setAttribute("role", "radiogroup");
        el.setAttribute("aria-label", label);
        const each = values.map(({ value, label }) => {
            const tile = document.createElement("button");
            tile.type = "button";
            tile.className = "udoc-format__tile";
            tile.setAttribute("role", "radio");
            tile.title = label;
            tile.setAttribute("aria-label", label);
            on(tile, "click", () => onPick(value));
            return { value, tile };
        });
        el.append(...each.map(({ tile }) => tile));
        const refresh = wireRadioGroup(el);
        return {
            el,
            draw(background: (value: T) => string, picked: (value: T) => boolean): void {
                for (const { value, tile } of each) {
                    tile.style.background = background(value);
                    tile.setAttribute("aria-checked", String(picked(value)));
                }
                refresh();
            },
        };
    }

    function gradientRows(): Rows {
        const typeLabel = i18n.t("fill.type");
        const types = TYPES.filter(({ value }) => !options.stretched || value === "linear" || value === "rect").map(
            ({ value, label }) => ({ value, label: i18n.t(label) }),
        );
        const type = createChoice<GradientType>(i18n, typeLabel, (picked) => {
            const fillTo = picked === "shape" ? CENTER : state.fillTo;
            change({ type: picked, fillTo, layout: untiled() });
        });
        dropdowns.push(type);

        /** Laid over its target alone: the tile it was read with was for the way it ran. */
        const untiled = () => ({ ...state.layout, tileRect: null, flip: "none" as const });

        /** The gradient running along `angle`, as a CSS image. */
        const linearImage = (angle: number): string => {
            if (state.linear.scaled) return stretchedImage(state.stops, angle, null);
            // `a:lin`'s 0° runs left to right, CSS's bottom to top.
            return `linear-gradient(${angle + 90}deg, ${rampOf(state.stops)})`;
        };
        /** The gradient spreading from the point `rect` closes on, as a CSS image: in
         *  circles out to its farthest corner, as the engine draws a point inside,
         *  else in rectangles. */
        const pathImage = (rect: PaintRelativeRect): string => {
            if (state.type !== "circle") return stretchedImage(state.stops, 0, rect);
            const [x, y] = focusOf(rect);
            return `radial-gradient(circle farthest-corner at ${x * 100}% ${y * 100}%, ${rampOf(state.stops)})`;
        };
        const directionLabel = i18n.t("fill.direction");
        const angles = tiles(
            directionLabel,
            ANGLES.map((value) => ({ value, label: `${value}°` })),
            (angle) => change({ linear: { ...state.linear, angle } }),
        );
        // A radial or rectangular gradient spreads from a point, picked in place of the angle.
        const points = tiles<PaintRelativeRect>(
            directionLabel,
            DIRECTIONS.map((direction) => ({ value: direction.fillTo, label: i18n.t(direction.label) })),
            (fillTo) => change({ fillTo, layout: untiled() }),
        );
        const directionRow = formatRow(directionLabel, angles.el, points.el);
        const angleLabel = i18n.t("fill.angle");
        const angle = createNumberField(angleLabel, { unit: "°", max: 359 }, (value) =>
            change({ linear: { ...state.linear, angle: value } }),
        );
        const angleRow = formatRow(angleLabel, angle.el);

        const add = createButton({ icon: ICON_ADD, label: i18n.t("fill.addStop") });
        // In the widest gap, in the color the gradient has there.
        on(add, "click", () => {
            const { stops } = state;
            const gap = (i: number) => stops[i + 1]!.position - stops[i]!.position;
            let at = 0;
            for (let i = 1; i < stops.length - 1; i++) if (gap(i) > gap(at)) at = i;
            const position = Math.round(stops[at]!.position + gap(at) / 2);
            selected = at + 1;
            const added = { ...colorAt(stops, position), position };
            change({ stops: [...stops.slice(0, selected), added, ...stops.slice(selected)] });
            focusStop();
        });
        const remove = createButton({ icon: ICON_REMOVE, label: i18n.t("fill.removeStop") });
        on(remove, "click", removeStop);
        const stopRow = formatRow("", add, remove);

        // The stops along a bar of the ramp, a slider each: dragged, or moved by the
        // arrow keys, and taken away by Delete.
        const bar = document.createElement("div");
        bar.className = "udoc-format__stops";
        // How far the pointer holds a stop from its center while it drags it.
        let grab = 0;
        /** The position under the pointer at `x`, unrounded, in percent. */
        const positionAt = (x: number) => {
            const { left, width } = bar.getBoundingClientRect();
            return ((x - left) / width) * 100;
        };
        const stopMarker = () => {
            const marker = document.createElement("button");
            marker.type = "button";
            marker.className = "udoc-format__stop";
            marker.setAttribute("role", "slider");
            marker.setAttribute("aria-valuemin", "0");
            marker.setAttribute("aria-valuemax", "100");
            return marker;
        };
        on(bar, "pointerdown", (e) => {
            if (e.button !== 0 || ![...bar.children].includes(e.target as Element)) return;
            e.preventDefault();
            // A number typed and not yet entered is the fill's as it was, so first.
            (document.activeElement as HTMLElement | null)?.blur();
            selected = [...bar.children].indexOf(e.target as Element);
            grab = positionAt(e.clientX) - state.stops[selected]!.position;
            bar.setPointerCapture(e.pointerId);
            draw();
            focusStop();
        });
        on(bar, "pointermove", (e) => {
            if (bar.hasPointerCapture(e.pointerId)) moveStop(Math.round(positionAt(e.clientX) - grab));
        });
        on(bar, "focusin", (e) => {
            const focused = [...bar.children].indexOf(e.target as Element);
            if (focused < 0 || focused === selected) return;
            selected = focused;
            draw();
        });
        on(bar, "keydown", (e) => {
            const step = STOP_KEYS[e.key];
            if (step !== undefined) moveStop(state.stops[selected]!.position + step);
            else if (e.key === "Delete" || e.key === "Backspace") removeStop();
            else return;
            e.preventDefault();
        });

        const focusStop = (): void => (bar.children[selected] as HTMLElement).focus();

        /** Take the selected stop away, unless the gradient needs it. */
        function removeStop(): void {
            if (state.stops.length <= MIN_STOPS) return;
            const stops = state.stops.filter((_, index) => index !== selected);
            selected = Math.min(selected, stops.length - 1);
            change({ stops });
            focusStop();
        }

        /** Move the selected stop to `to`: past another, it takes its place in the order, and its number. */
        function moveStop(to: number): void {
            const position = Math.min(100, Math.max(0, to));
            if (position === state.stops[selected]!.position) return;
            const moved = { ...state.stops[selected]!, position };
            const stops = replaced(moved).sort((a, b) => a.position - b.position);
            selected = stops.indexOf(moved);
            change({ stops });
        }

        /** The stops with `stop` as the selected one. */
        function replaced(stop: Stop): Stop[] {
            return state.stops.map((each, index) => (index === selected ? stop : each));
        }

        const changeStop = (changed: (stop: Stop) => Stop): void =>
            change({ stops: replaced(changed(state.stops[selected]!)) });
        const color = colorRow(
            i18n.t("fill.color"),
            () => state.stops[selected] ?? null,
            (paint) => changeStop((stop) => recolored(stop, paint)),
        );
        const opacity = opacityRow((value) => changeStop((stop) => atOpacity(stop, value)));
        const positionLabel = i18n.t("fill.position");
        const position = createNumberField(positionLabel, { unit: "%", max: 100 }, moveStop);

        const rotate = createCheck(i18n.t("fill.rotateWithShape"), (rotateWithShape) =>
            change({ layout: { ...state.layout, rotateWithShape } }),
        );
        showWhile(rotate.el, options.rotates ?? false);

        const rows = [
            formatRow(typeLabel, type.el),
            directionRow,
            angleRow,
            rotate.el,
            stopRow,
            bar,
            color.el,
            opacity.el,
            formatRow(positionLabel, position.el),
        ];
        return group(rows, () => {
            const { stops, linear } = state;
            const isLinear = state.type === "linear";
            type.show(types, state.type);
            showWhile(directionRow, state.type !== "shape");
            showWhile(angles.el, isLinear);
            showWhile(points.el, !isLinear);
            showWhile(angleRow, isLinear);
            angle.show(linear.angle);
            const from = state.fillTo ?? CENTER;
            if (isLinear)
                angles.draw(
                    (each) => `${linearImage(each)}, ${CHECKS}`,
                    (each) => each === linear.angle,
                );
            else
                points.draw(
                    (rect) => `${pathImage(rect)}, ${CHECKS}`,
                    (rect) => (["left", "top", "right", "bottom"] as const).every((side) => rect[side] === from[side]),
                );
            rotate.show(state.layout.rotateWithShape ?? true);

            const focused = bar.contains(document.activeElement);
            while (bar.children.length < stops.length) bar.append(stopMarker());
            while (bar.children.length > stops.length) bar.lastElementChild!.remove();
            bar.style.background = `linear-gradient(90deg, ${rampOf(stops)}), ${CHECKS}`;
            stops.forEach((stop, index) => {
                const marker = bar.children[index] as HTMLElement;
                const at = String(Math.round(stop.position * 10) / 10);
                marker.style.left = `${stop.position}%`;
                marker.style.setProperty("--swatch-color", stop.hex);
                marker.classList.toggle("udoc-format__stop--selected", index === selected);
                marker.title = i18n.t("fill.stop", { index: index + 1 });
                marker.setAttribute("aria-label", marker.title);
                marker.setAttribute("aria-valuenow", at);
                marker.setAttribute("aria-valuetext", `${at}%`);
            });
            // The focus goes with the stop past another.
            if (focused) focusStop();

            const stop = stops[selected]!;
            stopRow.firstElementChild!.textContent = i18n.t("fill.stop", { index: selected + 1 });
            remove.disabled = stops.length <= MIN_STOPS;
            add.disabled = stops.length >= MAX_STOPS;
            color.draw();
            opacity.setColor(stop.hex);
            opacity.setValue(colorOpacity(stop.color));
            position.show(stop.position);
        });
    }

    function patternRows(): Rows {
        const gallery = tiles(
            i18n.t("fill.pattern"),
            (options.patterns ?? GALLERY).map((value, index) => ({
                value,
                label: i18n.t("fill.patternPreset", { index: index + 1 }),
            })),
            (preset) => change({ preset }),
        );
        gallery.el.classList.add("udoc-format__tiles--patterns");
        const foreground = colorRow(
            i18n.t("fill.foreground"),
            () => state.foreground,
            (paint) => change({ foreground: paint }),
        );
        const background = colorRow(
            i18n.t("fill.background"),
            () => state.background,
            (paint) => change({ background: paint }),
        );
        return group([gallery.el, foreground.el, background.el], () => {
            gallery.draw(
                (each) => `${hatchImage(each, state.foreground.hex, state.background.hex)} 0 0 / 8px 8px`,
                (each) => each === state.preset,
            );
            foreground.draw();
            background.draw();
        });
    }

    /** Fill with the picture in `file`: as the one before it was laid out and
     *  see-through, less its crop and its other effects. */
    async function choosePicture(file: File): Promise<void> {
        const of = target;
        const id = await config.stage(file);
        if (of !== target) return;
        const { mode, rotateWithShape } = state.picture ?? stretchedPicture("");
        const picture = { ...stretchedPicture(id), mode, rotateWithShape };
        const opacity = state.picture ? pictureOpacity(state.picture) : 1;
        change({ kind: "picture", picture: pictureWithOpacity(picture, opacity) });
    }

    function pictureRows(): Rows {
        const choose = createButton({
            text: i18n.t("fill.choosePicture"),
            label: i18n.t("fill.choosePicture"),
            className: "udoc-format__button",
        });
        on(choose, "click", () => {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = "image/*";
            on(input, "change", () => {
                const file = input.files?.[0];
                if (file) void choosePicture(file);
            });
            input.click();
        });
        showWhile(choose, options.kinds.includes("picture"));

        const changePicture = (changed: (picture: PaintBlipFill) => PaintBlipFill): void => {
            if (state.picture) change({ picture: changed(state.picture) });
        };
        const opacity = opacityRow((value) => changePicture((picture) => pictureWithOpacity(picture, value)));
        const tileOf = () => (state.picture && "tile" in state.picture.mode ? state.picture.mode.tile : null);
        const layoutLabel = i18n.t("fill.layout");
        const modes = createSegmentButton(
            [
                { value: false, label: i18n.t("fill.stretch") },
                { value: true, label: i18n.t("fill.tile") },
            ],
            {
                label: layoutLabel,
                onSelect: (tiled) => {
                    if (tiled === (tileOf() !== null)) return;
                    const mode = tiled ? { tile: TILE } : stretchedPicture("").mode;
                    changePicture((picture) => ({ ...picture, mode }));
                },
            },
        );
        const scaleLabel = i18n.t("fill.scale");
        const scale = createNumberField(scaleLabel, { unit: "%", min: MIN_SCALE, max: MAX_SCALE }, (percent) => {
            const tile = { ...(tileOf() ?? TILE), scaleX: percent / 100, scaleY: percent / 100 };
            changePicture((picture) => ({ ...picture, mode: { tile } }));
        });
        const scaleRow = formatRow(scaleLabel, scale.el);
        const rotate = createCheck(i18n.t("fill.rotateWithShape"), (rotateWithShape) =>
            changePicture((picture) => ({ ...picture, rotateWithShape })),
        );
        const chosen = [opacity.el, formatRow(layoutLabel, modes.el), scaleRow, rotate.el];
        return group([choose, ...chosen], () => {
            const { picture } = state;
            for (const row of chosen) showWhile(row, picture !== null);
            if (!picture) return;
            const tile = tileOf();
            opacity.setValue(pictureOpacity(picture));
            modes.select(tile !== null);
            showWhile(scaleRow, tile !== null);
            scale.show(tile && tile.scaleX * 100);
            showWhile(rotate.el, options.rotates ?? false);
            rotate.show(picture.rotateWithShape ?? true);
        });
    }

    const rows: Partial<Record<FillKind, Rows>> = {
        solid: solidRows(),
        gradient: gradientRows(),
        pattern: patternRows(),
        picture: pictureRows(),
    };

    const choice = createChoice<FillKind>(i18n, config.label, (picked) => {
        change({ kind: picked });
        section.expand(true);
        config.onToggle(true);
    });
    dropdowns.push(choice);
    const section = createSection(config.label, {
        beside: choice.el,
        rows: [...Object.values(rows).map(({ el }) => el), ...(config.more ?? [])],
        onToggle: config.onToggle,
    });

    /** Bring the section up to the fills as they stand. */
    function draw(): void {
        const offered = KINDS.filter(({ value }) => options.kinds.includes(value) || value === kind);
        choice.show(
            offered.map(({ value, label }) => ({ value, label: i18n.t(label) })),
            kind,
        );
        section.setEmpty(kind === null || kind === "none");
        for (const [each, { el, draw }] of Object.entries(rows)) {
            showWhile(el, each === kind);
            if (each === kind) draw();
        }
    }

    return {
        ...section,
        show(next, fresh) {
            const says = JSON.stringify(next);
            if (!fresh && says === said) return;
            said = says;
            fills = next;
            const first = next[0] ?? null;
            const read = sharedKind(next);
            if (fresh) {
                target++;
                selected = 0;
                state = seedFill(first, theme(), options);
            } else if (first && read) state = { ...state, ...stateOf(first) };
            kind = read;
            selected = Math.min(selected, state.stops.length - 1);
            draw();
        },
        destroy() {
            for (const dd of dropdowns) dd.destroy();
        },
    };
}
