// The Format panel as edit mode opens it: from the ends of the Fill, Line, Effects
// and Shading menus, and a deck's Background; and the Effects menu, the quick choices
// of what the panel edits in full.

import type { CommandDef, ExtensionPanel, MenuItem, UIState } from "@docmentis/udoc-ui/internal";
import { allowsEdit, drawingProperties, panelOpenable } from "@docmentis/udoc-ui/internal";
import { createFormatPanel } from "./components/FormatPanel.js";
import type { FormatPanel, FormatSection } from "./components/FormatPanel.js";
import { accentPaint, atOpacity } from "./components/paint-fields.js";
import type { EditHost } from "./edit-client.js";
import { EFFECT_PARTS, effectChoice, effectChoices, withEffect } from "./effects-edit.js";
import type { EffectChoice, EffectPart } from "./effects-edit.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import { ICON_FORMAT_PANEL } from "./icons.js";
import { editAction } from "./menu-action.js";
import type { EditMenuAction } from "./menu-action.js";
import { themeIn } from "./paint.js";
import type { PaintMemory } from "./paint.js";
import { changeShapes } from "./shape-edits.js";
import { editState } from "./state.js";
import { threeDChoices } from "./three-d-choices.js";
import { THREE_D_PARTS, threeDChoice, threeDOf, withThreeD } from "./three-d-edit.js";
import type { ThreeDPart } from "./three-d-edit.js";
import type { EditTools } from "./tools.js";

/** The Format panel, open or not. */
export interface Format {
    /** Whether the panel opens: not where the page hides the right panel. */
    openable(): boolean;
    /** Open the panel at `section`. */
    open(section: FormatSection): void;
    /** Build it, as it opens. */
    create(): FormatPanel;
}

/** The Format panel over `host`. */
export function createFormat(host: EditHost, i18n: I18n, memory: PaintMemory): Format {
    // Its sections open, as they were left.
    const expanded = new Set<FormatSection>(["fill", "line"]);
    let panel: FormatPanel | null = null;
    // The section to reveal once it is built, as the shell does in its own time.
    let asked: FormatSection | null = null;
    return {
        openable: () => panelOpenable(host.store.getState(), "format"),
        open(section) {
            expanded.add(section);
            host.store.dispatch({ type: "OPEN_PANEL", panel: "format" });
            if (panel) panel.reveal(section);
            else asked = section;
        },
        create() {
            const made = createFormatPanel(host, i18n, memory, expanded);
            panel = made;
            if (asked) made.reveal(asked);
            asked = null;
            return {
                ...made,
                destroy() {
                    if (panel === made) panel = null;
                    made.destroy();
                },
            };
        },
    };
}

/** The Format panel, a tab of the right panel. */
export function formatPanel(tools: () => EditTools): ExtensionPanel {
    return { id: "format", label: "format.title", create: () => tools().format.create() };
}

/** The Format Panel command, which opens and closes it, live whatever is selected, as
 *  the panel is, where it is `openable`. */
export function formatPanelCommand(openable: () => boolean): CommandDef<MessageKey> {
    return {
        id: "formatPanel",
        label: "command.formatPanel",
        icon: ICON_FORMAT_PANEL,
        group: "formatPanel",
        run: {
            kind: "toggle",
            pressed: (state) => state.activePanel === "format",
            press: (store) => store.dispatch({ type: "TOGGLE_PANEL", panel: "format" }),
        },
        enabledWhen: openable,
    };
}

/** Give the shapes selected the choice of `value` for `part` of their effects. */
export function pickEffect(host: EditHost, part: EffectPart, value: string): Promise<void> {
    const accent = atOpacity(accentPaint(themeIn(host.store.getState())), 0.4).color;
    return changeShapes(host, ({ effects }) =>
        effects ? { effects: withEffect(effects.value, part, value, accent) } : {},
    );
}

/** Give the shapes selected the choice of `value` for `part` of their 3-D. */
export function pickThreeD(host: EditHost, part: ThreeDPart, value: string): Promise<void> {
    return changeShapes(host, ({ threeD }) => (threeD ? { threeD: withThreeD(threeD.value, part, value) } : {}));
}

/** The Effects menu: each effect's choices, and the bevel's and the 3-D rotation's, the
 *  one the shapes have marked, over the panel's, where that opens. */
export function effectsMenu(state: UIState): MenuItem<MessageKey>[] {
    const shape = drawingProperties(editState(state).selectionProperties)?.shape;
    const { effects, scene3d, shape3d } = shape ?? {};
    const threeD =
        typeof scene3d === "object" && typeof shape3d === "object" ? threeDOf(scene3d.value, shape3d.value) : null;
    const submenu = (
        label: MessageKey,
        edit: "setShapeEffects" | "setShape3d",
        choices: readonly EffectChoice[],
        has: string | null,
        action: (value: string) => EditMenuAction,
    ): MenuItem<MessageKey> => {
        const enabledWhen: MenuItem["enabledWhen"] = (c) => allowsEdit(c.selection, `shape.${edit}`);
        return {
            label,
            enabledWhen,
            submenu: choices.map(({ value, label }) => ({
                label,
                enabledWhen,
                activeWhen: () => value === has,
                action: editAction(action(value)),
            })),
        };
    };
    return [
        ...EFFECT_PARTS.map(({ part, label }) => {
            const has = typeof effects === "object" ? effectChoice(part, effects.value) : null;
            const action = (value: string) => ({ kind: "pickEffect", part, value }) as const;
            return submenu(label, "setShapeEffects", effectChoices(part), has, action);
        }),
        // Depth and contour show little until a shape is turned: the panel has them.
        ...THREE_D_PARTS.filter(({ part }) => part === "bevel" || part === "rotation").map(({ part, label }) => {
            const has = threeD && threeDChoice(part, threeD);
            const action = (value: string) => ({ kind: "pickThreeD", part, value }) as const;
            return submenu(label, "setShape3d", threeDChoices(part), has, action);
        }),
        ...(panelOpenable(state, "format")
            ? [
                  {
                      label: "format.moreEffects",
                      enabledWhen: (c) => allowsEdit(c.selection, "shape.setShapeEffects"),
                      separatorBefore: true,
                      action: editAction({ kind: "openFormat", section: "shadow" }),
                  } satisfies MenuItem<MessageKey>,
              ]
            : []),
    ];
}
