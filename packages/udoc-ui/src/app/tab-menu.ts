// A tab the toolbar shows as a menu, its commands as the menu's rows.

import type { CommandContext, CommandDef, MenuItem, RowHeading } from "./commands.js";
import type { Message } from "./i18n/index.js";
import type { ToolbarTab, UIState } from "./state.js";

/**
 * The rows of `tab`, a {@link ToolbarTab.menu} tab, as its menu shows them, a
 * divider between their commands' groups but between two rows of segments:
 *
 * - the commands of a group with a heading in `headings` (`ROW_HEADINGS`) are
 *   one row of segments under it,
 *   by name where the ribbon names them (Pages and Pageless) and by glyph
 *   where it doesn't (Rotate View Left and Right); a toggle's segment is
 *   pressed while it is;
 * - a menu of a setting's choices (Page Layout's) is one row of them, under
 *   its group's heading, or else its own name and glyph;
 * - any other toggle (Formatting Marks) is a switch, which keeps the menu open;
 * - an action (Presenter View) is a row that runs it;
 * - any other menu (the slide show's From Beginning and From Current Slide)
 *   is its own rows, in place.
 *
 * A command the host disabled is left out. `state` gives the state as the rows
 * read it, at their build and at each rebuild a switch or a segment makes.
 */
export function tabMenuItems(
    tab: ToolbarTab<string>,
    commandOf: (id: string) => CommandDef<string> | undefined,
    headings: Readonly<Record<string, RowHeading>>,
    state: () => UIState,
): MenuItem<string>[] {
    const items: MenuItem<string>[] = [];
    let group: string | undefined;
    // The segments of the row a group's first command opened, which the rest
    // of the group join.
    let row: MenuItem<string>[] | null = null;
    for (const id of tab.commands) {
        const def = commandOf(id);
        if (!def || state().disabledCommands.has(id)) continue;
        const live = (c: CommandContext): boolean => def.enabledWhen(c) && (!c.standIn || def.whileStandIn === true);
        const shown = (item: MenuItem<string>): MenuItem<string> =>
            def.shownWhen ? { ...item, shownWhen: both(def.shownWhen, item) } : item;
        const action = { kind: "command", id } as const;
        const run = def.run;
        const heading = headings[def.group];
        if (heading !== undefined && (run.kind === "toggle" || run.kind === "action")) {
            const segment = shown({
                action,
                label: def.label,
                ...(def.labeled !== true && { icon: def.icon }),
                enabledWhen: live,
                ...(run.kind === "toggle" && { activeWhen: () => run.pressed(state()) }),
            });
            if (row !== null && def.group === group) {
                row.push(segment);
                continue;
            }
            const segments = [segment];
            row = segments;
            add(def.group, [segmentRow(heading, segments)]);
            continue;
        }
        row = null;
        const rows: MenuItem<string>[] = [];
        const plain = { action, label: def.label, icon: def.icon, enabledWhen: live };
        switch (run.kind) {
            case "toggle":
                rows.push({ ...plain, checked: () => run.pressed(state()), keepsOpen: true });
                break;
            case "action":
                rows.push({ ...plain, ...run.current?.(state()) });
                break;
            case "menu": {
                const menu = (typeof run.menu === "function" ? run.menu(state()) : run.menu).map((item) => ({
                    ...item,
                    enabledWhen: (c: CommandContext) => live(c) && item.enabledWhen(c),
                }));
                if (menu.every((item) => item.activeWhen)) {
                    rows.push(segmentRow(heading ?? { label: def.label, icon: def.icon }, menu));
                } else {
                    rows.push(...menu);
                }
                break;
            }
        }
        add(def.group, rows.map(shown));
    }
    return items;

    /** Add `rows`, of commands of `of`, a divider above them where they start a
     *  group, but between two rows of segments, which their headings part. */
    function add(of: string, rows: MenuItem<string>[]): void {
        const [first] = rows;
        if (!first) return;
        const headed = first.segments !== undefined && items.at(-1)?.segments !== undefined;
        if (group !== undefined && of !== group && !headed) rows[0] = { ...first, separatorBefore: true };
        group = of;
        items.push(...rows);
    }
}

/** A row of `segments` under `heading`, live while any of them is. */
function segmentRow(
    heading: { label: Message<string>; icon: string },
    segments: readonly MenuItem<string>[],
): MenuItem<string> {
    return { ...heading, segments, enabledWhen: (c) => segments.some((segment) => segment.enabledWhen(c)) };
}

/** A row's `shownWhen` and its command's, both. */
function both(shown: (c: CommandContext) => boolean, item: MenuItem<string>): (c: CommandContext) => boolean {
    return (c) => shown(c) && (item.shownWhen?.(c) ?? true);
}
