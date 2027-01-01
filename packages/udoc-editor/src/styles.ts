// The CSS of edit mode's own chrome, laid after udoc-ui's sheet — so it reads
// udoc-ui's color roles and shares its root class.
//
// `css` is an identity tag (returns the template's raw text) so editor
// extensions light up CSS syntax highlighting + Prettier inside the backticks;
// it has no runtime effect.
const css = (strings: TemplateStringsArray, ...values: unknown[]): string => String.raw({ raw: strings }, ...values);

export const editorStyles = css`
    /* Mode switcher wrapper — leads the editing cluster, governs the commands to its
   right. The trigger + menu are the standard .udoc-btn--field dropdown. */
    .udoc-ui-root .udoc-mode-switch {
        display: flex;
        align-items: center;
    }

    /* Per-page action rail (udoc:page-actions): a vertical column — move
   up/down, rotate, more, delete — beside the page's right edge, top-aligned
   with the page. "More" opens the page popup to the rail's left. Constant
   CSS size — the edit shell pairs it with screen-fixed (px) page spacing so
   the side margin fits it at every zoom. */
    .udoc-ui-root .udoc-ui__page-actions {
        /* Hidden until its page is hovered (or its popup is open, or a key brings the
       focus to one of its buttons) — the canvas owns
       the hover detection (page-band hit test) and toggles the --peek class.
       Non-interactive while hidden so it never eats clicks aimed at the page. */
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.12s;
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1px;
        padding: 1px;
        font:
            600 11px/1 system-ui,
            sans-serif;
        color: var(--udoc-color-on-surface);
        background: var(--udoc-color-surface-container-high);
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 15px;
        user-select: none;
    }
    .udoc-ui-root .udoc-ui__page-actions--peek {
        pointer-events: auto;
        opacity: 1;
    }
    /* Apart from the rule above, which a browser without :has() would drop with it. */
    .udoc-ui-root .udoc-ui__page-actions:has(:focus-visible) {
        pointer-events: auto;
        opacity: 1;
    }
    .udoc-ui-root .udoc-ui__page-actions-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        padding: 0;
        border: none;
        border-radius: 50%;
        background: transparent;
        color: var(--udoc-color-on-surface);
        cursor: pointer;
    }
    .udoc-ui-root .udoc-ui__page-actions-btn svg,
    .udoc-ui-root .udoc-ui__page-insert-btn svg {
        width: 18px;
        height: 18px;
    }
    .udoc-ui-root .udoc-ui__page-actions-btn:hover:not(:disabled) {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }
    .udoc-ui-root .udoc-ui__page-actions-btn:disabled {
        opacity: var(--udoc-state-disabled-opacity);
        cursor: default;
    }

    /* Insert-between-pages affordance (udoc:page-insert): an invisible strip
   filling each inter-page gap; hovering it reveals a divider line with a
   centered "+" button. The strip at gap i inserts before page i. */
    .udoc-ui-root .udoc-ui__page-insert {
        pointer-events: auto;
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .udoc-ui-root .udoc-ui__page-insert-line {
        position: absolute;
        left: 0;
        right: 0;
        top: 50%;
        height: 2px;
        margin-top: -1px;
        border-radius: 1px;
        background: var(--udoc-color-primary);
        opacity: 0;
        transition: opacity 0.12s;
    }
    .udoc-ui-root .udoc-ui__page-insert-btn {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        padding: 0;
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 13px;
        background: var(--udoc-color-surface-container-high);
        color: var(--udoc-color-on-surface);
        cursor: pointer;
        opacity: 0;
        transition: opacity 0.12s;
    }
    .udoc-ui-root .udoc-ui__page-insert:hover .udoc-ui__page-insert-line,
    .udoc-ui-root .udoc-ui__page-insert:hover .udoc-ui__page-insert-btn,
    .udoc-ui-root .udoc-ui__page-insert-btn:focus-visible {
        opacity: 1;
    }
    .udoc-ui-root .udoc-ui__page-insert-btn:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }

    /* === Per-page settings dialog === */
    .udoc-ui-root .udoc-page-modal {
        position: absolute;
        inset: 0;
        z-index: 100;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .udoc-ui-root .udoc-page-modal__backdrop {
        position: absolute;
        inset: 0;
        background: var(--udoc-color-scrim);
    }

    .udoc-ui-root .udoc-page-modal__dialog {
        position: relative;
        z-index: 1;
        width: min(360px, calc(100% - 32px));
        max-height: calc(100% - 32px);
        overflow: auto;
        background: var(--udoc-color-surface-container-highest);
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 8px;
        box-shadow: var(--udoc-elevation-4);
    }

    .udoc-ui-root .udoc-page-modal__header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 16px;
        border-bottom: 1px solid var(--udoc-color-outline-variant);
    }

    .udoc-ui-root .udoc-page-modal__heading {
        margin: 0;
        font-size: 15px;
        font-weight: 600;
        color: var(--udoc-color-on-surface);
    }

    .udoc-ui-root .udoc-page-modal__close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--udoc-color-on-surface-variant);
        cursor: pointer;
    }

    .udoc-ui-root .udoc-page-modal__close:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }

    .udoc-ui-root .udoc-page-modal__close svg {
        width: var(--udoc-btn-glyph);
        height: var(--udoc-btn-glyph);
    }

    .udoc-ui-root .udoc-page-modal__body {
        padding: 14px 16px 4px;
    }

    .udoc-ui-root .udoc-page-modal__dims {
        display: flex;
        align-items: flex-end;
        gap: 8px;
        margin-top: 10px;
    }

    .udoc-ui-root .udoc-page-modal__field {
        flex: 1 1 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
    }

    .udoc-ui-root .udoc-page-modal__field-label {
        font-size: 12px;
        color: var(--udoc-color-on-surface-variant);
    }

    .udoc-ui-root .udoc-page-modal__input {
        width: 100%;
        height: 32px;
        padding: 0 8px;
        border: 1px solid var(--udoc-color-outline);
        border-radius: 6px;
        background: transparent;
        color: var(--udoc-color-on-surface);
        font-size: 13px;
        font-variant-numeric: tabular-nums;
        box-sizing: border-box;
    }

    /* The Generate dialog's: wider, for the data it shows as JSON. */
    .udoc-ui-root .udoc-page-modal__dialog--wide {
        width: min(560px, calc(100% - 32px));
    }

    .udoc-ui-root .udoc-page-modal__json {
        display: block;
        width: 100%;
        min-height: 260px;
        padding: 8px;
        border: 1px solid var(--udoc-color-outline);
        border-radius: 6px;
        background: transparent;
        color: var(--udoc-color-on-surface);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px;
        line-height: 1.5;
        box-sizing: border-box;
        resize: vertical;
    }

    .udoc-ui-root .udoc-page-modal__error {
        min-height: 18px;
        margin-top: 8px;
        font-size: 12px;
        color: var(--udoc-color-error);
    }

    /* As udoc-ui's fields have their ring. */
    .udoc-ui-root :is(.udoc-page-modal__json, .udoc-page-modal__input):focus {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: -2px;
    }
    .udoc-ui-root :is(.udoc-page-modal__json, .udoc-page-modal__input)[aria-invalid="true"] {
        border-color: var(--udoc-color-error);
        outline-color: var(--udoc-color-error);
    }
    /* Beside the footer's buttons. A third line goes into the footer's padding, so an error
       moves nothing. */
    .udoc-ui-root .udoc-page-modal__footer-error {
        flex: 1;
        align-self: center;
        min-width: 0;
        margin: -7px 12px -7px 0;
        font-size: 12px;
        line-height: 16px;
        color: var(--udoc-color-error);
    }
    .udoc-ui-root .udoc-page-modal__secondary + .udoc-page-modal__footer-error {
        margin-left: 12px;
    }

    /* The Equation dialog's picture, over its source: an alpha mask in the text
       color, as a font's specimen is, scrolled where it's wider than the box. */
    .udoc-ui-root .udoc-equation__preview {
        display: flex;
        min-height: 72px;
        max-height: 240px;
        padding: 8px;
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 6px;
        box-sizing: border-box;
        color: var(--udoc-color-on-surface);
        overflow: auto;
    }

    .udoc-ui-root .udoc-equation__preview--stale {
        opacity: 0.4;
    }

    .udoc-ui-root .udoc-equation__picture {
        flex: none;
        margin: auto;
        background: currentColor;
        -webkit-mask: var(--udoc-equation, none) no-repeat 0 0 / 100% 100%;
        mask: var(--udoc-equation, none) no-repeat 0 0 / 100% 100%;
    }

    .udoc-ui-root .udoc-equation__source {
        min-height: 84px;
    }

    .udoc-ui-root .udoc-page-modal__unit {
        flex: 0 0 64px;
    }

    /* A row of labelled controls after the first, the last clear of the footer. */
    .udoc-ui-root .udoc-page-modal__row {
        margin-top: 10px;
    }

    .udoc-ui-root .udoc-page-modal__row:last-child {
        margin-bottom: 10px;
    }

    .udoc-ui-root .udoc-page-modal__orient {
        display: flex;
        gap: 8px;
    }

    .udoc-ui-root .udoc-page-modal__orient-btn {
        flex: 1 1 0;
        height: 32px;
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 6px;
        background: transparent;
        color: var(--udoc-color-on-surface-variant);
        font-size: 13px;
        cursor: pointer;
    }

    .udoc-ui-root .udoc-page-modal__orient-btn:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }

    .udoc-ui-root .udoc-page-modal__orient-btn--selected {
        border-color: var(--udoc-color-primary);
        color: var(--udoc-color-primary);
        background-color: var(--udoc-state-selected);
    }

    .udoc-ui-root .udoc-page-modal__footer {
        display: flex;
        justify-content: flex-end;
        padding: 14px 16px;
        border-top: 1px solid var(--udoc-color-outline-variant);
    }

    .udoc-ui-root .udoc-page-modal__apply {
        height: 34px;
        padding: 0 18px;
        border: none;
        border-radius: 6px;
        background: var(--udoc-color-primary);
        color: var(--udoc-color-on-primary);
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
    }

    .udoc-ui-root .udoc-page-modal__apply:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }

    .udoc-ui-root .udoc-page-modal__apply:focus-visible {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: 2px;
    }

    /* The Image Size dialog's rows beyond the page-settings dialog's: the
   pixel unit beside the size fields, the aspect lock, the original size, and
   Reset at the footer's start. */
    .udoc-ui-root .udoc-page-modal__unit-label {
        flex: 0 0 auto;
        height: 32px;
        line-height: 32px;
        font-size: 13px;
        color: var(--udoc-color-on-surface-variant);
    }

    .udoc-ui-root .udoc-page-modal__check {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 12px;
        font-size: 13px;
        color: var(--udoc-color-on-surface);
        cursor: pointer;
    }

    .udoc-ui-root .udoc-page-modal__check input {
        margin: 0;
        accent-color: var(--udoc-color-primary);
    }

    /* The Format Cell Alignment dialog's groups, and its fields the other
   choices leave without effect. */
    .udoc-ui-root .udoc-page-modal__group {
        margin-top: 16px;
        font-size: 12px;
        font-weight: 600;
        color: var(--udoc-color-on-surface);
    }

    .udoc-ui-root .udoc-page-modal__group:first-child {
        margin-top: 0;
    }

    .udoc-ui-root .udoc-page-modal__input:disabled {
        opacity: 0.38;
        cursor: default;
    }
    .udoc-ui-root .udoc-page-modal__check:has(input:disabled) {
        opacity: 0.38;
        cursor: default;
    }

    .udoc-ui-root .udoc-page-modal__hint {
        margin: 12px 0 10px;
        font-size: 12px;
        color: var(--udoc-color-on-surface-variant);
        font-variant-numeric: tabular-nums;
    }

    .udoc-ui-root .udoc-page-modal__secondary {
        margin-right: auto;
        height: 34px;
        padding: 0 14px;
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 6px;
        background: transparent;
        color: var(--udoc-color-on-surface);
        font-size: 13px;
        cursor: pointer;
    }

    .udoc-ui-root .udoc-page-modal__secondary:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }

    /* --- The Format panel, the right panel's Format tab ---
   A section for the fill, the line and each effect: its heading, which opens and
   closes it, at the left and what it is at the right, then its rows, a label and
   its control each. It is its own scroller, for a menu open over it to go with its
   button as it scrolls. */
    .udoc-ui-root .udoc-format {
        --udoc-btn-h: 28px;
        height: 100%;
        padding: 4px 0 16px;
        box-sizing: border-box;
        overflow: hidden auto;
        color: var(--udoc-color-on-surface);
        font-size: 13px;
    }

    .udoc-ui-root .udoc-format__section:not(.udoc-format__section--part) {
        padding: 6px 12px 6px 4px;
        border-bottom: 1px solid var(--udoc-color-outline-variant);
    }

    .udoc-ui-root .udoc-format__head {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .udoc-ui-root .udoc-format__heading {
        display: flex;
        flex: 1;
        align-items: center;
        min-width: 0;
        height: 32px;
        padding: 0 4px 0 0;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: inherit;
        font: inherit;
        font-weight: 600;
        text-align: start;
        cursor: pointer;
    }

    .udoc-ui-root .udoc-format__heading:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }

    .udoc-ui-root .udoc-format__heading:focus-visible {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: -2px;
    }

    .udoc-ui-root .udoc-format__heading > svg {
        flex: none;
        width: 20px;
        height: 20px;
        margin-inline-end: 4px;
        color: var(--udoc-color-on-surface-variant);
    }

    .udoc-ui-root .udoc-format__heading[aria-expanded="false"] > svg {
        transform: rotate(-90deg);
    }

    /* Nothing to open over: no fill, no shadow, or several of them. */
    .udoc-ui-root .udoc-format__section--empty > .udoc-format__head > .udoc-format__heading {
        background: none;
        cursor: default;
    }

    .udoc-ui-root .udoc-format__section--empty > .udoc-format__head > .udoc-format__heading > svg {
        visibility: hidden;
    }

    .udoc-ui-root .udoc-format .udoc-select {
        flex: none;
        width: 128px;
    }

    .udoc-ui-root .udoc-format__rows {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .udoc-ui-root .udoc-format__section > .udoc-format__rows {
        padding: 4px 0 8px 24px;
    }

    /* A label's width is the panel's own, so that every section's controls line up. */
    .udoc-ui-root .udoc-format__row {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 28px;
    }

    .udoc-ui-root .udoc-format__label {
        flex: 0 0 76px;
        margin-inline-end: auto;
        overflow-wrap: anywhere;
        color: var(--udoc-color-on-surface-variant);
        font-size: 12px;
    }

    .udoc-ui-root .udoc-format__row > :is(.udoc-opacity-input, .udoc-format__tiles) {
        flex: 1;
        min-width: 0;
    }

    .udoc-ui-root .udoc-format :is(.udoc-toolbar__menu-field, .udoc-opacity-input__percent) {
        width: 80px;
        margin: 0;
    }

    .udoc-ui-root .udoc-format__row > .udoc-btn + .udoc-btn {
        margin-inline-start: -8px;
    }

    .udoc-ui-root .udoc-format__check {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 28px;
        cursor: pointer;
    }

    .udoc-ui-root .udoc-format__check:has(input:disabled) {
        opacity: var(--udoc-state-disabled-opacity);
        cursor: default;
    }

    /* A color's button is a swatch of it, not a tool's icon over a strip. */
    .udoc-ui-root .udoc-format .udoc-paint {
        width: 28px;
        height: 14px;
    }

    .udoc-ui-root .udoc-format .udoc-paint__bar {
        inset: 0;
        height: auto;
        border-radius: 3px;
    }

    /* A line as it draws, on the button that picks it and in its menu. */
    .udoc-ui-root .udoc-format__line :is(.udoc-dropdown > .udoc-btn, .udoc-menu__item-icon) > svg {
        width: auto;
        height: 16px;
    }

    .udoc-ui-root .udoc-format .udoc-dropdown > .udoc-menu {
        max-height: min(480px, 70vh);
        overflow-y: auto;
        box-sizing: border-box;
    }

    .udoc-ui-root .udoc-format__sizes {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        margin-top: 4px;
        padding: 4px 4px 0;
        border-top: 1px solid var(--udoc-color-outline-variant);
    }

    .udoc-ui-root .udoc-format__sizes > .udoc-btn > svg {
        width: 28px;
        height: 16px;
    }

    /* The line's cap, join and compound type: a part of its section, a step down. */
    .udoc-ui-root .udoc-format__section--part {
        margin-inline-start: -24px;
    }

    .udoc-ui-root .udoc-format__section--part > .udoc-format__head > .udoc-format__heading {
        font-weight: 400;
        color: var(--udoc-color-on-surface-variant);
    }

    .udoc-ui-root .udoc-format__tiles {
        display: grid;
        grid-template-columns: repeat(4, 28px);
        justify-content: end;
        gap: 6px;
    }

    .udoc-ui-root .udoc-format__tiles--patterns {
        grid-template-columns: repeat(8, minmax(0, 1fr));
    }

    .udoc-ui-root .udoc-format__tile {
        aspect-ratio: 1;
        min-width: 0;
        padding: 0;
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 3px;
        cursor: pointer;
    }

    .udoc-ui-root .udoc-format__tile:focus-visible {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: 2px;
    }

    .udoc-ui-root .udoc-format__stops {
        position: relative;
        height: 24px;
        margin: 2px 9px 8px;
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 6px;
        touch-action: none;
    }

    /* On the ramp, in its own color there: ringed white and dark, as the color
   picker's thumbs are, to show on any. */
    .udoc-ui-root .udoc-format__stop {
        position: absolute;
        top: 50%;
        width: 18px;
        height: 18px;
        padding: 0;
        border: 2px solid #fff;
        border-radius: 50%;
        background: var(--swatch-color);
        box-shadow:
            0 0 0 1px rgba(0, 0, 0, 0.35),
            inset 0 0 0 1px rgba(0, 0, 0, 0.2);
        transform: translate(-50%, -50%);
        cursor: ew-resize;
    }

    /* Held from the bar's whole height, so a press just off it adds no other. */
    .udoc-ui-root .udoc-format__stop::before {
        content: "";
        position: absolute;
        inset: -6px -4px;
    }

    /* Over the others, to be dragged off one it sits on. */
    .udoc-ui-root .udoc-format__stop--selected {
        z-index: 1;
    }

    /* Its ring is lost on a ramp of the ring's color, so it's pointed at too,
   from under the bar. */
    .udoc-ui-root .udoc-format__stop--selected::after {
        content: "";
        position: absolute;
        top: calc(100% + 5px);
        left: 50%;
        border: 5px solid transparent;
        border-top: none;
        border-bottom-color: var(--udoc-color-primary);
        transform: translateX(-50%);
    }

    /* As a color picked in udoc-ui's paint panel, and with the ring in its place once it has
   the focus. Not the focus, said so, outweighs the root's no outline on a pressed control. */
    .udoc-ui-root .udoc-format__stop--selected:not(:focus-visible) {
        outline: 1px solid var(--udoc-color-outline);
        outline-offset: 1px;
    }

    .udoc-ui-root .udoc-format__tile[aria-checked="true"] {
        position: relative;
    }
    .udoc-ui-root .udoc-format__tile[aria-checked="true"]::after {
        content: "";
        position: absolute;
        inset: -3px;
        border: 1px solid var(--udoc-color-outline);
        border-radius: 5px;
    }

    .udoc-ui-root .udoc-format__button {
        border: 1px solid var(--udoc-color-outline);
    }

    .udoc-ui-root .udoc-format__buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding: 12px;
    }

    /* --- Crop mode over an image's page (udoc:image-crop) ---
   The page dimmed outside the box, the box with a rule-of-thirds grid and a
   handle on each corner and edge, and the size badge. White over a dark edge,
   not a theme role: it sits on the image, whatever the theme, so it reads on
   light and dark pixels alike. */
    .udoc-ui-root .udoc-crop {
        position: relative;
        pointer-events: auto;
        touch-action: none;
    }

    .udoc-ui-root .udoc-crop__shade {
        position: absolute;
        background: rgb(0 0 0 / 0.5);
    }

    .udoc-ui-root .udoc-crop__box {
        position: absolute;
        box-sizing: border-box;
        border: 1px solid #fff;
        outline: 1px solid rgb(0 0 0 / 0.45);
        cursor: move;
    }

    .udoc-ui-root .udoc-crop__grid {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background-image:
            linear-gradient(to right, rgb(255 255 255 / 0.5) 1px, transparent 1px),
            linear-gradient(to bottom, rgb(255 255 255 / 0.5) 1px, transparent 1px);
        background-size: calc(100% / 3) calc(100% / 3);
    }

    .udoc-ui-root .udoc-crop__handle {
        position: absolute;
        width: 10px;
        height: 10px;
        margin: -5px 0 0 -5px;
        box-sizing: border-box;
        background: #fff;
        border: 1px solid rgb(0 0 0 / 0.6);
        border-radius: 2px;
    }

    /* A wider target than the square it draws. */
    .udoc-ui-root .udoc-crop__handle::before {
        content: "";
        position: absolute;
        inset: -6px;
    }

    .udoc-ui-root .udoc-crop__handle--nw {
        left: 0;
        top: 0;
    }
    .udoc-ui-root .udoc-crop__handle--n {
        left: 50%;
        top: 0;
    }
    .udoc-ui-root .udoc-crop__handle--ne {
        left: 100%;
        top: 0;
    }
    .udoc-ui-root .udoc-crop__handle--e {
        left: 100%;
        top: 50%;
    }
    .udoc-ui-root .udoc-crop__handle--se {
        left: 100%;
        top: 100%;
    }
    .udoc-ui-root .udoc-crop__handle--s {
        left: 50%;
        top: 100%;
    }
    .udoc-ui-root .udoc-crop__handle--sw {
        left: 0;
        top: 100%;
    }
    .udoc-ui-root .udoc-crop__handle--w {
        left: 0;
        top: 50%;
    }

    .udoc-ui-root .udoc-crop__size {
        position: absolute;
        transform: translateX(-50%);
        padding: 2px 8px;
        border-radius: 4px;
        background: rgb(0 0 0 / 0.7);
        color: #fff;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        pointer-events: none;
    }

    /* --- Slide layout picker (SlideLayoutModal) --- */

    .udoc-ui-root .udoc-slide-picker {
        position: absolute;
        inset: 0;
        z-index: 100;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .udoc-ui-root .udoc-slide-picker__backdrop {
        position: absolute;
        inset: 0;
        background: var(--udoc-color-scrim);
    }

    .udoc-ui-root .udoc-slide-picker__dialog {
        position: relative;
        z-index: 1;
        display: flex;
        flex-direction: column;
        width: min(760px, calc(100% - 32px));
        max-height: calc(100% - 48px);
        background: var(--udoc-color-surface-container-highest);
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 8px;
        box-shadow: var(--udoc-elevation-4);
    }

    .udoc-ui-root .udoc-slide-picker__header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 16px;
        border-bottom: 1px solid var(--udoc-color-outline-variant);
    }

    .udoc-ui-root .udoc-slide-picker__heading {
        margin: 0;
        font-size: 15px;
        font-weight: 600;
        color: var(--udoc-color-on-surface);
    }

    .udoc-ui-root .udoc-slide-picker__close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--udoc-color-on-surface-variant);
        cursor: pointer;
    }

    .udoc-ui-root .udoc-slide-picker__close:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }

    .udoc-ui-root .udoc-slide-picker__close svg {
        width: var(--udoc-btn-glyph);
        height: var(--udoc-btn-glyph);
    }

    .udoc-ui-root .udoc-slide-picker__grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 14px;
        padding: 16px;
        overflow: auto;
    }

    .udoc-ui-root .udoc-slide-picker__cell {
        display: block;
        padding: 4px;
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 6px;
        background: var(--udoc-color-surface-container-high);
        cursor: pointer;
    }

    .udoc-ui-root .udoc-slide-picker__cell:hover {
        border-color: var(--udoc-color-primary);
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }

    .udoc-ui-root .udoc-slide-picker__cell--current {
        border-color: var(--udoc-color-primary);
        background-color: var(--udoc-state-selected);
    }

    .udoc-ui-root .udoc-slide-picker__cell:focus-visible {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: 1px;
    }

    .udoc-ui-root .udoc-slide-picker__canvas {
        display: block;
        width: 100%;
        height: auto;
        border-radius: 3px;
        background: var(--udoc-color-surface);
        box-shadow: 0 0 0 1px var(--udoc-color-outline-variant) inset;
    }

    /* Combobox — a typeable field: an outlined wrapper holding a text <input> and a
   caret that opens the shared .udoc-menu listbox. The editable analogue of a
   dropdown button; the outline is the same field signal as .udoc-btn--field (a
   control that holds a value), and the wrapper carries it so both the input and
   the caret sit inside one border. Used by the Text tab's font / size pickers so
   a value outside the list can be typed. */
    .udoc-ui-root .udoc-combobox {
        position: relative;
        display: inline-flex;
        align-items: center;
        height: var(--udoc-btn-h);
        border: 1px solid var(--udoc-color-outline);
        border-radius: var(--udoc-btn-radius);
        background: transparent;
        box-sizing: border-box;
    }
    /* The border is the field's own signal (like .udoc-btn--field's hover) — it
   darkens on hover and while the input holds focus. */
    .udoc-ui-root .udoc-combobox:hover,
    .udoc-ui-root .udoc-combobox:focus-within {
        border-color: var(--udoc-color-on-surface-variant);
    }
    /* As udoc-ui's fields that share their border with a button. */
    .udoc-ui-root .udoc-combobox:has(input:focus) {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: -2px;
    }
    .udoc-ui-root .udoc-combobox__input {
        flex: 1 1 auto;
        /* min-width:0 lets the flex input shrink to the field width instead of
       forcing it wider (so a long font name scrolls within, not overflows). */
        min-width: 0;
        height: 100%;
        padding: 0 var(--udoc-btn-pad-x);
        border: none;
        border-radius: var(--udoc-btn-radius) 0 0 var(--udoc-btn-radius);
        background: transparent;
        color: var(--udoc-color-on-surface);
        font-size: var(--udoc-btn-font);
        text-align: left;
    }
    .udoc-ui-root .udoc-combobox__input:focus {
        outline: none;
    }
    /* The caret shares the button caret's metrics (the chevron alone, unpadded)
       and muted tint. */
    .udoc-ui-root .udoc-combobox__caret {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        height: 100%;
        padding: 0 var(--udoc-caret-pad-x);
        border: none;
        border-radius: 0 var(--udoc-btn-radius) var(--udoc-btn-radius) 0;
        background: transparent;
        color: var(--udoc-color-on-surface-variant);
        cursor: pointer;
    }
    .udoc-ui-root .udoc-combobox__caret > svg {
        width: var(--udoc-caret);
        height: var(--udoc-caret);
    }
    .udoc-ui-root .udoc-combobox__caret:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }
    /* Disabled field: the whole control dims, as a disabled button does, and the
   caret stops taking clicks so the list can't open. */
    .udoc-ui-root .udoc-combobox:has(.udoc-combobox__input:disabled) {
        opacity: var(--udoc-state-disabled-opacity);
    }
    .udoc-ui-root .udoc-combobox:has(.udoc-combobox__input:disabled) .udoc-combobox__caret {
        pointer-events: none;
    }

    /* Text tab's font picker — a fixed-width field so picking a different typeface
   doesn't shift the Bold / Italic buttons beside it. The value shows the family
   name in the UI font (no own-typeface preview — see fontFamilyControl). */
    .udoc-ui-root .udoc-font-select {
        width: 116px;
    }

    /* Text tab's style picker — a fixed-width field like the font picker, so a
   long style name doesn't shift the controls beside it; the name is cut short
   with an ellipsis, the caret kept at the right edge. */
    .udoc-ui-root .udoc-style-select {
        width: 124px;
    }
    .udoc-ui-root .udoc-style-select .udoc-btn__label {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        text-align: start;
    }

    /* Font picker rows: the name fills the row, cut short with an ellipsis. */
    .udoc-ui-root .udoc-font-item .udoc-menu__item-label {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    /* A specimen the browser can't draw itself — an embedded or bundled face,
   rasterized by the engine. The PNG carries the glyph coverage in its alpha and
   nothing in its color, so it goes on as a MASK over currentColor rather than as
   an image: the row then picks up the theme's text color, the hover color and
   the dark palette from the cascade, and one raster serves all of them.

   The box is set inline, in CSS px, to whatever the engine measured the line at
   (it is already rendered at the device pixel ratio behind that box), so the
   mask draws 1:1 and never has to be scaled to fit. */
    .udoc-ui-root .udoc-font-specimen {
        display: inline-block;
        vertical-align: middle;
        background: currentColor;
        -webkit-mask-image: var(--udoc-font-specimen);
        mask-image: var(--udoc-font-specimen);
        -webkit-mask-repeat: no-repeat;
        mask-repeat: no-repeat;
        -webkit-mask-size: 100% 100%;
        mask-size: 100% 100%;
    }
    /* Font picker — virtualized for the large catalog (~2000 families): a bounded
   scroll viewport holding a full-height sizer that only the visible rows float
   over (absolutely positioned, their top set in JS). The row height is fixed and
   must match FONT_ROW_H in FontList.ts. The width is explicit because the
   absolutely-positioned rows can't give the panel an intrinsic width — wide
   enough that most family names sit on one line before the ellipsis.

   The scrolling is one level in, on udoc-font-scroll, rather than on the panel
   itself. A native scrollbar is painted square into its element's padding box,
   which the panel's own 8px corner radius does not clip — so a panel that
   scrolled would show the scrollbar cutting straight across both right-hand
   curves. Scrolling a child instead lets the panel clip it: overflow hidden plus
   the radius rounds off everything inside, scrollbar included. The alternative,
   styling the scrollbar to keep clear of the corners, would also switch
   Chrome and Safari off their overlay scrollbars for this list. */
    .udoc-ui-root .udoc-menu.udoc-font-menu {
        width: 280px;
        overflow: hidden;
        /* The panel's usual top/bottom padding would inset the viewport inside it,
       holding the scrollbar short of both edges. The viewport takes the padding
       instead, so it fills the panel and the bar runs corner to corner. */
        padding: 0;
    }
    /* The box over the list where no font box drops it down (Effect Options' Font). */
    .udoc-ui-root .udoc-font-find {
        display: flex;
        margin: 8px 8px 2px;
    }
    .udoc-ui-root .udoc-font-scroll {
        position: relative;
        max-height: 320px;
        padding: var(--udoc-menu-pad-y) 0;
        overflow-y: auto;
        overflow-x: hidden;
    }
    /* The divider between the font list's two sections — the families already
   loaded, then the rest of the catalog. It rides on the first row
   of the second section rather than sitting in a row of its own, so the virtual
   list's fixed row height still describes every row.

   Three classes, because the flat .udoc-menu__item resets border to none and,
   at equal specificity, would win on order. */
    .udoc-ui-root .udoc-font-menu .udoc-font-item--section {
        border-top: 1px solid var(--udoc-color-outline-variant);
    }
    .udoc-ui-root .udoc-font-sizer {
        position: relative;
        width: 100%;
    }
    .udoc-ui-root .udoc-font-menu .udoc-font-item {
        position: absolute;
        left: 0;
        right: 0;
        height: 30px;
        box-sizing: border-box;
        padding-top: 0;
        padding-bottom: 0;
    }
    .udoc-ui-root .udoc-menu__empty {
        padding: 8px 14px;
        color: var(--udoc-color-on-surface-variant);
    }

    /* Insert Table's grid: cells to size a table on, those inside the size
   pointed at lit in the soft tint a selection takes, and above them the size
   named — or the command, while nothing is pointed at. */
    .udoc-ui-root .udoc-menu.udoc-table-picker {
        padding: 6px 10px 10px;
    }
    .udoc-ui-root .udoc-table-picker__caption {
        padding: 2px 0 6px;
        color: var(--udoc-color-on-surface-variant);
        font-size: 12px;
    }
    .udoc-ui-root .udoc-table-picker__grid {
        display: grid;
        gap: 2px;
    }
    .udoc-ui-root .udoc-table-picker__cell {
        width: 16px;
        height: 16px;
        padding: 0;
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 2px;
        background: var(--udoc-color-surface);
        cursor: pointer;
    }
    .udoc-ui-root .udoc-table-picker__cell--lit {
        border-color: var(--udoc-color-outline);
        background-image: linear-gradient(var(--udoc-state-selected) 0 0);
    }
    .udoc-ui-root .udoc-table-picker__cell:focus-visible {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: 1px;
    }

    /* Text tab's size field — a narrow fixed-width combobox (a point size is short),
   so picking a different size doesn't shift the Bold / Italic buttons beside it. */
    .udoc-ui-root .udoc-size-select {
        width: 66px;
    }
    /* The sample IS the answer here — the markers as the list renders them — so it
   is set in the text face at the row's own size, tracked out enough that
   "1. 2. 3." reads as a sequence rather than one token. */
    .udoc-ui-root .udoc-list-sample {
        letter-spacing: 0.08em;
        color: var(--udoc-color-on-surface);
    }

    /* Rotation grip (a round handle floating above the top edge), shown only when a
   single object is selected. Projected each frame, carries no pointer events —
   edit mode's grips (grips.ts) hit-test it geometrically and start a rotate
   drag. Its stem is an SVG line in the outline layer (behind the handle
   squares). */
    .udoc-ui-root .udoc-ui__rotate-handle {
        position: absolute;
        top: 0;
        left: 0;
        width: 10px;
        height: 10px;
        box-sizing: border-box;
        background: #fff;
        border: 1.5px solid var(--udoc-canvas-selection);
        border-radius: 50%;
        will-change: transform;
    }
    .udoc-ui-root .udoc-ui__rotate-stem {
        stroke: var(--udoc-canvas-selection);
        stroke-width: 1.5px;
    }
    /* The angle a rotation grip's drag turns the object to, in a pill beside the
   pointer (placed by grips.ts, clear of the rotation cursor). Styled as the
   pill a table's resize guide shows the size in; tabular digits keep it from
   jittering as the angle changes. */
    .udoc-ui-root .udoc-ui__rotate-angle {
        position: absolute;
        top: 0;
        left: 0;
        padding: 1px 5px;
        border-radius: 3px;
        font:
            11px/1.4 -apple-system,
            BlinkMacSystemFont,
            "Segoe UI",
            system-ui,
            sans-serif;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        color: var(--udoc-color-on-surface-variant);
        background: var(--udoc-color-surface-container-high);
        border: 1px solid var(--udoc-color-outline-variant);
        will-change: transform;
    }
    /* Geometry grip (the yellow diamond Office draws for a preset's adjust
   handles): reshapes the shape — a rounded rectangle's corner radius, an
   arrow's head — rather than resizing its box, so it is deliberately a
   different color and shape from the white resize squares. Drawn as a square
   rotated 45deg by the layer's transform (which also centers it), so it needs
   no border-radius of its own. Sits inside the box, where a miss would read as
   a move, so it is hit-tested before the box itself. Carries no pointer
   events, like the rest of the chrome. */
    .udoc-ui-root .udoc-ui__adjust-handle {
        position: absolute;
        top: 0;
        left: 0;
        width: 9px;
        height: 9px;
        box-sizing: border-box;
        background: #ffd34d;
        border: 1.5px solid #b8860b;
        will-change: transform;
    }
    /* A word document's floating drawing, selected: its anchor, in the margin
   beside the paragraph the drawing is anchored in, where formatting marks draw
   it in grey. Drawn in the selection's color, sized by the layer to the box the
   engine reports, and dragged onto another paragraph to anchor the drawing
   there; a locked anchor wears a padlock and does not drag. Carries no pointer
   events, like the rest of the chrome. */
    .udoc-ui-root .udoc-ui__object-anchor {
        position: absolute;
        top: 0;
        left: 0;
        display: flex;
        box-sizing: border-box;
        color: var(--udoc-canvas-selection);
        will-change: transform;
    }
    .udoc-ui-root .udoc-ui__object-anchor > svg {
        width: 100%;
        height: 100%;
    }
    .udoc-ui-root .udoc-ui__object-anchor-lock {
        position: absolute;
        right: -25%;
        bottom: -15%;
        width: 55%;
        height: 55%;
        display: flex;
        background: #fff;
        border-radius: 2px;
    }
    .udoc-ui-root .udoc-ui__object-anchor-lock > svg {
        width: 100%;
        height: 100%;
    }
    /* Where a drawing in a word document's line would drop, mid-drag: a caret
       down the line it lands in (grips.ts), turned with the page. */
    .udoc-ui-root .udoc-ui__drop-caret {
        position: absolute;
        top: 0;
        left: -1px;
        width: 2px;
        background: var(--udoc-canvas-selection);
        transform-origin: 1px 0;
        pointer-events: none;
        will-change: transform;
    }

    /* The ruler's controls (ruler-controls.ts), in the layers over its strips:
   each margin's edge, and the indent markers and tab stops of the paragraph a
   caret is in. Each takes its own press, where the layer under them takes
   none; placed along the ruler each frame by left (or top) in CSS px. Hovered
   and pressed they tint in the ruler's figures' ink, by the state layers at
   twice their strength: shapes this small don't show them at their own. */
    .udoc-ui-root .udoc-ui__ruler-control {
        position: absolute;
        pointer-events: auto;
        touch-action: none;
        --udoc-ruler-hover: calc(var(--udoc-state-hover-opacity) * 2);
        --udoc-ruler-pressed: calc(var(--udoc-state-pressed-opacity) * 2);
    }
    /* A margin's edge: a strip a few px wide to grab, over the line the band's
   canvas draws at rest — with the fills it bounds, so the two meet without a
   seam. Under the pointer the strip tints and shows a line of its own down its
   middle, and pressed both deepen at once, fading back on release — the line
   moving with a drag, where the canvas's waits for the drop. It never stands
   over the markers, which take a press on their shapes. */
    .udoc-ui-root .udoc-ui__ruler-edge {
        transition: background-color 120ms ease;
    }
    .udoc-ui-root .udoc-ui__ruler-edge--h {
        top: 0;
        bottom: 0;
        width: 7px;
        cursor: col-resize;
    }
    .udoc-ui-root .udoc-ui__ruler-edge--v {
        left: 0;
        right: 0;
        height: 7px;
        cursor: row-resize;
    }
    .udoc-ui-root .udoc-ui__ruler-edge::after {
        content: "";
        position: absolute;
        transition: background-color 120ms ease;
    }
    .udoc-ui-root .udoc-ui__ruler-edge--h::after {
        top: 0;
        bottom: 0;
        left: 3px;
        width: 1px;
    }
    .udoc-ui-root .udoc-ui__ruler-edge--v::after {
        left: 0;
        right: 0;
        top: 3px;
        height: 1px;
    }
    .udoc-ui-root .udoc-ui__ruler-edge:hover {
        background-color: color-mix(in srgb, var(--udoc-color-on-surface-variant) var(--udoc-ruler-hover), transparent);
    }
    .udoc-ui-root .udoc-ui__ruler-edge:hover::after {
        background-color: var(--udoc-color-outline);
    }
    .udoc-ui-root .udoc-ui__ruler-edge.udoc-ui__ruler-control--dragging {
        background-color: color-mix(
            in srgb,
            var(--udoc-color-on-surface-variant) var(--udoc-ruler-pressed),
            transparent
        );
        transition: none;
    }
    .udoc-ui-root .udoc-ui__ruler-edge.udoc-ui__ruler-control--dragging::after {
        background-color: var(--udoc-color-on-surface-variant);
        transition: none;
    }
    /* The dashed line a drag on a ruler control draws across the content pane
   at it, as Word's does — down from the horizontal ruler, across from the
   vertical — in the outline that reads over a page and the canvas alike. */
    .udoc-ui-root .udoc-ui__ruler-guide {
        position: absolute;
        pointer-events: none;
    }
    .udoc-ui-root .udoc-ui__ruler-guide--h {
        top: 0;
        bottom: 0;
        border-left: 1px dashed var(--udoc-color-outline);
    }
    .udoc-ui-root .udoc-ui__ruler-guide--v {
        left: 0;
        right: 0;
        border-top: 1px dashed var(--udoc-color-outline);
    }
    .udoc-ui-root .udoc-ui__ruler-marker svg {
        display: block;
        overflow: visible;
    }
    /* The marker a pointer is on or a drag carries stands over those it meets,
   or the left indent's box would draw across the hanging indent's base. */
    .udoc-ui-root .udoc-ui__ruler-marker:hover,
    .udoc-ui-root .udoc-ui__ruler-marker.udoc-ui__ruler-control--dragging {
        z-index: 1;
    }
    /* An indent marker: filled as the text area it stands on, outlined. Its box
   runs the ruler's depth, and takes a press only on the shape, so beside the
   hourglass's narrow waist one reaches the margin's edge under it. */
    .udoc-ui-root .udoc-ui__ruler-marker--indent {
        top: 0;
        pointer-events: none;
    }
    .udoc-ui-root .udoc-ui__ruler-marker--indent path {
        fill: var(--udoc-color-surface-container-highest);
        stroke: var(--udoc-color-outline);
        stroke-width: 1px;
        stroke-linejoin: round;
        pointer-events: visiblePainted;
        transition:
            fill 120ms ease,
            stroke 120ms ease;
    }
    /* Under the pointer it tints and its outline takes the figures' ink, and
   pressed it tints deeper at once, fading back on release — over its own fill,
   as it hides the ticks under it. Only color changes, so its strokes stay on
   whole pixels. */
    .udoc-ui-root .udoc-ui__ruler-marker--indent:hover path {
        fill: color-mix(
            in srgb,
            var(--udoc-color-on-surface-variant) var(--udoc-ruler-hover),
            var(--udoc-color-surface-container-highest)
        );
        stroke: var(--udoc-color-on-surface-variant);
    }
    .udoc-ui-root .udoc-ui__ruler-marker--indent.udoc-ui__ruler-control--dragging path {
        fill: color-mix(
            in srgb,
            var(--udoc-color-on-surface-variant) var(--udoc-ruler-pressed),
            var(--udoc-color-surface-container-highest)
        );
        stroke: var(--udoc-color-on-surface-variant);
        transition: none;
    }
    /* A tab stop's mark, in the figures' ink, on a chip that shows only when
   hovered or pressed: its strokes alone are too thin to tell a state by. The
   chip takes no press, so hover covers just what a press takes. */
    .udoc-ui-root .udoc-ui__ruler-marker--tab::before {
        content: "";
        position: absolute;
        inset: -2px;
        border-radius: 2px;
        pointer-events: none;
        transition: background-color 120ms ease;
    }
    .udoc-ui-root .udoc-ui__ruler-marker--tab path {
        fill: none;
        stroke: var(--udoc-color-on-surface-variant);
        stroke-width: 1px;
    }
    .udoc-ui-root .udoc-ui__ruler-marker--tab rect {
        fill: var(--udoc-color-on-surface-variant);
    }
    .udoc-ui-root .udoc-ui__ruler-marker--tab:hover::before {
        background-color: color-mix(in srgb, var(--udoc-color-on-surface-variant) var(--udoc-ruler-hover), transparent);
    }
    .udoc-ui-root .udoc-ui__ruler-marker--tab.udoc-ui__ruler-control--dragging::before {
        background-color: color-mix(
            in srgb,
            var(--udoc-color-on-surface-variant) var(--udoc-ruler-pressed),
            transparent
        );
        transition: none;
    }
    /* A control the open document can't move now — the engine gates its edit
   off, or the selected paragraphs disagree on the tab stops it is one of: it
   stands where the guide puts it and takes no press. After the indent's path
   rule, which it outranks at the same specificity. */
    .udoc-ui-root .udoc-ui__ruler-control--fixed,
    .udoc-ui-root .udoc-ui__ruler-control--fixed path {
        pointer-events: none;
    }

    /* Why a paste was refused, in a line over the page at the top of the
       viewport, as wide as what it says. */
    .udoc-ui-root .udoc-paste-refusal {
        position: absolute;
        top: 12px;
        left: 50%;
        box-sizing: border-box;
        width: max-content;
        max-width: min(640px, calc(100% - 24px));
        padding: 8px 12px;
        font-size: 13px;
        line-height: 1.4;
        color: var(--udoc-color-error);
        background: var(--udoc-color-surface-container-high);
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 8px;
        box-shadow: var(--udoc-elevation-2);
        transform: translateX(-50%);
        pointer-events: none;
        z-index: 31;
    }
    .udoc-ui-root .udoc-paste-refusal[hidden] {
        display: none;
    }

    /* A template's preview, over the document's body in place of the template:
       the preview's own document UI fills it. */
    .udoc-ui-root .udoc-automation-preview {
        position: absolute;
        inset: 0;
        z-index: 3;
        display: flex;
        background: var(--udoc-color-surface);
    }
    .udoc-ui-root .udoc-automation-preview > * {
        flex: 1 1 auto;
        min-width: 0;
        min-height: 0;
    }

    /* A word document's header and footer while the caret is in one
       (udoc:header-footer), as Word shows them: the body dimmed, a wash in
       the page's white over its body box; a solid line across the page at
       the body box's top and bottom, its edge with the header and with the
       footer; and a tag naming each in the middle of the left margin, the
       header's under its line and the footer's over it, in the page's
       colours whatever the theme. Under the selection, taking no press. */
    .udoc-ui-root {
        --udoc-canvas-band-mark: #5b7bb0;
    }
    .udoc-ui-root .udoc-body-dim {
        background: rgb(255 255 255 / 0.5);
    }
    .udoc-ui-root .udoc-band-line {
        height: 0;
        border-top: 1px solid var(--udoc-canvas-band-mark);
        transform-origin: 0 0;
    }
    .udoc-ui-root .udoc-band-tag {
        padding: 1px 6px;
        background: var(--udoc-canvas-band-mark);
        color: #fff;
        font-size: 11px;
        font-weight: 500;
        line-height: 16px;
        white-space: nowrap;
        transform-origin: 0 0;
    }
    .udoc-ui-root .udoc-band-tag--header {
        border-radius: 0 0 3px 3px;
    }
    .udoc-ui-root .udoc-band-tag--footer {
        border-radius: 3px 3px 0 0;
    }

    /* A template's binding places (udoc:binding-places), in the page's colours
       whatever the theme, an indigo, darker for the binding place the caret
       is in: brackets, a [ and a ] around a binding place within a paragraph
       and a tall pair either side of one around whole paragraphs, the
       binding place the caret is in with its brackets stronger and the
       binding bar above its first line naming every binding place the caret
       is in. Under the selection, taking no press but the bar's. */
    .udoc-ui-root {
        --udoc-canvas-binding-marker: #6366f1;
        --udoc-canvas-binding-marker-current: #4338ca;
    }
    .udoc-ui-root .udoc-binding-places svg {
        position: absolute;
        top: 0;
        left: 0;
        width: 1px;
        height: 1px;
        overflow: visible;
        pointer-events: none;
    }
    /* The strokes' widths are BRACKET_STROKE and BRACKET_STROKE_CURRENT in
       strip-bindings.ts, which a binding bar stands over the top tick by. */
    .udoc-ui-root .udoc-binding-place-bracket {
        fill: none;
        stroke: var(--udoc-canvas-binding-marker);
        stroke-width: 1.5px;
        stroke-linejoin: miter;
    }
    .udoc-ui-root .udoc-binding-place-bracket--current {
        stroke: var(--udoc-canvas-binding-marker-current);
        stroke-width: 2px;
    }
    /* The binding bars: one over each binding place the caret is in, on top
       of its opening bracket, the one it stands in marked; stacked ones are
       joined to their binding places by a line. */
    .udoc-ui-root .udoc-binding-bars svg {
        position: absolute;
        top: 0;
        left: 0;
        width: 1px;
        height: 1px;
        overflow: visible;
        pointer-events: none;
    }
    .udoc-ui-root .udoc-binding-bar {
        position: absolute;
        max-width: 240px;
        padding: 1px 6px;
        border: none;
        border-radius: 3px 3px 0 0;
        background: var(--udoc-canvas-binding-marker);
        color: #fff;
        font-size: 11px;
        font-weight: 500;
        line-height: 16px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        cursor: pointer;
        pointer-events: auto;
    }
    /* A bar, and the line joining it to its binding place, in its opening
       bracket's colour: the stronger one where the bracket stands out. */
    .udoc-ui-root .udoc-binding-bar--strong {
        background: var(--udoc-canvas-binding-marker-current);
    }
    .udoc-ui-root .udoc-binding-bar--current {
        font-weight: 600;
    }
    .udoc-ui-root .udoc-binding-bar-leader {
        stroke: var(--udoc-canvas-binding-marker);
        stroke-width: 1px;
    }
    .udoc-ui-root .udoc-binding-bar-leader--strong {
        stroke: var(--udoc-canvas-binding-marker-current);
    }
    /* A binding place's popover, below its binding bar: its binding's fields,
       Remove and Done — the dialogs' fields and buttons in a panel of their
       own. */
    .udoc-ui-root .udoc-binding-place-popover {
        position: fixed;
        z-index: 1000;
        width: 260px;
        box-sizing: border-box;
        padding: 12px;
        background: var(--udoc-color-surface-container-highest);
        border: 1px solid var(--udoc-color-outline-variant);
        border-radius: 8px;
        box-shadow: var(--udoc-elevation-4);
        color: var(--udoc-color-on-surface);
    }
    .udoc-ui-root .udoc-binding-place-popover__header {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: -4px -4px 8px 0;
    }
    .udoc-ui-root .udoc-binding-place-popover__heading {
        flex: 1;
        min-width: 0;
        font-size: 13px;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .udoc-ui-root .udoc-binding-place-popover__fields {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .udoc-ui-root .udoc-binding-place-popover__check {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .udoc-ui-root .udoc-binding-place-popover__options {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 8px 0 0;
        padding: 0;
        border: 0;
        min-width: 0;
    }
    .udoc-ui-root .udoc-binding-place-popover__options[hidden] {
        display: none;
    }
    .udoc-ui-root .udoc-binding-place-popover__options > legend {
        padding: 0;
        margin-bottom: 4px;
    }
    .udoc-ui-root .udoc-binding-place-popover__option-row {
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
    }
    .udoc-ui-root .udoc-binding-place-popover__option {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 6px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    /* An option's bin, and what adds one: quiet icon buttons, as the Data
       panel's for an array's items. */
    .udoc-ui-root .udoc-binding-place-popover__remove-option,
    .udoc-ui-root .udoc-binding-place-popover__add {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        height: 24px;
        padding: 0;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--udoc-color-on-surface-variant);
        font: inherit;
        cursor: pointer;
    }
    .udoc-ui-root .udoc-binding-place-popover__remove-option {
        width: 24px;
    }
    .udoc-ui-root .udoc-binding-place-popover__add {
        padding: 0 6px 0 2px;
        color: var(--udoc-color-primary);
    }
    .udoc-ui-root .udoc-binding-place-popover__add[hidden] {
        display: none;
    }
    .udoc-ui-root .udoc-binding-place-popover__remove-option:hover:not(:disabled),
    .udoc-ui-root .udoc-binding-place-popover__add:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }
    .udoc-ui-root .udoc-binding-place-popover__remove-option:disabled {
        opacity: 0.38;
        cursor: default;
    }
    .udoc-ui-root .udoc-binding-place-popover__remove-option:focus-visible,
    .udoc-ui-root .udoc-binding-place-popover__add:focus-visible {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: -2px;
    }
    .udoc-ui-root .udoc-binding-place-popover__remove-option svg,
    .udoc-ui-root .udoc-binding-place-popover__add svg {
        width: 18px;
        height: 18px;
    }
    .udoc-ui-root .udoc-binding-place-popover__adding {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 2px;
    }
    .udoc-ui-root .udoc-binding-place-popover__footer {
        display: flex;
        justify-content: flex-end;
        margin-top: 12px;
    }
    /* Remove, the bin beside the title: as a dialog's close button is drawn. */
    .udoc-ui-root .udoc-binding-place-popover__remove {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--udoc-color-on-surface-variant);
        cursor: pointer;
    }
    .udoc-ui-root .udoc-binding-place-popover__remove:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }
    .udoc-ui-root .udoc-binding-place-popover__remove:focus-visible {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: -2px;
    }
    .udoc-ui-root .udoc-binding-place-popover__remove svg {
        width: var(--udoc-btn-glyph);
        height: var(--udoc-btn-glyph);
    }
    .udoc-ui-root .udoc-binding-bar:focus-visible {
        outline: 2px solid #fff;
        outline-offset: -2px;
    }

    /* A class of animation, in PowerPoint's colors for them: green to come in,
       amber to stress, red to go and blue to move. */
    :where(.udoc-ui-root) {
        --udoc-animation-entrance: #1e7e34;
        --udoc-animation-emphasis: #b26a00;
        --udoc-animation-exit: #c62828;
        --udoc-animation-path: #1a66c2;
    }
    :where(.udoc-ui-root.udoc-ui-dark) {
        --udoc-animation-entrance: #81c995;
        --udoc-animation-emphasis: #fbc15e;
        --udoc-animation-exit: #f28b82;
        --udoc-animation-path: #8ab4f8;
    }

    /* The Animation Panel, the right panel's Animation tab: a row per animation,
       its click, its class, what it plays on over its name and its bar, and its
       menu. The list scrolls, over the fields of those picked. */
    .udoc-ui-root .udoc-animation-panel {
        display: flex;
        flex-direction: column;
        height: 100%;
    }
    .udoc-ui-root .udoc-animation-panel__actions {
        display: flex;
        gap: 2px;
    }
    .udoc-ui-root .udoc-animation-panel__list {
        flex: 1;
        min-height: 96px;
        overflow-y: auto;
        padding: 4px 0;
        user-select: none;
        touch-action: pan-y;
    }
    .udoc-ui-root .udoc-animation-panel__list:focus-visible {
        outline: 2px solid var(--udoc-color-primary);
        outline-offset: -2px;
    }
    .udoc-ui-root .udoc-animation-panel__row {
        position: relative;
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        box-sizing: border-box;
        padding: 4px 8px 4px 4px;
        color: var(--udoc-color-on-surface);
        cursor: pointer;
    }
    .udoc-ui-root .udoc-animation-panel__row:hover {
        background-image: linear-gradient(var(--udoc-state-hover) 0 0);
    }
    .udoc-ui-root .udoc-animation-panel__row--selected {
        background-color: var(--udoc-state-selected);
        box-shadow: inset 0 0 0 1px var(--udoc-color-outline);
    }
    .udoc-ui-root .udoc-animation-panel__click {
        flex: none;
        width: 24px;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        text-align: right;
        color: var(--udoc-color-on-surface-variant);
    }
    .udoc-ui-root .udoc-animation-panel__icon {
        flex: none;
        display: flex;
    }
    .udoc-ui-root :is(.udoc-animation-panel__icon, .udoc-animation-panel__trigger) svg {
        width: var(--udoc-btn-glyph);
        height: var(--udoc-btn-glyph);
    }
    .udoc-ui-root .udoc-animation-panel__icon--entrance {
        color: var(--udoc-animation-entrance);
    }
    .udoc-ui-root .udoc-animation-panel__icon--emphasis {
        color: var(--udoc-animation-emphasis);
    }
    .udoc-ui-root .udoc-animation-panel__icon--exit {
        color: var(--udoc-animation-exit);
    }
    .udoc-ui-root .udoc-animation-panel__icon--path {
        color: var(--udoc-animation-path);
    }
    .udoc-ui-root .udoc-animation-panel__text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
    }
    .udoc-ui-root :is(.udoc-animation-panel__target, .udoc-animation-panel__preset) {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        line-height: 1.4;
    }
    .udoc-ui-root .udoc-animation-panel__target {
        font-size: 13px;
        text-align: start;
    }
    .udoc-ui-root .udoc-animation-panel__how {
        display: flex;
        gap: 8px;
        font-size: 11px;
        color: var(--udoc-color-on-surface-variant);
    }
    .udoc-ui-root .udoc-animation-panel__preset {
        flex: 1;
        min-width: 0;
    }
    .udoc-ui-root .udoc-animation-panel__time {
        flex: none;
        line-height: 1.4;
        font-variant-numeric: tabular-nums;
    }
    /* When it plays, from its click at the left, to one scale for the slide. */
    .udoc-ui-root .udoc-animation-panel__track {
        position: relative;
        height: 4px;
        margin: 3px 0 2px;
        border-radius: 2px;
        background: var(--udoc-state-hover);
    }
    .udoc-ui-root .udoc-animation-panel__bar {
        position: absolute;
        inset-block: 0;
        left: min(var(--udoc-animation-begin), 100% - 4px);
        width: max(var(--udoc-animation-length), 4px);
        max-width: calc(100% - min(var(--udoc-animation-begin), 100% - 4px));
        border-radius: 2px;
        background: var(--udoc-color-on-surface-variant);
    }
    .udoc-ui-root .udoc-animation-panel__bar--entrance {
        background: var(--udoc-animation-entrance);
    }
    .udoc-ui-root .udoc-animation-panel__bar--emphasis {
        background: var(--udoc-animation-emphasis);
    }
    .udoc-ui-root .udoc-animation-panel__bar--exit {
        background: var(--udoc-animation-exit);
    }
    .udoc-ui-root .udoc-animation-panel__bar--path {
        background: var(--udoc-animation-path);
    }
    .udoc-ui-root .udoc-animation-panel__bar--open {
        -webkit-mask-image: linear-gradient(to right, #000 40%, transparent);
        mask-image: linear-gradient(to right, #000 40%, transparent);
    }
    /* A row's menu shows with the pointer on it, or while it is picked. */
    .udoc-ui-root .udoc-animation-panel__menu {
        flex: none;
        opacity: 0;
    }
    .udoc-ui-root
        :is(.udoc-animation-panel__row:hover, .udoc-animation-panel__row--selected)
        .udoc-animation-panel__menu {
        opacity: 1;
    }
    @media (hover: none) {
        .udoc-ui-root .udoc-animation-panel__menu {
            opacity: 1;
        }
    }
    /* Where rows dragged land. */
    .udoc-ui-root :is(.udoc-animation-panel__row--drop-before, .udoc-animation-panel__row--drop-after)::after {
        content: "";
        position: absolute;
        left: 8px;
        right: 8px;
        height: 2px;
        background: var(--udoc-color-primary);
        pointer-events: none;
    }
    .udoc-ui-root .udoc-animation-panel__row--drop-before::after {
        top: -1px;
    }
    .udoc-ui-root .udoc-animation-panel__row--drop-after::after {
        bottom: -1px;
    }
    .udoc-ui-root .udoc-animation-panel__list--dragging,
    .udoc-ui-root .udoc-animation-panel__list--dragging .udoc-animation-panel__row {
        cursor: grabbing;
    }
    /* The heading over the animations a shape's click plays. */
    .udoc-ui-root .udoc-animation-panel__trigger {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 8px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 600;
        color: var(--udoc-color-on-surface-variant);
    }
    .udoc-ui-root .udoc-animation-panel__trigger span {
        display: flex;
        overflow-wrap: anywhere;
    }
    .udoc-ui-root .udoc-animation-panel__list--disabled .udoc-animation-panel__row {
        opacity: var(--udoc-state-disabled-opacity);
        cursor: default;
    }
    .udoc-ui-root .udoc-animation-panel__list--disabled .udoc-animation-panel__row:hover {
        background-image: none;
    }
    .udoc-ui-root .udoc-animation-panel__notice {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        padding: 12px;
        font-size: 12px;
        line-height: 1.4;
        color: var(--udoc-color-on-surface-variant);
        border-bottom: 1px solid var(--udoc-color-outline-variant);
    }
    .udoc-ui-root .udoc-animation-panel__notice .udoc-btn {
        margin-left: -8px;
    }

    /* When those picked play, under the list: a name and a field a row. */
    .udoc-ui-root .udoc-animation-timing {
        --udoc-btn-h: 28px;
        flex: none;
        display: grid;
        grid-template-columns: fit-content(45%) minmax(0, 1fr);
        align-items: center;
        gap: 6px 12px;
        padding: 10px 12px 12px;
        border-top: 1px solid var(--udoc-color-outline-variant);
        font-size: 12px;
        color: var(--udoc-color-on-surface);
    }
    .udoc-ui-root .udoc-animation-timing[hidden] {
        display: none;
    }
    .udoc-ui-root .udoc-animation-timing__heading {
        grid-column: 1 / -1;
        font-weight: 600;
        color: var(--udoc-color-on-surface-variant);
    }
    .udoc-ui-root .udoc-animation-timing__label {
        overflow-wrap: anywhere;
    }
    .udoc-ui-root .udoc-animation-timing .udoc-format__check {
        grid-column: 1 / -1;
    }
    .udoc-ui-root .udoc-animation-timing__seconds {
        width: 100%;
        margin: 0;
    }
    .udoc-ui-root .udoc-animation-timing__seconds input {
        text-align: start;
    }
    .udoc-ui-root .udoc-animation-timing__seconds--disabled {
        opacity: var(--udoc-state-disabled-opacity);
        cursor: default;
    }

    /* The marks on a slide's animated shapes (udoc:animation-marks), in the page's
       colors whatever the theme: a column of the clicks they play at, ending at
       the shape's top-left corner, or a row of a paragraph's, ending at its first
       line, those picked filled in. */
    .udoc-ui-root .udoc-animation-marks {
        position: absolute;
        right: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
    }
    .udoc-ui-root .udoc-animation-marks--row {
        flex-direction: row;
    }
    .udoc-ui-root .udoc-animation-mark {
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 18px;
        height: 18px;
        box-sizing: border-box;
        padding: 0 4px;
        border: 1px solid #7f7f7f;
        border-radius: 3px;
        background: #ffffff;
        color: #1f1f1f;
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        cursor: pointer;
        pointer-events: auto;
    }
    .udoc-ui-root .udoc-animation-mark svg {
        width: 12px;
        height: 12px;
        margin: 0 -2px;
    }
    .udoc-ui-root .udoc-animation-mark:hover {
        border-color: #1f1f1f;
    }
    .udoc-ui-root :is(.udoc-animation-mark--selected, .udoc-animation-mark--selected:hover) {
        background: #2b2b2b;
        border-color: #ffffff;
        color: #ffffff;
    }

    /* The paths a slide's shapes move along (udoc:motion-paths), under those marks
       and in the page's colors too: a line that a white one keeps clear of the
       slide, in the selection's blue for the animations picked. */
    .udoc-ui-root .udoc-motion-paths {
        position: absolute;
        top: 0;
        left: 0;
        width: 1px;
        height: 1px;
        overflow: visible;
        color: #5f5f5f;
    }
    /* One being drawn takes every press over the slide, the others faint under it. */
    .udoc-ui-root .udoc-motion-paths__cover {
        fill: transparent;
        pointer-events: all;
        cursor: crosshair;
        touch-action: none;
    }
    .udoc-ui-root:has(.udoc-motion-paths__cover) .udoc-motion-paths:not(:has(.udoc-motion-paths__cover)) {
        opacity: 0.35;
    }
    .udoc-ui-root .udoc-motion-path--selected {
        color: var(--udoc-canvas-selection);
    }
    .udoc-ui-root :is(.udoc-motion-path__line, .udoc-motion-path__halo, .udoc-motion-path__hit) {
        fill: none;
        stroke-linejoin: round;
    }
    .udoc-ui-root .udoc-motion-path__halo {
        stroke: rgb(255 255 255 / 0.8);
        stroke-width: 4px;
    }
    .udoc-ui-root .udoc-motion-path__line {
        stroke: currentcolor;
        stroke-width: 1.5px;
        stroke-dasharray: 5 3;
    }
    .udoc-ui-root :is(.udoc-motion-path__start, .udoc-motion-path__arrow) {
        fill: currentcolor;
        stroke: #ffffff;
        stroke-width: 1px;
    }
    .udoc-ui-root .udoc-motion-path__hit {
        stroke: transparent;
        stroke-width: 12px;
        pointer-events: stroke;
        cursor: pointer;
    }
    .udoc-ui-root :is(.udoc-motion-path__ghost, .udoc-motion-path__box) {
        fill: none;
        stroke: currentcolor;
        stroke-width: 1px;
        opacity: 0.6;
    }
    .udoc-ui-root .udoc-motion-path__handle {
        pointer-events: auto;
        touch-action: none;
    }
    .udoc-ui-root .udoc-motion-path__handle-hit {
        fill: transparent;
    }
    .udoc-ui-root .udoc-motion-path__knob {
        fill: #ffffff;
        stroke: var(--udoc-canvas-selection);
        stroke-width: 1.5px;
    }

    /* Forced colors, as in udoc-ui's sheet: what is selected is filled, and a swatch keeps
       its color. The slide picker's cell is named with its base class too, to outweigh the
       rule for its focus ring. */
    @media (forced-colors: active) {
        .udoc-ui-root {
            --udoc-animation-entrance: CanvasText !important;
            --udoc-animation-emphasis: CanvasText !important;
            --udoc-animation-exit: CanvasText !important;
            --udoc-animation-path: CanvasText !important;
        }
        .udoc-ui-root
            :is(
                .udoc-slide-picker__cell.udoc-slide-picker__cell--current,
                .udoc-page-modal__orient-btn--selected,
                .udoc-animation-panel__row--selected,
                .udoc-animation-mark--selected,
                .udoc-binding-bar--current
            ) {
            --udoc-color-on-surface: HighlightText;
            --udoc-color-on-surface-variant: HighlightText;
            --udoc-color-primary: HighlightText;
            --udoc-animation-entrance: HighlightText;
            --udoc-animation-emphasis: HighlightText;
            --udoc-animation-exit: HighlightText;
            --udoc-animation-path: HighlightText;
            forced-color-adjust: none;
            background-color: Highlight;
            box-shadow: none;
            color: HighlightText;
            outline-color: HighlightText;
            outline-offset: -4px;
        }
        .udoc-ui-root :is(.udoc-table-picker__cell--lit, .udoc-ui__drop-caret) {
            background: Highlight;
        }
        .udoc-ui-root .udoc-page-modal__apply {
            forced-color-adjust: none;
        }
        .udoc-ui-root :is(.udoc-format__tile, .udoc-format__stops) {
            forced-color-adjust: none;
            border-color: CanvasText;
        }
        /* The marks on a page, and what is drawn as a mask over the text's color. */
        .udoc-ui-root
            :is(
                .udoc-ui__rotate-handle,
                .udoc-ui__adjust-handle,
                .udoc-ui__object-anchor,
                .udoc-crop,
                .udoc-font-specimen,
                .udoc-equation__picture
            ) {
            forced-color-adjust: none;
        }
    }
`;
