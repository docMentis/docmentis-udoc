/**
 * A tab shown as a menu: a group with a heading one row of segments, a menu of
 * a setting's choices another, other toggles switches, actions rows and other
 * menus their rows in place, a divider between groups but between rows of
 * segments.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { CommandContext, CommandDef, MenuItem, RowHeading } from "../../src/app/commands.ts";
import type { ToolbarTab, UIState } from "../../src/app/state.ts";
import { tabMenuItems } from "../../src/app/tab-menu.ts";

const ready = { ready: true, standIn: false } as CommandContext;
const live = () => true;

const state = (scrollMode: "spread" | "continuous", marks: boolean, disabled: string[] = []): UIState =>
    ({ scrollMode, showFormattingMarks: marks, disabledCommands: new Set(disabled) }) as unknown as UIState;

const command = (id: string, group: string, run: CommandDef<string>["run"], labeled = false): CommandDef<string> => ({
    id,
    label: `command.${id}`,
    icon: `<${id}/>`,
    group,
    ...(labeled && { labeled: true }),
    run,
    enabledWhen: live,
});
const toggle = (pressed: (s: UIState) => boolean, segment = false): CommandDef<string>["run"] => ({
    kind: "toggle",
    ...(segment && { cluster: "segment" as const }),
    pressed,
    press: () => {},
});
const action: CommandDef<string>["run"] = { kind: "action", press: () => {} };

const COMMANDS: Record<string, CommandDef<string>> = {
    singleScroll: command(
        "singleScroll",
        "scroll",
        toggle((s) => s.scrollMode === "spread", true),
        true,
    ),
    continuousScroll: command(
        "continuousScroll",
        "scroll",
        toggle((s) => s.scrollMode === "continuous", true),
        true,
    ),
    pageLayout: {
        ...command("pageLayout", "layout", {
            kind: "menu",
            menu: [
                {
                    action: { kind: "setLayoutMode", mode: "singlePage" },
                    label: "one",
                    icon: "<one/>",
                    enabledWhen: live,
                    activeWhen: live,
                },
                {
                    action: { kind: "setLayoutMode", mode: "doublePage" },
                    label: "two",
                    icon: "<two/>",
                    enabledWhen: () => false,
                    activeWhen: () => false,
                },
            ],
        }),
        enabledWhen: (c) => c.ready,
    },
    rotateViewLeft: command("rotateViewLeft", "rotate", action),
    rotateViewRight: command("rotateViewRight", "rotate", action),
    formattingMarks: command(
        "formattingMarks",
        "show",
        toggle((s) => s.showFormattingMarks),
    ),
    slideShow: command("slideShow", "slideShowStart", {
        kind: "menu",
        menu: [{ action: { kind: "startSlideShow", fromCurrent: false }, label: "from start", enabledWhen: live }],
    }),
    presenterView: command("presenterView", "slideShowStart", action),
};

const tab = (commands: string[]): ToolbarTab<string> => ({
    id: "view",
    label: "ribbon.view",
    icon: "<view/>",
    commands,
    menu: "start",
});
const VIEW = tab([
    "singleScroll",
    "continuousScroll",
    "pageLayout",
    "rotateViewLeft",
    "rotateViewRight",
    "formattingMarks",
    "unknown",
]);

const HEADINGS: Record<string, RowHeading> = {
    scroll: { label: "commandGroup.scroll", icon: "<scrolling/>" },
    layout: { label: "command.pageLayout", icon: "<layout/>" },
    rotate: { label: "commandGroup.rotate", icon: "<rotate/>" },
};

const rows = (s: UIState, of = VIEW): MenuItem<string>[] =>
    tabMenuItems(
        of,
        (id) => COMMANDS[id],
        HEADINGS,
        () => s,
    );

test("a group with a heading is one row of segments, by name where the ribbon names them", () => {
    const [scroll] = rows(state("continuous", false));
    assert.equal(scroll?.label, "commandGroup.scroll");
    assert.equal(scroll?.icon, "<scrolling/>", "the heading's own glyph");
    const [single, continuous] = scroll?.segments ?? [];
    assert.deepEqual(single?.action, { kind: "command", id: "singleScroll" });
    assert.equal(single?.icon, undefined, "a labeled command shows its name");
    assert.equal(single?.activeWhen?.(ready), false);
    assert.equal(continuous?.activeWhen?.(ready), true);
});

test("a group's actions are segments by glyph, pressed by none", () => {
    const rotate = rows(state("spread", false))[2];
    assert.equal(rotate?.label, "commandGroup.rotate");
    assert.deepEqual(
        rotate?.segments?.map((segment) => [segment.icon, segment.activeWhen]),
        [
            ["<rotateViewLeft/>", undefined],
            ["<rotateViewRight/>", undefined],
        ],
    );
});

test("a menu of a setting's choices is one row of them under its group's heading, live where both are", () => {
    const layout = rows(state("spread", false))[1];
    assert.equal(layout?.label, "command.pageLayout");
    const [one, two] = layout?.segments ?? [];
    assert.equal(one?.enabledWhen(ready), true);
    assert.equal(one?.enabledWhen({ ...ready, ready: false }), false, "the command's own gate");
    assert.equal(two?.enabledWhen(ready), false, "the choice's own gate");
    assert.equal(layout?.enabledWhen(ready), true, "the row, while any choice is");
});

test("another toggle is a switch, which keeps the menu open and reads the state as it is", () => {
    let s = state("spread", false);
    const marks = tabMenuItems(
        VIEW,
        (id) => COMMANDS[id],
        HEADINGS,
        () => s,
    ).at(-1);
    assert.equal(marks?.label, "command.formattingMarks");
    assert.equal(marks?.keepsOpen, true);
    assert.equal(marks?.checked?.(ready), false);
    s = state("spread", true);
    assert.equal(marks?.checked?.(ready), true, "a rebuild reads the state the switch made");
});

test("any other menu is its rows in place, and an action a row", () => {
    const shown = rows(state("spread", false), tab(["slideShow", "presenterView"]));
    assert.deepEqual(
        shown.map((row) => [row.label, row.segments]),
        [
            ["from start", undefined],
            ["command.presenterView", undefined],
        ],
    );
});

test("a divider goes between groups but between rows of segments, and an unknown command is left out", () => {
    assert.deepEqual(
        rows(state("spread", false)).map((row) => [row.label, row.separatorBefore === true]),
        [
            ["commandGroup.scroll", false],
            ["command.pageLayout", false],
            ["commandGroup.rotate", false],
            ["command.formattingMarks", true],
        ],
    );
});

test("a command the host disabled is left out, and none runs while a stand-in shows", () => {
    const shown = rows(state("spread", false, ["pageLayout", "rotateViewLeft"]));
    assert.deepEqual(
        shown.map((row) => [row.label, row.segments?.length]),
        [
            ["commandGroup.scroll", 2],
            ["commandGroup.rotate", 1],
            ["command.formattingMarks", undefined],
        ],
    );
    assert.equal(shown[0]?.segments?.[0]?.enabledWhen({ ...ready, standIn: true }), false);
});
