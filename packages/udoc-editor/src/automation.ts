// A deck's or a Word document's Automation tab's commands: Template, which
// makes a plain one a template, turning the tags in its text into binding
// places, or a template plain again, its binding places written back as tags;
// Variable, Repeat,
// Condition and Choice, which each make a binding place of the selection —
// around what a range holds, or at a caret one holding its placeholder, the
// engine choosing a span or a block by the selection, Condition of whole
// shapes selected too, and Repeat, Condition and Choice of the run of whole
// slides selected — and open its popover on a path made up for the author
// to type over, a variable inside a repeat's its item, and a repeat within a
// paragraph separating its items as a list in the UI's language does
// (list-separators.ts); Data, which shows or
// hides the right panel's Data tab, what the text binds; Preview, which
// shows the template filled with its sample data in place of it, or the
// template again (automation-preview.ts); Generate, which fills a copy of the
// template with the data the author gives and downloads it
// (automation-generate.ts); and an instance's Binding Markup, which shows its
// binding places as a template's always show, and Refresh, which fills it again
// in place from the data given.
import { allowsEdit, allowsTextEdit, automates } from "@docmentis/udoc-ui/internal";
import type { CommandContext, CommandDef } from "@docmentis/udoc-ui/internal";
import type { Automation, Binding, ShapeBinding } from "@docmentis/udoc-wasm";
import type { CurrentBindingPlace } from "./automation-binding-places.js";
import type { AutomationPreview } from "./automation-preview.js";
import type { EditHost } from "./edit-client.js";
import type { MessageKey } from "./i18n/index.js";
import { listSeparators } from "./list-separators.js";
import {
    ICON_DATA_PANEL,
    ICON_GENERATE,
    ICON_INSERT_CHOICE,
    ICON_INSERT_CONDITION,
    ICON_INSERT_REPEAT,
    ICON_INSERT_VARIABLE,
    ICON_PREVIEW,
    ICON_REFRESH,
    ICON_BINDING_MARKUP,
    ICON_TEMPLATE,
} from "./icons.js";
import { bindingMarkupShown, editState, updateEditState } from "./state.js";

/** A variable, its path made up for the author to type over. */
const NEW_VARIABLE: Binding = { variable: { path: "value" } };

/** A repeat, its item `item` over `items`. */
const NEW_REPEAT = { repeat: { item: "item", path: "items" } } satisfies Binding;

/** A repeat made in text: within a paragraph, its items separated as a list
 *  in `locale` separates them — "A, B and C" — which the engine drops from one
 *  made around whole paragraphs. Slides and rows take no separators. */
function newRepeatInText(locale: string): Binding {
    return { repeat: { ...NEW_REPEAT.repeat, ...listSeparators(locale) } };
}

/** A condition on `flag`. */
const NEW_CONDITION: Binding = { condition: { not: false, path: "flag" } };

/** A choice by `option`, which the engine makes holding its options. */
const NEW_CHOICE: Binding = { choice: { path: "option" } };

/** What edit mode lends the tab of a template's binding places: the binding
 *  places the caret is in, finding the binding place a new binding made, and
 *  opening its popover. */
export interface BindingPlaceEditing {
    /** The binding places the caret is in, outermost first. */
    around(): readonly CurrentBindingPlace[];
    /** The ids of the deck's slide binding places, as last read. */
    slideBindingPlaces(): ReadonlySet<string>;
    /** Open the popover of the slide binding place of `binding`'s kind a bind
     *  just made — one not among `before` — once the thumbnails bracket it. */
    editSlides(binding: Binding, before: ReadonlySet<string>): Promise<void>;
    /** Open the popover of the innermost binding place the caret is in whose
     *  binding is of `binding`'s kind, once the overlay has read it. */
    edit(binding: Binding): Promise<void>;
}

/** The kind of a binding: `variable` … `choice`, and `option` or `otherwise`
 *  for a choice's. */
export function bindingKind(binding: Binding): string {
    return Object.keys(binding)[0]!;
}

/** The binding places the caret is in whose binding is of `binding`'s kind. */
export function bindingPlacesOfKind(
    bindingPlaces: readonly CurrentBindingPlace[],
    binding: Binding,
): CurrentBindingPlace[] {
    const kind = bindingKind(binding);
    return bindingPlaces.filter((bindingPlace) => bindingKind(bindingPlace.geometry.binding) === kind);
}

/** Whether `automation` makes its document a template. */
function isTemplate(automation: Automation | null): boolean {
    return automation !== null && "template" in automation.role;
}

/** Whether `automation` makes its document an instance. */
function isInstance(automation: Automation | null): boolean {
    return automation !== null && "instance" in automation.role;
}

/** Whether the open deck or Word document is an instance, filled from a
 *  template. */
function instance(c: CommandContext): boolean {
    return c.ready && automates(c.docType) && isInstance(c.automation);
}

/** Whether the open deck or Word document is a template, ready to be written. */
function template(c: CommandContext): boolean {
    return c.ready && automates(c.docType) && isTemplate(c.automation);
}

/** Whether the open deck or Word document is a template or an instance: one
 *  with binding places. */
function automated(c: CommandContext): boolean {
    return c.ready && automates(c.docType) && c.automation !== null;
}

/** Make the open deck or Word document a template, or a template plain again,
 *  one undo step. An instance: nothing. */
async function toggleTemplate(host: EditHost): Promise<void> {
    const automation = host.store.getState().automation;
    if (automation !== null && !isTemplate(automation)) return;
    const command = automation === null ? "makeTemplate" : "makePlain";
    await host.commit(() => host.client.execute({ automation: command }));
}

/** `binding` as made where the selection is, in `around`, the binding places it
 *  is in: a variable inside a repeat names the innermost repeat's item, which
 *  each copy of the repeat shows its own of. */
function madeIn(binding: Binding, around: readonly CurrentBindingPlace[]): Binding {
    if (typeof binding === "string" || !("variable" in binding)) return binding;
    const repeats = around.flatMap(({ geometry }) =>
        typeof geometry.binding !== "string" && "repeat" in geometry.binding ? [geometry.binding.repeat] : [],
    );
    const repeat = repeats.at(-1);
    return repeat ? { variable: { ...binding.variable, path: repeat.item } } : binding;
}

/** Make a binding place of the selection binding `binding`, one undo step —
 *  of the run of the slides selected, where `slides` says the binding binds
 *  them and they take it; of the run of a table's whole rows selected, where
 *  `rows` says so; of the whole shapes selected, where `shapes` says so; else
 *  of the text selected, binding `inText` — then open its popover for the
 *  author to bind it as they mean. */
async function insertBinding(
    host: EditHost,
    bindingPlaces: BindingPlaceEditing,
    binding: Binding,
    { shapes, slides, rows }: Takes,
    inText: Binding,
): Promise<void> {
    const caps = host.store.getState().selectionCaps;
    if (slides && allowsEdit(caps, "slide.bindSlides")) {
        const before = bindingPlaces.slideBindingPlaces();
        await host.commit(() => host.client.executeOnSelection({ family: "slide", kind: "bindSlides", binding }));
        await bindingPlaces.editSlides(binding, before);
        return;
    }
    if (rows && allowsEdit(caps, "table.bindRows")) {
        await host.commit(() => host.client.executeOnSelection({ family: "table", kind: "bindRows", binding }));
        await bindingPlaces.edit(binding);
        return;
    }
    const made = madeIn(inText, bindingPlaces.around());
    // A shape takes a condition alone, so far.
    const shapeBinding: ShapeBinding | null = "condition" in made ? { condition: made.condition } : null;
    const ofShapes = shapes && allowsEdit(caps, "shape.bindShapes");
    await host.commit(() =>
        host.client.executeOnSelection(
            ofShapes && shapeBinding
                ? { family: "shape", kind: "bindShapes", binding: shapeBinding }
                : { family: "text", kind: "bindText", binding: made },
        ),
    );
    await bindingPlaces.edit(made);
}

/** What a binding binds beside text: whole shapes, whole slides, and whole
 *  rows of a table. */
interface Takes {
    readonly shapes: boolean;
    readonly slides: boolean;
    readonly rows: boolean;
}

/** The command making a binding place of the selection binding `binding`,
 *  or of its text `inText`, labelled `label` beside `icon`: live in a
 *  template, wherever its text takes a binding place, a caret or a range in a
 *  shape's text or a table's cell, and where `takes` says the binding binds
 *  whole shapes, whole slides, or whole rows of a table, for the ones
 *  selected. */
function insertCommand(
    host: () => EditHost | null,
    bindingPlaces: () => BindingPlaceEditing | null,
    id: string,
    label: MessageKey,
    icon: string,
    binding: Binding,
    takes: Takes = { shapes: false, slides: false, rows: false },
    inText: Binding = binding,
): CommandDef<MessageKey> {
    return {
        id,
        label,
        icon,
        group: "bindings",
        labeled: true,
        run: {
            kind: "action",
            press: () => {
                const mounted = host();
                const editing = bindingPlaces();
                if (mounted && editing) void insertBinding(mounted, editing, binding, takes, inText);
            },
        },
        enabledWhen: (c) =>
            template(c) &&
            (allowsTextEdit(c.selection, "bindText") ||
                (takes.shapes && allowsEdit(c.selection, "shape.bindShapes")) ||
                (takes.slides && allowsEdit(c.selection, "slide.bindSlides")) ||
                (takes.rows && allowsEdit(c.selection, "table.bindRows"))),
    };
}

/** The Automation tab's commands, over the shell `host` lends once mounted,
 *  in the UI's language `locale`. */
export function automationCommands(
    host: () => EditHost | null,
    bindingPlaces: () => BindingPlaceEditing | null,
    preview: AutomationPreview,
    generate: () => void,
    refresh: () => void,
    locale: string,
): Readonly<Record<string, CommandDef<MessageKey>>> {
    return {
        // Template, named beside its icon: pressed for a template, and live for
        // a plain document and a template — an instance stays what it is.
        template: {
            id: "template",
            label: "command.template",
            icon: ICON_TEMPLATE,
            group: "template",
            labeled: true,
            run: {
                kind: "toggle",
                pressed: (state) => isTemplate(state.automation),
                press: () => {
                    const mounted = host();
                    if (mounted) void toggleTemplate(mounted);
                },
            },
            enabledWhen: (c) => c.ready && automates(c.docType) && (c.automation === null || isTemplate(c.automation)),
        },
        // Variable, Repeat, Condition and Choice, each named beside its icon;
        // Repeat, Condition and Choice bind whole slides and whole rows too,
        // and Condition whole shapes; Repeat in text separates its items.
        insertVariable: insertCommand(
            host,
            bindingPlaces,
            "insertVariable",
            "command.insertVariable",
            ICON_INSERT_VARIABLE,
            NEW_VARIABLE,
        ),
        insertRepeat: insertCommand(
            host,
            bindingPlaces,
            "insertRepeat",
            "command.insertRepeat",
            ICON_INSERT_REPEAT,
            NEW_REPEAT,
            { shapes: false, slides: true, rows: true },
            newRepeatInText(locale),
        ),
        insertCondition: insertCommand(
            host,
            bindingPlaces,
            "insertCondition",
            "command.insertCondition",
            ICON_INSERT_CONDITION,
            NEW_CONDITION,
            { shapes: true, slides: true, rows: true },
        ),
        insertChoice: insertCommand(
            host,
            bindingPlaces,
            "insertChoice",
            "command.insertChoice",
            ICON_INSERT_CHOICE,
            NEW_CHOICE,
            { shapes: false, slides: true, rows: true },
        ),
        // Then Binding Markup, and Data, which shows or hides the panel
        // holding a template's or an instance's data, as the Review tab's
        // Revisions does its panel.
        dataPanel: {
            id: "dataPanel",
            label: "rightPanel.data",
            icon: ICON_DATA_PANEL,
            group: "data",
            labeled: true,
            run: {
                kind: "toggle",
                pressed: (state) => state.activePanel === "data",
                press: (store) => store.dispatch({ type: "TOGGLE_PANEL", panel: "data" }),
            },
            shownWhen: (c) => c.dataPanel,
            enabledWhen: automated,
        },
        // Binding Markup, its icon alone, pressed while the deck's binding
        // places are drawn: a template's at first, an instance's once asked
        // for. A plain deck has none, and shows it disabled.
        bindingMarkup: {
            id: "bindingMarkup",
            label: "command.bindingMarkup",
            icon: ICON_BINDING_MARKUP,
            group: "data",
            run: {
                kind: "toggle",
                pressed: bindingMarkupShown,
                press: (store) => updateEditState(store, { showBindingMarkup: !bindingMarkupShown(store.getState()) }),
            },
            enabledWhen: automated,
        },
        // Last Preview, pressed while the template's preview is shown or on its
        // way — the one command the preview, a stand-in in the deck's place,
        // leaves live, to turn it off — and Generate, which opens the Generate
        // dialog.
        preview: {
            id: "preview",
            label: "command.preview",
            icon: ICON_PREVIEW,
            group: "output",
            labeled: true,
            whileStandIn: true,
            run: {
                kind: "toggle",
                pressed: (state) => editState(state).automationPreview,
                press: () => {
                    const mounted = host();
                    if (mounted) preview.toggle(mounted);
                },
            },
            enabledWhen: template,
        },
        generate: {
            id: "generate",
            label: "command.generate",
            icon: ICON_GENERATE,
            group: "output",
            labeled: true,
            run: { kind: "action", press: generate },
            enabledWhen: template,
        },
        // An instance's Refresh, which opens the data dialog to fill it again
        // where it is.
        refresh: {
            id: "refresh",
            label: "command.refresh",
            icon: ICON_REFRESH,
            group: "instance",
            labeled: true,
            run: { kind: "action", press: refresh },
            shownWhen: instance,
            enabledWhen: instance,
        },
    };
}
