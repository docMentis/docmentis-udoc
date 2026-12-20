// The guide bands — a spreadsheet's row/column headers, a schedule's column
// titles over its table and timescale over its Gantt, or a band an extension
// draws (edit mode's measurement ruler) — drawn on three main-thread 2D
// canvases (corner, top, left) laid out by CSS grid around the content pane. The engine projects the
// chrome each painted frame as a resolved render list in CSS px (origin at the
// content pane's top-left), so a redraw per frame keeps the bands tracking
// scroll and zoom with zero coordinate math here. Colors follow the host theme.
//
// Reservation and content are separate concerns. `layout` reserves the band
// strips (the grid tracks) from host-static state — the doc type and the
// extension's band — with no dependence on a painted frame, so the strips exist before
// the first paint and the content pane is measured at its final size once (not
// full-size, then re-measured when the first guide lands). `render` then paints
// the per-frame projection into the already-reserved strips; a cleared strip
// falls back to its CSS band background until its content arrives.
//
// An extension's band places its own controls — the ruler's margin edges and
// indent markers — as elements in a layer over each strip, which keeps them
// across frames, so a drag on one outlives the repaints under it. The header's
// own presses are the canvas's (Canvas' band handlers), hit-tested here.

import type {
    ColumnsGuide,
    Guide,
    HeaderBands,
    HeaderCell,
    HeaderGuide,
    RgbColor,
    TimescaleGuide,
} from "../../geometry.js";
import type { I18n, MessageKey } from "../i18n/index.js";
import type { SelectionExtent } from "./SelectionLayer.js";

/** A layer an extension's band places elements in — see {@link BandCanvas.layer}. */
export type BandLayer = "top" | "left" | "pane";

/** One band strip, sized and filled, with a context that draws in CSS px. */
export interface BandStrip {
    readonly ctx: CanvasRenderingContext2D;
    readonly w: number;
    readonly h: number;
}

/** What a {@link GuideBand} paints with: the strips, and the bands' colors. */
export interface BandCanvas {
    /** The strip `which`, sized and filled with the band color — null when it
     *  collapsed to nothing. */
    prepare(which: "top" | "left" | "corner"): BandStrip | null;
    /** The layer over the strip `which`, for the band's own controls — or with
     *  `"pane"`, over the content pane, for what they draw across it (a drag's
     *  guide line), its x the top strip's and its y the left one's. Laid out in
     *  CSS px and clipped to its strip or pane, kept across frames, emptied
     *  when another band is reserved. It takes no press itself; its children
     *  may. */
    layer(which: BandLayer): HTMLElement;
    readonly colors: BandColors;
    /** How far the top band's marks ride the content canvas mid-resize, in CSS
     *  px — see {@link GuideBands.setContentShift}. */
    readonly shiftX: number;
    /** How far the left band's marks ride it, likewise. */
    readonly shiftY: number;
    /** CSS px per document point — the zoom the frame was painted at, which
     *  lays out what a ruler measures in points. */
    readonly scale: number;
    /** The region the local selection covers on screen, in the strips' CSS px
     *  — `x0..x1` its span along the top band, `y0..y1` along the left — or
     *  null with nothing selected there. */
    readonly extent: SelectionExtent | null;
}

/**
 * A band an extension draws around the content pane — edit mode's ruler —
 * reserved while the extension says it is shown, and painted from the engine's
 * per-frame guide projection.
 */
export interface GuideBand {
    /** The strip's thickness, top and left alike, in CSS px. */
    readonly thickness: number;
    /** Paint this frame's `guide` into the strips. */
    draw(guide: Guide, canvas: BandCanvas): void;
}

/** The band reserved — a spreadsheet's row/column headers, a schedule's
 *  column titles (`"columns"`) or timescale (`"timescale"`), an extension's
 *  band, or `null` for none. Host-static; see {@link GuideBands.layout}. */
export type BandKind = "header" | "columns" | "timescale" | GuideBand | null;

/** Header band thickness in CSS px — the strips the grid reserves. */
const HEADER_TOP = 20;
const HEADER_LEFT = 44;

/** A schedule's band thickness in CSS px: two timescale tiers, and the
 *  column titles beside them as tall, so a row stands at one height in both
 *  panes — as tall as a side panel's header, so its line meets theirs. */
const SCHEDULE_TOP = 40;

/** What a schedule's bands write, in the UI's language. */
export interface ScheduleText {
    /** The language tag dates are written in. */
    readonly locale: string;
    /** The title of `column`: the one the document gives it, a custom
     *  field's name, else its field's in {@link COLUMN_TITLES}. */
    columnTitle(column: TitledColumn): string;
    /** A quarter of a year, `1` to `4`, as a timescale cell names it. */
    quarter(quarter: number): string;
    /** An ISO 8601 week of a year, `1` to `53`, as a timescale cell names it. */
    week(week: number): string;
    /** `week`, as {@link week} writes it, with the days it runs from `start`
     *  to `end`, as an upper tier's cell names it. */
    weekDates(week: string, start: string, end: string): string;
}

/** A schedule's table column: the field it shows, and the title the
 *  document gives it, which only a custom field's column has. */
export interface TitledColumn {
    readonly field: string;
    readonly title?: string | null | undefined;
}

/** The message titling each of a schedule's columns, by the field it shows —
 *  its band's titles, the View tab's Columns and the Details panel's. */
export const COLUMN_TITLES: Readonly<Record<string, MessageKey>> = {
    id: "schedule.columnId",
    name: "schedule.columnName",
    duration: "schedule.columnDuration",
    start: "schedule.columnStart",
    finish: "schedule.columnFinish",
    percentComplete: "schedule.columnPercentComplete",
    predecessors: "schedule.columnPredecessors",
    successors: "schedule.columnSuccessors",
    resourceNames: "schedule.columnResourceNames",
    work: "schedule.columnWork",
    actualWork: "schedule.columnActualWork",
    remainingWork: "schedule.columnRemainingWork",
    cost: "schedule.columnCost",
    actualCost: "schedule.columnActualCost",
    remainingCost: "schedule.columnRemainingCost",
    totalFloat: "schedule.columnTotalFloat",
    freeFloat: "schedule.columnFreeFloat",
    critical: "schedule.columnCritical",
    status: "schedule.columnStatus",
    actualStart: "schedule.columnActualStart",
    actualFinish: "schedule.columnActualFinish",
    baselineStart: "schedule.columnBaselineStart",
    baselineFinish: "schedule.columnBaselineFinish",
    baselineDuration: "schedule.columnBaselineDuration",
    constraint: "schedule.columnConstraint",
    deadline: "schedule.columnDeadline",
    calendar: "schedule.columnCalendar",
    notes: "schedule.columnNotes",
    type: "schedule.columnType",
    unitOfMeasure: "schedule.columnUnitOfMeasure",
    initials: "schedule.columnInitials",
    group: "schedule.columnGroup",
    primaryRole: "schedule.columnPrimaryRole",
    maxUnits: "schedule.columnMaxUnits",
    standardRate: "schedule.columnStandardRate",
    overtimeRate: "schedule.columnOvertimeRate",
    costPerUse: "schedule.columnCostPerUse",
    accrual: "schedule.columnAccrual",
    code: "schedule.columnCode",
};

/** A schedule's band text in `i18n`'s language. A column of a field it has
 *  no title for, and the document gives none, is titled by the field. */
export function scheduleText(i18n: I18n): ScheduleText {
    return {
        locale: i18n.locale,
        columnTitle: ({ field, title }) => {
            if (title) return title;
            const key = COLUMN_TITLES[field];
            return key ? i18n.t(key) : field;
        },
        quarter: (quarter) => i18n.t("schedule.quarter", { quarter }),
        week: (week) => i18n.t("schedule.week", { week }),
        weekDates: (week, start, end) => i18n.t("schedule.weekDates", { week, start, end }),
    };
}

/** A screen-fixed UI font for the labels — not the document's fonts. */
const UI_FONT = `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;

export interface BandColors {
    band: string;
    text: string;
    /** The fill behind a selected column's / row's header (spreadsheet only). */
    highlight: string;
    /** Every structural line the band draws — the ruler's ticks and framing edge,
     *  and the spreadsheet header's cell grid and outer border. Soft by design. */
    grid: string;
    /** The ruler's active span, a step lighter than `band`: the selection's,
     *  and a text frame's text area. */
    range: string;
    /** A text frame's margins on the ruler, a step darker than `band`. */
    margin: string;
}

/** The bands' colors as the theme resolves them — see {@link BandColors}. */
export type BandPalette = Record<keyof BandColors, RgbColor>;

const DEFAULT_COLORS: BandColors = {
    band: "#f1f2f4",
    text: "#404040",
    highlight: "#c9ddf7",
    grid: "#d4d6da",
    range: "#ffffff",
    margin: "#e6e6e6",
};

export class GuideBands {
    readonly #root: HTMLElement;
    readonly #corner: HTMLCanvasElement;
    readonly #top: HTMLCanvasElement;
    readonly #left: HTMLCanvasElement;
    /** The layers over the top and left strips and the content pane — see
     *  {@link BandCanvas.layer}. */
    readonly #layers: Readonly<Record<BandLayer, HTMLElement>>;
    #colors: BandColors = DEFAULT_COLORS;
    /** The reserved band layout (host-static) — drives the grid tracks. */
    #kind: BandKind = null;
    /** The latest per-frame projection painted into the reserved bands. */
    #guide: Guide | null = null;
    /** What a schedule's bands write; `null` where none is drawn. */
    readonly #text: ScheduleText | null;
    /** Redraws a band whose box resizes — see the constructor. */
    readonly #resizeObserver: ResizeObserver;
    /** The selected column / row header runs to tint (spreadsheet only), or
     *  `null` for no cell selection. Updated on a selection change, not per
     *  frame; combined with the per-frame {@link #guide} tracks in {@link #draw}. */
    #selection: HeaderBands | null = null;
    /** The region the local selection covers on screen, for an extension's band
     *  to mark (the ruler's span), or `null` for none. Re-projected each frame
     *  in {@link render}, and between frames by {@link setExtent}. */
    #extent: SelectionExtent | null = null;
    /** CSS px per document point the latest frame painted at — see
     *  {@link BandCanvas.scale}. */
    #scale = 1;
    /** Horizontal shift (CSS px) applied to the top band's marks while a resize
     *  is in flight — see {@link setContentShift}. `0` when settled. */
    #shiftX = 0;
    /** The vertical shift applied to the left band's marks, likewise. */
    #shiftY = 0;

    constructor(
        root: HTMLElement,
        corner: HTMLCanvasElement,
        top: HTMLCanvasElement,
        left: HTMLCanvasElement,
        layers: Readonly<Record<BandLayer, HTMLElement>>,
        text: ScheduleText | null = null,
    ) {
        this.#root = root;
        this.#corner = corner;
        this.#top = top;
        this.#left = left;
        this.#layers = layers;
        this.#text = text;
        // A band whose box resizes — a splitter or a panel moving — is drawn
        // again at once from the last guide, before the browser paints, so it
        // never stretches its old pixels across the new box while the frame at
        // the new size is on its way.
        this.#resizeObserver = new ResizeObserver(() => this.#draw());
        this.#resizeObserver.observe(top);
        this.#resizeObserver.observe(left);
    }

    /** Stop following the bands' size. */
    destroy(): void {
        this.#resizeObserver.disconnect();
    }

    /** Recolor the bands to the host theme's `palette` and redraw. */
    setColors(palette: BandPalette): void {
        this.#colors = {
            band: css(palette.band),
            text: css(palette.text),
            highlight: css(palette.highlight),
            grid: css(palette.grid),
            range: css(palette.range),
            margin: css(palette.margin),
        };
        this.#draw();
    }

    /**
     * Adopt the selected column / row header runs to tint (or `null` to clear),
     * and redraw. Driven by the selection stream, not the per-frame guide — a
     * cell selection changes no pixels the engine paints, so the band only learns
     * of it here — while scroll / zoom keeps riding {@link render}. Both meet in
     * {@link #draw}: the runs are matched against whichever guide tracks were last
     * painted.
     */
    setSelection(selection: HeaderBands | null): void {
        this.#selection = selection;
        this.#draw();
    }

    /**
     * Adopt the region the local selection covers on screen (or `null` for
     * none), and redraw an extension's band when it moved. Driven between
     * frames — a select, a drag's live preview — which repaint no engine pixels;
     * a painted frame hands its own to {@link render}. The header band doesn't
     * mark it, so it draws nothing new for it.
     */
    setExtent(extent: SelectionExtent | null): void {
        if (sameExtent(extent, this.#extent)) return;
        this.#extent = extent;
        if (typeof this.#kind === "object" && this.#kind !== null) this.#draw();
    }

    /**
     * Reserve (or clear, when `null`) the band strips for `kind`. This is the
     * host-static half — the grid tracks — resolved from the doc type and the
     * extension's band, with no dependence on a painted frame. Set it up front
     * (before the first measure) so the content pane is sized once; a later
     * change (a band toggled, a new document) re-reserves and the viewport
     * follows. Painting the strips' content is {@link render}.
     */
    layout(kind: BandKind): void {
        if (kind === this.#kind) return;
        this.#kind = kind;
        // The controls belong to the band that placed them.
        for (const layer of Object.values(this.#layers)) layer.replaceChildren();
        this.#draw();
    }

    /** The band reserved now — what the last {@link layout} laid out. */
    get kind(): BandKind {
        return this.#kind;
    }

    /**
     * Paint the per-frame `guide` projection into the already-reserved bands
     * (see {@link layout}), with the selection's `extent` projected against the
     * same frame and the `scale` (CSS px per point) it was painted at. A
     * payload that doesn't match the reserved kind — or a `null`, during a
     * transient with no current page — leaves the reserved strip cleared (its
     * CSS band background shows) rather than collapsing it, so the content pane
     * never jumps between frames.
     */
    render(guide: Guide | null, extent: SelectionExtent | null, scale: number): void {
        this.#guide = guide;
        this.#extent = extent;
        this.#scale = scale;
        this.#draw();
    }

    /**
     * Slide the top band's marks (the column ruler / headers) by `shiftX` CSS px,
     * and the left band's (the row ruler / headers) by `shiftY`, to ride the
     * content canvas while a resize is in flight — the band's twin of the content
     * canvas's maintain-size-and-shift (Canvas' `applyCanvasTransform`). The
     * content canvas keeps its pre-resize backing and shifts to stay centred as
     * the host animates, while the worker repaint — and so the next {@link render}
     * — is debounced; without matching the shift here the ticks would sit frozen
     * while the page slides beneath them, detaching ("stretching") the ruler from
     * the page until the resize settles. Only the marks shift, not the band's own
     * background / frame. Driven each resize frame from the same
     * `applyCanvasTransform`, and reset to `0` once the size settles.
     */
    setContentShift(shiftX: number, shiftY: number): void {
        // Settled (or sub-pixel) — no drift.
        const x = Math.abs(shiftX) < 0.5 ? 0 : shiftX;
        const y = Math.abs(shiftY) < 0.5 ? 0 : shiftY;
        if (x === this.#shiftX && y === this.#shiftY) return;
        this.#shiftX = x;
        this.#shiftY = y;
        this.#draw();
    }

    /**
     * The column-header track whose **right edge** (the boundary a resize drags)
     * sits within `tol` CSS px of band-local `x`, or `null` when the last guide
     * isn't a header or none is near. `x` is content-pane-relative — the same
     * space {@link HeaderCell.start}/`end` and Canvas's `bandPoint` speak.
     * `index` is the column left of the boundary (the one a drag resizes),
     * `start` its near edge and `pos` the boundary (its far edge), both CSS x —
     * so the host places the col-resize cursor, the drag guide, and reads the
     * new width as `pointer − start`. On a schedule's `columns` guide `index`
     * counts the columns it shows, and `field` names the one a drag resizes.
     * Read-only.
     */
    columnBoundaryAt(x: number, tol: number): Boundary | null {
        const guide = this.#guide;
        if (guide?.type === "header") return boundaryAt(guide.columns, x, tol);
        if (guide?.type !== "columns") return null;
        const shown = guide.columns.map((column, index) => ({ ...column, index }));
        const column = nearestEnd(shown, x, tol);
        return (
            column && {
                index: column.index,
                start: column.start,
                pos: column.end,
                field: column.field,
                title: column.title,
            }
        );
    }

    /** How wide a schedule's table column must be for its title to show
     *  whole, CSS px, with the title's insets: the least a column fitted to
     *  its text takes. 0 until the band can write titles. */
    columnTitleWidth(column: TitledColumn): number {
        const ctx = this.#top.getContext("2d");
        if (!ctx || !this.#text) return 0;
        ctx.save();
        ctx.font = `${labelSize(HEADER_TOP)}px ${UI_FONT}`;
        const width = ctx.measureText(this.#text.columnTitle(column)).width;
        ctx.restore();
        return Math.ceil(width) + LABEL_INSET * 2;
    }

    /**
     * The row-header track whose **bottom edge** sits within `tol` CSS px of
     * band-local `y` — the row-axis mirror of {@link columnBoundaryAt}.
     */
    rowBoundaryAt(y: number, tol: number): Boundary | null {
        const guide = this.#guide;
        if (guide?.type !== "header") return null;
        return boundaryAt(guide.rows, y, tol);
    }

    /** The column-header track under band-local `x`, by its 0-based index, or
     *  `null` when the last guide isn't a header or none is there. */
    columnAt(x: number): number | null {
        const guide = this.#guide;
        if (guide?.type !== "header") return null;
        return trackAt(guide.columns, x);
    }

    /** The row-header track under band-local `y` — the row-axis mirror of
     *  {@link columnAt}. */
    rowAt(y: number): number | null {
        const guide = this.#guide;
        if (guide?.type !== "header") return null;
        return trackAt(guide.rows, y);
    }

    #draw(): void {
        const kind = this.#kind;
        // Reserve the strips via the grid tracks; setting them lays the band
        // canvases out at their content-aligned sizes before we read their box.
        // Idempotent per frame — the same value doesn't resize, so re-painting
        // never re-measures the viewport.
        const extension = typeof kind === "object" ? kind : null;
        const top =
            kind === "header"
                ? HEADER_TOP
                : kind === "columns" || kind === "timescale"
                  ? SCHEDULE_TOP
                  : (extension?.thickness ?? 0);
        const left = kind === "header" ? HEADER_LEFT : (extension?.thickness ?? 0);
        this.#root.style.setProperty("--udoc-band-top", `${top}px`);
        this.#root.style.setProperty("--udoc-band-left", `${left}px`);
        clear(this.#corner);
        clear(this.#top);
        clear(this.#left);
        // An extension band's controls show over what it painted, and with it
        // stand down until a guide lands.
        const guide = this.#guide;
        const controls = extension !== null && guide !== null;
        for (const layer of Object.values(this.#layers)) layer.style.display = controls ? "" : "none";
        if (kind === null) return;
        // Paint only a payload that matches the reserved band; otherwise the
        // strip stays cleared to its CSS background until its content lands.
        if (kind === "header") {
            if (guide?.type === "header") this.#drawHeader(guide);
        } else if (kind === "columns") {
            if (guide?.type === "columns") this.#drawColumns(guide);
        } else if (kind === "timescale") {
            if (guide?.type === "timescale") this.#drawTimescale(guide);
        } else if (guide) {
            kind.draw(guide, {
                prepare: (which) =>
                    this.#prepare(which === "top" ? this.#top : which === "left" ? this.#left : this.#corner),
                layer: (which) => this.#layers[which],
                colors: this.#colors,
                shiftX: this.#shiftX,
                shiftY: this.#shiftY,
                scale: this.#scale,
                extent: this.#extent,
            });
        }
    }

    /**
     * Size a band canvas's backing store to its laid-out CSS box × dpr, fill it
     * with the band color, and return a context transformed to draw in CSS px —
     * or `null` when the band collapsed to nothing.
     */
    #prepare(canvas: HTMLCanvasElement): BandStrip | null {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w <= 0 || h <= 0) return null;
        const dpr = globalThis.devicePixelRatio || 1;
        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        // Pin drawing to the physical device-pixel grid — the same sub-pixel snap
        // the content canvas applies (Canvas' applyCanvasTransform) — so a divider
        // lands on the exact physical column the gridline painted on, at any dpr
        // or fractional layout offset. `0` at integer dpr with integer layout.
        const rect = canvas.getBoundingClientRect();
        const sx = Math.round(rect.left * dpr) - rect.left * dpr;
        const sy = Math.round(rect.top * dpr) - rect.top * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, sx, sy);
        ctx.fillStyle = this.#colors.band;
        // Overfill by a pixel so the sub-pixel shift leaves no uncovered sliver
        // (the canvas's CSS band background would show there anyway).
        ctx.fillRect(-1, -1, w + 2, h + 2);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        return { ctx, w, h };
    }

    /**
     * Draw a schedule table's column titles across the top strip: a divider
     * at each column's edges, its title centred in it where it fits, and the
     * band's bottom border, as the spreadsheet header's.
     */
    #drawColumns(guide: ColumnsGuide): void {
        const top = this.#prepare(this.#top);
        if (!top || !this.#text) return;
        const { ctx, w, h } = top;
        ctx.save();
        ctx.translate(this.#shiftX, 0);
        ctx.font = `${labelSize(HEADER_TOP)}px ${UI_FONT}`;
        for (const column of guide.columns) {
            stroke(ctx, this.#colors.grid, column.start, 0, column.start, h);
            stroke(ctx, this.#colors.grid, column.end, 0, column.end, h);
            const title = fitted(ctx, this.#text.columnTitle(column), column.end - column.start - LABEL_INSET * 2);
            if (title) {
                ctx.fillStyle = this.#colors.text;
                ctx.fillText(title, (column.start + column.end) / 2, h / 2);
            }
        }
        ctx.restore();
        stroke(ctx, this.#colors.grid, 0, h - 0.5, w, h - 0.5);
    }

    /**
     * Draw a schedule Gantt's timescale across the top strip: its tiers, upper
     * first, each an equal share of the strip; a divider at each cell's start,
     * its label centred in the part of it that shows; a line between the tiers
     * and the band's bottom border. A tier writes its cells one way, the
     * longest that fits each whole cell it shows, so a Friday isn't spelled
     * out beside an initial for a Monday; a cell the pane's edge cuts may be
     * written shorter.
     */
    #drawTimescale(guide: TimescaleGuide): void {
        const top = this.#prepare(this.#top);
        if (!top || !this.#text) return;
        const { ctx, w, h } = top;
        const tiers = guide.tiers;
        const tierH = tiers.length > 0 ? h / tiers.length : h;
        ctx.save();
        ctx.translate(this.#shiftX, 0);
        ctx.font = `${labelSize(HEADER_TOP)}px ${UI_FONT}`;
        const text = this.#text;
        tiers.forEach((cells, tier) => {
            const y0 = tier * tierH;
            const upper = tier === 0 && tiers.length > 1;
            const labels = cells.map((cell) => timescaleLabels(cell, upper, text));
            const fits = (label: string | undefined, room: number) =>
                label !== undefined && ctx.measureText(label).width <= room;
            // The longest way every whole cell shown fits — or every cell, when
            // the edges cut them all.
            const whole = cells.map((cell) => cell.start >= 0 && cell.end <= w);
            const judged = whole.some(Boolean) ? whole : whole.map(() => true);
            const ways = Math.max(0, ...labels.map((written) => written.length));
            let way = 0;
            while (
                way < ways &&
                !cells.every((cell, i) => !judged[i] || fits(labels[i]![way], cell.end - cell.start - LABEL_INSET * 2))
            ) {
                way++;
            }
            cells.forEach((cell, i) => {
                stroke(ctx, this.#colors.grid, cell.start, y0, cell.start, y0 + tierH);
                // Centred in what shows of it: a cell cut by the pane's edge
                // keeps its label in view.
                const left = Math.max(cell.start, 0);
                const right = Math.min(cell.end, w);
                const room = right - left - LABEL_INSET * 2;
                const label = labels[i]!.slice(way).find((candidate) => fits(candidate, room));
                if (label === undefined) return;
                ctx.fillStyle = this.#colors.text;
                ctx.fillText(label, (left + right) / 2, y0 + tierH / 2);
            });
            if (tier > 0) stroke(ctx, this.#colors.grid, 0, y0 + 0.5, w, y0 + 0.5);
        });
        ctx.restore();
        stroke(ctx, this.#colors.grid, 0, h - 0.5, w, h - 0.5);
    }

    /**
     * Fill the header's corner box and carry the frame across it — its bottom and
     * right edges continue the column header's bottom border and the row header's
     * right border to their junction. Without it the two stop at the corner's near
     * sides, leaving an open notch. Both edges are colinear with the bands' (the
     * corner shares their thickness), so this fills in the missing corner-width
     * segment; the corner reads as the header grid's own top-left cell.
     */
    #drawHeaderCorner(): void {
        const corner = this.#prepare(this.#corner);
        if (!corner) return;
        const { ctx, w, h } = corner;
        stroke(ctx, this.#colors.grid, 0, h - 0.5, w, h - 0.5);
        stroke(ctx, this.#colors.grid, w - 0.5, 0, w - 0.5, h);
    }

    #drawHeader(guide: HeaderGuide): void {
        this.#drawHeaderCorner();
        const sel = this.#selection;
        const top = this.#prepare(this.#top);
        if (top) {
            const { ctx, w, h } = top;
            // Shift the column tracks (not the band chrome) to ride the content
            // canvas mid-resize; `0` when settled. See setContentShift.
            ctx.save();
            ctx.translate(this.#shiftX, 0);
            // Tint the selected columns' headers behind the separators and labels
            // (a cell block, or a whole-column run). Matched by track index against
            // the same cells drawn below, so the fill lands exactly on them.
            if (sel) {
                ctx.fillStyle = this.#colors.highlight;
                for (const c of guide.columns) {
                    if (c.index >= sel.columnStart && c.index <= sel.columnEnd) {
                        ctx.fillRect(c.start, 0, c.end - c.start, h);
                    }
                }
            }
            const size = labelSize(h);
            ctx.font = `${size}px ${UI_FONT}`;
            for (const c of guide.columns) {
                // Draw at the exact projected edge (the engine's snapped scroll
                // grid did the pixel alignment); re-rounding here would drift it
                // off the gridline the content canvas painted at the same x. The
                // separators are the header's own cell grid — the soft `grid`,
                // shared with the band's outer border and the ruler's ticks.
                stroke(ctx, this.#colors.grid, c.start, 0, c.start, h);
                if (c.end - c.start >= size * 0.8) {
                    ctx.fillStyle = this.#colors.text;
                    ctx.fillText(c.label, (c.start + c.end) / 2, h / 2);
                }
            }
            ctx.restore();
            // The band's bottom border, framing the header off the cells below.
            // Drawn unshifted — it's band chrome that spans the full strip, not a
            // track — and on the same soft `grid` as the separators.
            stroke(ctx, this.#colors.grid, 0, h - 0.5, w, h - 0.5);
        }
        const left = this.#prepare(this.#left);
        if (left) {
            const { ctx, w, h } = left;
            // The row tracks ride the canvas as the columns do.
            ctx.save();
            ctx.translate(0, this.#shiftY);
            if (sel) {
                ctx.fillStyle = this.#colors.highlight;
                for (const r of guide.rows) {
                    if (r.index >= sel.rowStart && r.index <= sel.rowEnd) {
                        ctx.fillRect(0, r.start, w, r.end - r.start);
                    }
                }
            }
            const size = labelSize(HEADER_TOP);
            ctx.font = `${size}px ${UI_FONT}`;
            for (const r of guide.rows) {
                stroke(ctx, this.#colors.grid, 0, r.start, w, r.start);
                if (r.end - r.start >= size * 0.9) {
                    ctx.fillStyle = this.#colors.text;
                    ctx.fillText(r.label, w / 2, (r.start + r.end) / 2);
                }
            }
            ctx.restore();
            stroke(ctx, this.#colors.grid, w - 0.5, 0, w - 0.5, h);
        }
    }
}

/** The ways a timescale cell of each unit is written, longest first, in its
 *  upper tier and in its lower: the first that fits the cell is drawn. A
 *  quarter is written by the {@link ScheduleText}, the rest by `Intl`. */
const TIMESCALE_FORMATS: Readonly<
    Record<TimescaleCell["unit"], { upper: Intl.DateTimeFormatOptions[]; lower: Intl.DateTimeFormatOptions[] }>
> = {
    year: { upper: [{ year: "numeric" }, { year: "2-digit" }], lower: [{ year: "numeric" }, { year: "2-digit" }] },
    quarter: { upper: [{ year: "numeric" }], lower: [] },
    month: {
        upper: [{ month: "long", year: "numeric" }, { month: "short", year: "numeric" }, { month: "short" }],
        lower: [{ month: "short" }, { month: "narrow" }],
    },
    // A week is named by its number: see timescaleLabels.
    week: { upper: [], lower: [] },
    day: {
        upper: [{ weekday: "short", day: "numeric", month: "short" }, { day: "numeric" }],
        lower: [{ weekday: "short", day: "numeric" }, { weekday: "short" }, { weekday: "narrow" }],
    },
    hour: {
        upper: [{ hour: "numeric" }],
        lower: [{ hour: "numeric" }, { hour: "numeric", hourCycle: "h23" }],
    },
};

type TimescaleCell = TimescaleGuide["tiers"][number][number];

/** The `Intl` formatters made so far, by locale and options. */
const DATE_FORMATS = new Map<string, Intl.DateTimeFormat>();

/** `date` written in `locale` by `options`, read as the calendar day and hour
 *  it names wherever the reader is. */
function formatDate(date: Date, locale: string, options: Intl.DateTimeFormatOptions): string {
    const key = `${locale} ${JSON.stringify(options)}`;
    let format = DATE_FORMATS.get(key);
    if (!format) {
        format = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });
        DATE_FORMATS.set(key, format);
    }
    return format.format(date);
}

/** When a timescale cell starts, from the engine's `YYYY-MM-DDThh:mm:ss`, as
 *  that time in UTC — an hour's start, else a midnight; `null` for a date
 *  that doesn't read. */
function cellDate(date: string): Date | null {
    const match = /^(-?\d+)-(\d{2})-(\d{2})(?:T(\d{2}))?/.exec(date);
    if (!match) return null;
    const [, year, month, day, hour] = match;
    const at = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour ?? 0)));
    return Number.isNaN(at.getTime()) ? null : at;
}

const DAY_MS = 86_400_000;

/** The ISO 8601 week of the year `date` (a UTC midnight) falls in: weeks run
 *  Monday to Sunday, as the timescale's do, and week 1 holds the year's first
 *  Thursday. */
function isoWeek(date: Date): number {
    const thursday = new Date(date.getTime() + (3 - ((date.getUTCDay() + 6) % 7)) * DAY_MS);
    const january = Date.UTC(thursday.getUTCFullYear(), 0, 1);
    return Math.floor((thursday.getTime() - january) / DAY_MS / 7) + 1;
}

/** The ways `cell` may be written, longest first — in the upper tier with
 *  the larger unit's context (a month's year), in the lower without. */
function timescaleLabels(cell: TimescaleCell, upper: boolean, text: ScheduleText): string[] {
    const date = cellDate(cell.date);
    if (!date) return [];
    if (cell.unit === "week") {
        const week = text.week(isoWeek(date));
        if (!upper) return [week];
        const day: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
        const end = new Date(date.getTime() + 6 * DAY_MS);
        const dates = text.weekDates(week, formatDate(date, text.locale, day), formatDate(end, text.locale, day));
        return [dates, week];
    }
    const formats = TIMESCALE_FORMATS[cell.unit];
    const written = (upper ? formats.upper : formats.lower).map((options) => formatDate(date, text.locale, options));
    if (cell.unit !== "quarter") return written;
    const quarter = text.quarter(Math.floor(date.getUTCMonth() / 3) + 1);
    return [...written.map((year) => `${quarter} ${year}`), quarter];
}

/** A resize boundary the host acts on: the track `index` left of the edge, its
 *  near edge `start` and the boundary `pos` (its far edge) — all CSS px. */
export interface Boundary {
    index: number;
    start: number;
    pos: number;
    /** The field of a schedule's table column, which its width is set by. */
    field?: string;
    /** The title the document gives that column: a custom field's name. */
    title?: string | null | undefined;
}

/** `text` cut short with an ellipsis to fit `room` CSS px in `ctx`'s font,
 *  whole where it fits, or `""` where not even the ellipsis does. */
function fitted(ctx: CanvasRenderingContext2D, text: string, room: number): string {
    if (ctx.measureText(text).width <= room) return text;
    const chars = Array.from(text);
    for (let keep = chars.length - 1; keep > 0; keep--) {
        const cut = `${chars.slice(0, keep).join("").trimEnd()}…`;
        if (ctx.measureText(cut).width <= room) return cut;
    }
    return ctx.measureText("…").width <= room ? "…" : "";
}

/** The track in `cells` whose far edge (`end`) is nearest `pos` and within `tol`
 *  CSS px, or `null` when none qualifies. Nearest-wins when two adjacent edges
 *  both fall in tolerance (a collapsed / hidden track). */
function boundaryAt(cells: HeaderCell[], pos: number, tol: number): Boundary | null {
    const cell = nearestEnd(cells, pos, tol);
    return cell && { index: cell.index, start: cell.start, pos: cell.end };
}

/** The span in `spans` whose far edge (`end`) is nearest `pos` and within `tol`
 *  CSS px, or `null` when none is. Nearest-wins, the later on a tie. */
function nearestEnd<T extends { end: number }>(spans: readonly T[], pos: number, tol: number): T | null {
    let best: T | null = null;
    let bestDist = tol;
    for (const span of spans) {
        const dist = Math.abs(span.end - pos);
        if (dist <= bestDist) {
            best = span;
            bestDist = dist;
        }
    }
    return best;
}

/** The index of the track of `cells` whose span holds `pos`, or `null`. */
function trackAt(cells: HeaderCell[], pos: number): number | null {
    return cells.find((cell) => cell.start <= pos && pos < cell.end)?.index ?? null;
}

function sameExtent(a: SelectionExtent | null, b: SelectionExtent | null): boolean {
    if (a === null || b === null) return a === b;
    return a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;
}

function css(color: RgbColor): string {
    return `rgb(${color.r} ${color.g} ${color.b})`;
}

/** The room a schedule band's label keeps from its cell's edges, CSS px. */
const LABEL_INSET = 4;

/** A header label size (CSS px) from the band thickness — a little over half. */
function labelSize(bandThickness: number): number {
    return Math.min(13, Math.max(8, bandThickness * 0.55));
}

function stroke(ctx: CanvasRenderingContext2D, color: string, x0: number, y0: number, x1: number, y1: number): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
}

function clear(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
}
