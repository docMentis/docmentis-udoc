// A binding place's popover, opened from its binding bar over a template's
// slide: the binding place's binding as fields for its kind — a variable's
// path and default, a repeat's item, path and separators — a repeat over whole
// slides or rows its item and path alone, as nothing stands between two — a
// condition's path
// and whether it shows when false, a choice's path, an option's values; an
// otherwise has none — applied with Done or Enter, and left as it was by
// Escape or a press outside, which close it as they close a menu. Remove, the
// bin beside its title, apart from Done, dissolves the binding place and keeps
// its content; an option and an otherwise have none, as each goes only with
// its choice or by its row's bin. A choice's, an option's and an otherwise's
// list the choice's options and its otherwise, and picking one shows it on the
// slide at once, the others taking no room — the view's pick, not an edit. A
// choice of slides or of rows shows every part, so the one picked is where the
// author is, and picking another goes to its slides or selects its rows.
// Each is taken out by the bin on its row, but a choice's last, and Add option
// and Add otherwise under the list add one, shown at once: edits, each one
// undo step, made as they are pressed. It opens below the bar, or above it
// where the window has no room below.
//
// Storeless and imperative: mounted once and reused, `open(ctx)` seeding it
// with the binding place's binding and what applying and removing do.
import { ICON_ADD, ICON_DELETE, createFormError, createMenuController, on } from "@docmentis/udoc-ui/internal";
import type {
    Binding,
    BindingOption,
    PresentationBindingOption,
    PresentationBindingOptionRef,
    PresentationBindingOtherwiseRef,
} from "@docmentis/udoc-wasm";
import { alternativeId } from "../automation-binding-places.js";
import { bindingPlaceLabel } from "../binding-place-label.js";
import type { I18n, MessageKey } from "../i18n/index.js";
import { ICON_REMOVE_BINDING_PLACE } from "../icons.js";

/** One of what a choice shows: one of its options, or its otherwise. */
export type ListedAlternative =
    | { readonly option: PresentationBindingOptionRef }
    | { readonly otherwise: PresentationBindingOtherwiseRef };

/** A choice as the popover lists it: its options, in order, and its
 *  otherwise, from its entry in the deck's binding report, and the one its
 *  slide shows, from its geometry. */
export interface ListedChoice {
    readonly options: readonly PresentationBindingOption[];
    readonly otherwise: PresentationBindingOtherwiseRef | null;
    readonly shown: ListedAlternative;
}

/** Whether `a` and `b` name one option, or one otherwise. */
function sameAlternative(a: ListedAlternative, b: ListedAlternative): boolean {
    if ("option" in a) return "option" in b && alternativeId(a.option) === alternativeId(b.option);
    return "otherwise" in b && alternativeId(a.otherwise) === alternativeId(b.otherwise);
}

/** What `open` needs: the binding — a binding place's, or a choice's option's
 *  or otherwise's — where its binding bar stands, and what Done and Remove do. */
export interface BindingPlacePopoverContext {
    binding: Binding;
    /** The bar's rect, in client px, the popover opens below. */
    anchor: DOMRect;
    /** Bind the binding place by `binding` instead, or keep the option for
     *  it — of the same kind as the popover's `binding`. */
    onApply: (binding: Binding) => Promise<void>;
    /** Dissolve the binding place, keeping its content; null for an option or
     *  an otherwise, which has no Remove. */
    onRemove: (() => Promise<void>) | null;
    /** Whether the binding place is a run of whole slides or rows, whose repeat
     *  takes no separators; text's or a shape's where absent. */
    whole?: boolean;
    /** The choice the binding place is, or is an option or the otherwise of,
     *  with its options, its otherwise and the one shown; null for any other
     *  binding place. */
    choice: ListedChoice | null;
    /** Show `shown`, one of the choice's, resolving with the choice as it then
     *  is. */
    onShow: (shown: ListedAlternative) => Promise<ListedChoice | null>;
    /** Add `option` to the choice, resolving with the choice as it then is. */
    onAddOption: (option: BindingOption) => Promise<ListedChoice | null>;
    /** Add an otherwise to the choice, resolving with the choice as it then
     *  is. */
    onAddOtherwise: () => Promise<ListedChoice | null>;
    /** Take the choice's option or otherwise `removed` out, resolving with the
     *  choice as it then is — null where the binding place the popover is for
     *  went with it. */
    onRemoveAlternative: (removed: ListedAlternative) => Promise<ListedChoice | null>;
}

/** The words no name takes: a tag's keywords. */
const KEYWORDS = new Set(["if", "not", "choose", "when", "otherwise", "in", "join", "last", "or"]);

/** Whether `text` is a name an item takes: letters, digits and `_`, no keyword. */
function isName(text: string): boolean {
    return /^[\p{L}\p{N}_]+$/u.test(text) && !KEYWORDS.has(text);
}

/** Whether `text` is a path: names joined by `.`, its first no keyword. */
function isPath(text: string): boolean {
    const names = text.split(".");
    return names.every((name) => /^[\p{L}\p{N}_]+$/u.test(name)) && !KEYWORDS.has(names[0]!);
}

/** Whether `text` can stand in a tag's quotes, which have no escape. */
function isLiteral(text: string): boolean {
    return !/["“”]/.test(text);
}

/** What an option's row in the list reads: its values, quoted. */
function optionLabel(option: BindingOption): string {
    return option.values.map((value) => `"${value}"`).join(", ");
}

/** The values `choice`'s options match. */
function valuesOf(choice: ListedChoice): Set<string> {
    return new Set(choice.options.flatMap(({ binding }) => binding.values));
}

/** A value for a new option to match, made up for its author to change: the
 *  first letter no option of `choice` matches yet, else a number. */
function newValue(choice: ListedChoice): string {
    const taken = valuesOf(choice);
    const letter = [..."abcdefghijklmnopqrstuvwxyz"].find((value) => !taken.has(value));
    if (letter) return letter;
    let n = choice.options.length + 1;
    while (taken.has(String(n))) n += 1;
    return String(n);
}

/** The values `text` lists, a comma between them. */
function valuesIn(text: string): string[] {
    return text
        .split(",")
        .map((value) => value.trim())
        .filter((value) => value !== "");
}

/** One field of the form: its label, its input, and which texts it takes. */
interface Field {
    readonly key: string;
    readonly label: MessageKey;
    readonly input: HTMLInputElement;
    takes(text: string): boolean;
}

/** Build the binding place popover, mounted once and re-seeded by `open`. */
export function createBindingPlacePopover(i18n: I18n) {
    const panel = document.createElement("div");
    panel.className = "udoc-binding-place-popover";
    panel.setAttribute("role", "dialog");

    const heading = document.createElement("div");
    heading.className = "udoc-binding-place-popover__heading";
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "udoc-binding-place-popover__remove";
    removeBtn.innerHTML = ICON_REMOVE_BINDING_PLACE;
    removeBtn.title = i18n.t("bindingPlace.remove");
    removeBtn.setAttribute("aria-label", i18n.t("bindingPlace.remove"));
    const header = document.createElement("div");
    header.className = "udoc-binding-place-popover__header";
    header.append(heading, removeBtn);
    const form = document.createElement("div");
    form.className = "udoc-binding-place-popover__fields";
    const options = document.createElement("fieldset");
    options.className = "udoc-binding-place-popover__options";
    const legend = document.createElement("legend");
    legend.className = "udoc-page-modal__field-label";
    legend.textContent = i18n.t("bindingPlace.shown");
    const adding = document.createElement("div");
    adding.className = "udoc-binding-place-popover__adding";
    const addOption = addButton(i18n.t("bindingPlace.addOption"));
    const addOtherwise = addButton(i18n.t("bindingPlace.addOtherwise"));
    adding.append(addOption, addOtherwise);
    const error = createFormError("udoc-page-modal__error");
    const footer = document.createElement("div");
    footer.className = "udoc-binding-place-popover__footer";
    const doneBtn = document.createElement("button");
    doneBtn.type = "button";
    doneBtn.className = "udoc-page-modal__apply";
    doneBtn.textContent = i18n.t("common.done");
    footer.append(doneBtn);
    panel.append(header, form, options, error.el, footer);

    // The shell, which holds this, would take a Delete here for one of what is selected.
    on(panel, "keydown", (e: KeyboardEvent) => {
        if (e.key === "Delete" || e.key === "Backspace") e.stopPropagation();
    });

    let ctx: BindingPlacePopoverContext | null = null;
    /** The choice the list shows, as it last stood. */
    let listed: ListedChoice | null = null;
    let fields: Field[] = [];
    let busy = false;
    const unsubEvents: Array<() => void> = [];

    const controller = createMenuController(null, panel, {
        isInside: (target) => panel.contains(target),
        onClose: () => {
            ctx = null;
        },
    });

    /** A button under the option list, its icon beside its name. */
    function addButton(name: string): HTMLButtonElement {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "udoc-binding-place-popover__add";
        button.innerHTML = ICON_ADD;
        const text = document.createElement("span");
        text.textContent = name;
        button.append(text);
        return button;
    }

    /** A field called `label` that holds `value`: a text `takes` is true for, or a box where
     *  it is null. */
    function field(key: string, label: MessageKey, value: string, takes: Field["takes"] | null): Field {
        const input = document.createElement("input");
        input.type = takes ? "text" : "checkbox";
        if (!takes) input.checked = value === "true";
        else {
            input.value = value;
            input.className = "udoc-page-modal__input";
            input.spellcheck = false;
        }
        return { key, label, input, takes: takes ?? (() => true) };
    }
    const pathField = (path: string) => field("path", "bindingPlace.path", path, (text) => isPath(text.trim()));

    /** The fields `binding`'s kind has, filled from it — a repeat over whole
     *  slides or rows, where `whole` says it is one, no separators. */
    function fieldsOf(binding: Binding, whole: boolean): Field[] {
        if ("otherwise" in binding) return [];
        if ("variable" in binding) {
            const { path, default: fallback } = binding.variable;
            return [pathField(path), field("default", "bindingPlace.default", fallback ?? "", isLiteral)];
        }
        if ("repeat" in binding) {
            const { item, path, join, last } = binding.repeat;
            const named = [field("item", "bindingPlace.item", item, (text) => isName(text.trim())), pathField(path)];
            if (whole) return named;
            return [
                ...named,
                field("join", "bindingPlace.join", join ?? "", isLiteral),
                field("last", "bindingPlace.last", last ?? "", isLiteral),
            ];
        }
        if ("condition" in binding) {
            const { not, path } = binding.condition;
            return [pathField(path), field("not", "bindingPlace.not", String(not), null)];
        }
        if ("choice" in binding) return [pathField(binding.choice.path)];
        return [
            field("values", "bindingPlace.values", binding.option.values.join(", "), (text) => {
                const values = valuesIn(text);
                return values.length > 0 && values.every(isLiteral);
            }),
        ];
    }

    /** The binding or option the fields say, of `kind`'s kind. */
    function read(kind: Binding): Binding {
        const value = (key: string) => fields.find((f) => f.key === key)?.input.value.trim() ?? "";
        const optional = (key: string) => {
            const text = fields.find((f) => f.key === key)?.input.value ?? "";
            return text === "" ? undefined : text;
        };
        if ("otherwise" in kind) return kind;
        if ("variable" in kind) {
            const path = value("path");
            const fallback = optional("default");
            return { variable: fallback === undefined ? { path } : { path, default: fallback } };
        }
        if ("repeat" in kind) {
            const [item, path, join, last] = [value("item"), value("path"), optional("join"), optional("last")];
            return {
                repeat: {
                    item,
                    path,
                    ...(join === undefined ? {} : { join }),
                    ...(last === undefined ? {} : { last }),
                },
            };
        }
        if ("condition" in kind) {
            const path = value("path");
            const not = fields.find((f) => f.key === "not")?.input.checked ?? false;
            return { condition: { not, path } };
        }
        if ("choice" in kind) return { choice: { path: value("path") } };
        return { option: { values: valuesIn(value("values")) } };
    }

    /** List `choice`'s options and its otherwise, the one shown picked, each
     *  with its bin — but a choice's last — and under them what adds one: Add
     *  otherwise only where the choice has none. None where it is null. */
    function listOptions(choice: ListedChoice | null): void {
        listed = choice;
        options.hidden = choice === null;
        if (choice === null) {
            options.replaceChildren();
            return;
        }
        const last = choice.options.length + (choice.otherwise ? 1 : 0) < 2;
        const rows: [ListedAlternative, string][] = choice.options.map((option) => [
            { option: option.id },
            optionLabel(option.binding),
        ]);
        if (choice.otherwise) rows.push([{ otherwise: choice.otherwise }, i18n.t("bindingPlace.otherwise")]);
        options.replaceChildren(
            legend,
            ...rows.map(([alternative, name]) => {
                const row = document.createElement("div");
                row.className = "udoc-binding-place-popover__option-row";
                const label = document.createElement("label");
                label.className = "udoc-binding-place-popover__option";
                const input = document.createElement("input");
                input.type = "radio";
                input.name = "udoc-binding-place-shown";
                input.checked = sameAlternative(alternative, choice.shown);
                input.addEventListener("change", () => {
                    if (input.checked) void show(alternative);
                });
                const text = document.createElement("span");
                text.textContent = name;
                label.append(input, text);
                const remove = document.createElement("button");
                remove.type = "button";
                remove.className = "udoc-binding-place-popover__remove-option";
                remove.innerHTML = ICON_DELETE;
                remove.title = i18n.t("bindingPlace.removeOption");
                remove.setAttribute("aria-label", `${i18n.t("bindingPlace.removeOption")}: ${name}`);
                remove.disabled = last;
                remove.addEventListener("click", () => void removeAlternative(alternative));
                row.append(label, remove);
                return row;
            }),
            adding,
        );
        addOtherwise.hidden = choice.otherwise !== null;
    }

    /** Run `work`, which changes the choice, and list it as it then is; the
     *  popover closes where the choice is gone from under it. */
    async function change(work: (open: BindingPlacePopoverContext) => Promise<ListedChoice | null>): Promise<void> {
        const open = ctx;
        if (!open || busy) return;
        busy = true;
        try {
            const choice = await work(open);
            if (ctx !== open) return;
            if (choice === null && listed !== null) controller.close();
            else listOptions(choice);
        } finally {
            busy = false;
        }
    }

    function show(shown: ListedAlternative): Promise<void> {
        return change((open) => open.onShow(shown));
    }

    /** Add `option`, and show it. */
    function add(option: BindingOption): Promise<void> {
        return change(async (open) => {
            const before = listed?.options ?? [];
            const choice = await open.onAddOption(option);
            const added = choice?.options.find(
                (option) => !before.some((held) => alternativeId(held.id) === alternativeId(option.id)),
            );
            return added ? open.onShow({ option: added.id }) : choice;
        });
    }

    /** Add an otherwise, and show it. */
    function addOtherwiseToChoice(): Promise<void> {
        return change(async (open) => {
            const choice = await open.onAddOtherwise();
            return choice?.otherwise ? open.onShow({ otherwise: choice.otherwise }) : choice;
        });
    }

    function removeAlternative(removed: ListedAlternative): Promise<void> {
        return change((open) => open.onRemoveAlternative(removed));
    }

    on(addOption, "click", () => {
        if (listed) void add({ values: [newValue(listed)] });
    });
    on(addOtherwise, "click", () => void addOtherwiseToChoice());

    async function run(work: () => Promise<void>): Promise<void> {
        if (busy) return;
        busy = true;
        try {
            await work();
            controller.close();
        } finally {
            busy = false;
        }
    }

    function apply(): void {
        const open = ctx;
        if (!open) return;
        const wrong = fields.filter(({ input, takes }) => !takes(input.value)).map(({ input }) => input);
        if (wrong.length > 0) {
            error.refuse(i18n.t("bindingPlace.invalid"), ...wrong);
            return;
        }
        error.clear();
        const binding = read(open.binding);
        if (JSON.stringify(binding) === JSON.stringify(open.binding)) {
            controller.close();
            return;
        }
        void run(() => open.onApply(binding));
    }

    on(doneBtn, "click", apply);
    on(removeBtn, "click", () => {
        const remove = ctx?.onRemove;
        if (remove) void run(remove);
    });
    on(form, "keydown", (e: KeyboardEvent) => {
        if (e.key === "Enter") {
            e.preventDefault();
            apply();
        }
    });

    function open(context: BindingPlacePopoverContext): void {
        ctx = context;
        heading.textContent = bindingPlaceLabel(context.binding, i18n);
        panel.setAttribute("aria-label", heading.textContent);
        removeBtn.hidden = context.onRemove === null;
        fields = fieldsOf(context.binding, context.whole ?? false);
        form.replaceChildren(
            ...fields.map((f) => {
                const label = document.createElement("label");
                label.className =
                    f.input.type === "checkbox" ? "udoc-binding-place-popover__check" : "udoc-page-modal__field";
                const text = document.createElement("span");
                text.className = "udoc-page-modal__field-label";
                text.textContent = i18n.t(f.label);
                if (f.input.type === "checkbox") label.append(f.input, text);
                else label.append(text, f.input);
                return label;
            }),
        );
        listOptions(context.choice);
        error.clear();
        // Below the bar, kept on screen: above it where the window has no room
        // below and has above, else as low as it can.
        const width = 260;
        panel.style.left = `${Math.max(8, Math.min(context.anchor.left, window.innerWidth - width - 8))}px`;
        panel.style.top = `${context.anchor.bottom + 4}px`;
        controller.open();
        const height = panel.offsetHeight;
        const room = window.innerHeight - 8;
        if (context.anchor.bottom + 4 + height > room) {
            const above = context.anchor.top - 4 - height;
            panel.style.top = `${above >= 8 ? above : Math.max(8, room - height)}px`;
        }
        if (fields[0]) {
            fields[0].input.focus();
            fields[0].input.select();
        } else {
            // An otherwise has no field: its list takes the focus.
            options.querySelector<HTMLInputElement>("input:checked")?.focus();
        }
    }

    function mount(parent: HTMLElement): void {
        parent.appendChild(panel);
    }

    function destroy(): void {
        for (const off of unsubEvents) off();
        controller.destroy();
        panel.remove();
    }

    return { mount, open, close: () => controller.close(), destroy };
}

export type BindingPlacePopover = ReturnType<typeof createBindingPlacePopover>;
