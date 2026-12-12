import type {
    AcroFormField,
    AcroFormFieldFill,
    AcroFormFieldShared,
    Annotation,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { defineTool } from "../../tool.ts";
import { box, boxOn } from "./pages.ts";

/** What a field is, as the tools name it. */
const KINDS = ["text", "checkBox", "radioButton", "comboBox", "listBox", "pushButton", "signature"] as const;

/** The most fields one call fills or updates. */
const MOST = 500;

/** A form's field, as list_form_fields lists it. */
const fieldListed = z.object({
    id: z.string().describe("Its id, which fill_acro_form_fields and update_acro_form_fields take."),
    name: z.string().describe("Its full name, its parents' names before it, joined by periods."),
    kind: z
        .enum(KINDS)
        .describe(
            "What it is: `text`; `checkBox`; `radioButton`, a set of buttons one of which is on; `comboBox`, a " +
                "drop-down list; `listBox`; or a `pushButton` or `signature`, which aren't filled.",
        ),
    value: z
        .union([z.string(), z.boolean(), z.array(z.string()), z.null()])
        .describe(
            "What it holds: a text field's text; whether a check box is checked; the state of the radio button " +
                "that's on, one of `states`; the items a combo or list box has chosen, by their text; null for none.",
        ),
    options: z
        .array(z.string())
        .optional()
        .describe("A combo or list box's items, by their text, in order, which its value names."),
    states: z
        .array(z.string())
        .optional()
        .describe("A radio button set's states, one a button, which its value names when that one's on."),
    tooltip: z.string().optional().describe("Its tooltip, what a reader says of it."),
    readOnly: z.literal(true).optional().describe("Present where it can't be filled."),
    required: z.literal(true).optional().describe("Present where it must be filled before the form is sent."),
    multiline: z.literal(true).optional().describe("Present for a text field that takes several lines."),
    maxLength: z.int().optional().describe("The most characters a text field takes, where it says."),
    page: z.int().min(1).optional().describe("The page it shows on, its first where it shows on several."),
    box: box.optional(),
});

type FieldListed = z.output<typeof fieldListed>;

/** The shared entries of `field`, of any kind, and its kind. */
function sharedOf(field: AcroFormField): { kind: (typeof KINDS)[number]; shared: AcroFormFieldShared } {
    const [kind, body] = Object.entries(field)[0] as [(typeof KINDS)[number], { shared: AcroFormFieldShared }];
    return { kind, shared: body.shared };
}

/** Where each of the document's annotations is: its page's id and index, by the annotation's id. */
function annotationPages(session: WasmSession): Map<string, { page: string; index: number }> {
    const { portable } = session;
    const where = new Map<string, { page: string; index: number }>();
    for (const [index, page] of portable.model.root.pageIds().entries()) {
        for (const id of portable.model.page(page).annotations.dump()?.annotations ?? []) {
            where.set(id, { page, index });
        }
    }
    return where;
}

/** The widget annotation `id`, on the page `where` says it's on. */
function widgetOf(
    session: WasmSession,
    where: Map<string, { page: string; index: number }>,
    id: string,
): Annotation | undefined {
    const at = where.get(id);
    return at ? (session.portable.model.page(at.page).annotation(id).dump() ?? undefined) : undefined;
}

/** The states a widget is drawn in when it's on: those of its normal appearance but `Off`. */
function onStates(widget: Annotation | undefined): string[] {
    const normal = (widget as { appearance?: { normal?: { states?: { name: string }[] } } } | undefined)?.appearance
        ?.normal;
    return (normal?.states ?? []).map(({ name }) => name).filter((name) => name !== "Off");
}

/** The fields of the document's form, each as list_form_fields lists it. */
function fieldsOf(session: WasmSession): FieldEntry[] {
    const form = session.portable.model.acroForm.dump();
    const where = annotationPages(session);
    return form.fields.map((field) => {
        const { kind, shared } = sharedOf(field);
        const widgets = shared.widgets.map((id) => ({ id, widget: widgetOf(session, where, id) }));
        const first = widgets.find(({ widget }) => widget !== undefined);
        const placed = first && where.get(first.id);
        const pageModel = placed && session.portable.model.page(placed.page).dump();
        const states = [...new Set(widgets.flatMap(({ widget }) => onStates(widget)))];
        const listed: FieldListed = {
            id: shared.id,
            name: shared.name.join("."),
            kind,
            value: valueOf(field),
            ...("comboBox" in field || "listBox" in field
                ? { options: ("comboBox" in field ? field.comboBox : field.listBox).options.map(({ text }) => text) }
                : {}),
            ...("radioButton" in field ? { states } : {}),
            ...(shared.alternateName ? { tooltip: shared.alternateName } : {}),
            ...(shared.readOnly ? { readOnly: true as const } : {}),
            ...(shared.required ? { required: true as const } : {}),
            ...("text" in field && field.text.multiline ? { multiline: true as const } : {}),
            ...("text" in field && field.text.maxLen !== null ? { maxLength: field.text.maxLen } : {}),
            ...(placed ? { page: placed.index + 1 } : {}),
            ...(pageModel && first?.widget ? { box: boxOn(pageModel, first.widget.rect) } : {}),
        };
        return { field, listed, on: states };
    });
}

/** A form's field, as the model has it and as listed, with the states its widgets are drawn in when on. */
interface FieldEntry {
    field: AcroFormField;
    listed: FieldListed;
    on: string[];
}

/** What `field` holds, as listed. */
function valueOf(field: AcroFormField): FieldListed["value"] {
    if ("text" in field) return field.text.value;
    if ("checkBox" in field) return field.checkBox.value !== null && field.checkBox.value !== "Off";
    if ("radioButton" in field) {
        const value = field.radioButton.value;
        return value === null || value === "Off" ? null : value;
    }
    if ("comboBox" in field) return field.comboBox.value;
    if ("listBox" in field) {
        const { value, options, selected } = field.listBox;
        return value.length > 0 ? value : selected.flatMap((index) => options[index]?.text ?? []);
    }
    return null;
}

/** The document's form's fields, listed. */
export const portableListFormFields = defineTool({
    name: "list_form_fields",
    description:
        "Lists the fields of a PDF's interactive form, in the form's order: each one's id, its full name, what " +
        "it is and what it holds, a choice's items and a radio button set's states, whether it's read-only or " +
        "required, and the page and box it shows in. fill_acro_form_fields fills them. A PDF without a form " +
        "lists none, as get_structure's `form` says.",
    input: z.strictObject({}),
    output: z.object({ fields: z.array(fieldListed).describe("Each field, in the form's order.") }),
    errors: [],
    readOnly: true,
    docTypes: ["portable"],
    run: async (session) => ({ fields: fieldsOf(session).map(({ listed }) => listed) }),
});

/** Field `id` among `fields`. Rejects with a `no_field` `ToolError` where the form has none. */
function fieldNamed<Entry extends { listed: FieldListed }>(fields: readonly Entry[], id: string): Entry {
    const found = fields.find(({ listed }) => listed.id === id || listed.name === id);
    if (!found) {
        throw new ToolError(
            "no_field",
            `The form has no field with the id or name ${id}: list_form_fields gives them.`,
        );
    }
    return found;
}

/** A `bad_value` `ToolError` for a value `field` doesn't take, saying what it takes. */
function badValue(field: FieldListed, takes: string): ToolError {
    return new ToolError("bad_value", `Field ${field.name} is a ${field.kind}, which takes ${takes}.`);
}

/** The value `given` sets `field` to, as the engine takes it. Rejects with a `bad_value` `ToolError`. */
function fillOf(entry: FieldEntry, given: unknown): AcroFormFieldFill["value"] {
    const { field, listed } = entry;
    if (listed.readOnly) throw new ToolError("read_only", `Field ${listed.name} is read-only: it can't be filled.`);
    if ("text" in field) {
        if (typeof given !== "string") throw badValue(listed, "text");
        if (field.text.maxLen !== null && Array.from(given).length > field.text.maxLen) {
            throw new ToolError("bad_value", `Field ${listed.name} takes at most ${field.text.maxLen} characters.`);
        }
        return { text: given };
    }
    if ("checkBox" in field) {
        if (typeof given !== "boolean") throw badValue(listed, "`true` to check it or `false` to clear it");
        return { checkBox: given ? (entry.on[0] ?? "Yes") : "Off" };
    }
    if ("radioButton" in field) {
        if (given === null) return { radioButton: "Off" };
        if (typeof given !== "string" || !listed.states?.includes(given)) {
            throw badValue(listed, `one of its states, ${(listed.states ?? []).join(", ")}, or null for none`);
        }
        return { radioButton: given };
    }
    if ("comboBox" in field || "listBox" in field) {
        const items = typeof given === "string" ? [given] : given;
        if (!Array.isArray(items) || !items.every((item) => typeof item === "string")) {
            throw badValue(listed, "an item's text, or a list of them");
        }
        const options = listed.options ?? [];
        const typed = "comboBox" in field && field.comboBox.edit;
        const unknown = items.filter((item) => !options.includes(item));
        if (unknown.length > 0 && !typed) {
            throw badValue(listed, `its items: ${options.join(", ")}`);
        }
        const multi = "comboBox" in field ? field.comboBox.multiSelect : field.listBox.multiSelect;
        if (items.length > 1 && !multi) throw badValue(listed, "one item");
        return "comboBox" in field ? { comboBox: items } : { listBox: items };
    }
    throw new ToolError("bad_value", `Field ${listed.name} is a ${listed.kind}, which isn't filled.`);
}

/** A form's fields filled in: the engine's `fillAcroFormFields`. */
export const portableFillAcroFormFields = defineTool({
    name: "fill_acro_form_fields",
    description:
        "Fills in fields of a PDF's form, as one step to undo, as a reader fills them in: each field's value set " +
        "and shown in its box, nothing else of it changed. A text field takes text; a check box `true` or " +
        "`false`; a radio button set the state of the button to turn on, or null; a combo or list box an " +
        "item's text, or a list of them where it takes several. list_form_fields gives each field's id, kind, " +
        "items and states. Returns the fields filled, as list_form_fields gives them now.",
    input: z.strictObject({
        fields: z
            .array(
                z.strictObject({
                    field: z.string().describe("The field's id, or its full name, as list_form_fields gives them."),
                    value: z
                        .union([z.string(), z.boolean(), z.array(z.string()), z.null()])
                        .describe("What it holds now."),
                }),
            )
            .min(1)
            .max(MOST)
            .describe("The fields to fill, each once."),
    }),
    output: z.object({ fields: z.array(fieldListed).describe("Each field filled, as it is now.") }),
    errors: ["no_form", "no_field", "bad_value", "read_only"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { fields: given } = input as { fields: { field: string; value: unknown }[] };
        const fields = fieldsOf(session);
        if (fields.length === 0) throw new ToolError("no_form", "The PDF has no form to fill: get_structure says.");
        const fills = given.map(({ field, value }) => {
            const entry = fieldNamed(fields, field);
            return { id: entry.listed.id, value: fillOf(entry, value) };
        });
        executeAll(session, [{ portable: { fillAcroFormFields: { fields: fills } } }]);
        const now = fieldsOf(session);
        return { fields: fills.map(({ id }) => fieldNamed(now, id).listed) };
    },
});

/** A form's fields' own settings changed: the engine's `updateAcroFormFields`. */
export const portableUpdateAcroFormFields = defineTool({
    name: "update_acro_form_fields",
    description:
        "Changes fields of a PDF's form, as one step to undo, as a PDF editor's field properties do: each " +
        "setting given, the rest as they are, and the field drawn afresh. A read-only field, as list_form_fields " +
        "says, and a signature are left as they are: the form keeps them from being changed. Returns the fields, " +
        "as list_form_fields gives them now.",
    input: z.strictObject({
        fields: z
            .array(
                z
                    .strictObject({
                        field: z.string().describe("The field's id, or its full name, as list_form_fields gives them."),
                        tooltip: z.string().nullable().optional().describe("Its tooltip; null for none."),
                        readOnly: z.boolean().optional().describe("Whether it can't be filled."),
                        required: z.boolean().optional().describe("Whether it must be filled."),
                        multiline: z.boolean().optional().describe("For a text field, whether it takes several lines."),
                        maxLength: z
                            .int()
                            .min(1)
                            .nullable()
                            .optional()
                            .describe("For a text field, the most characters it takes; null for no limit."),
                        options: z
                            .array(z.string().min(1))
                            .min(1)
                            .optional()
                            .describe("For a combo or list box, its items, by their text, in order."),
                    })
                    .refine((given) => Object.keys(given).length > 1, { message: "Give a setting to change." }),
            )
            .min(1)
            .max(MOST)
            .describe("The fields to change, each once."),
    }),
    output: z.object({ fields: z.array(fieldListed).describe("Each field changed, as it is now.") }),
    errors: ["no_form", "no_field", "bad_value", "read_only"],
    readOnly: false,
    docTypes: ["portable"],
    run: async (session, input) => {
        const { fields: given } = input as {
            fields: {
                field: string;
                tooltip?: string | null;
                readOnly?: boolean;
                required?: boolean;
                multiline?: boolean;
                maxLength?: number | null;
                options?: string[];
            }[];
        };
        const fields = fieldsOf(session);
        if (fields.length === 0) throw new ToolError("no_form", "The PDF has no form: get_structure says.");
        const updated = given.map((change) => {
            const { field, listed } = fieldNamed(fields, change.field);
            if (listed.readOnly) {
                throw new ToolError("read_only", `Field ${listed.name} is read-only: the form keeps it from changing.`);
            }
            if (listed.kind === "signature") {
                throw new ToolError("bad_value", `Field ${listed.name} is a signature, which the form keeps as it is.`);
            }
            const copy = structuredClone(field);
            const { shared } = sharedOf(copy);
            if (change.tooltip !== undefined) shared.alternateName = change.tooltip;
            if (change.readOnly !== undefined) shared.readOnly = change.readOnly;
            if (change.required !== undefined) shared.required = change.required;
            if (change.multiline !== undefined || change.maxLength !== undefined) {
                if (!("text" in copy)) throw badValue(listed, "no `multiline` or `maxLength`: only a text field does");
                if (change.multiline !== undefined) copy.text.multiline = change.multiline;
                if (change.maxLength !== undefined) copy.text.maxLen = change.maxLength;
            }
            if (change.options !== undefined) {
                if (!("comboBox" in copy || "listBox" in copy)) {
                    throw badValue(listed, "no `options`: only a combo or list box does");
                }
                const choice = "comboBox" in copy ? copy.comboBox : copy.listBox;
                const kept = new Map(choice.options.map((option) => [option.text, option]));
                choice.options = change.options.map((text) => kept.get(text) ?? { text, export: null });
                // What it had chosen, where it's still an item.
                choice.selected = choice.value.flatMap((text) => {
                    const index = change.options!.indexOf(text);
                    return index < 0 ? [] : [index];
                });
            }
            return copy;
        });
        executeAll(session, [{ portable: { updateAcroFormFields: { fields: updated } } }]);
        const now = fieldsOf(session);
        return { fields: updated.map((field) => fieldNamed(now, sharedOf(field).shared.id).listed) };
    },
});
