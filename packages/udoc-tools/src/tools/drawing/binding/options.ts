import type { UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { kindOf } from "../../../binding.ts";
import { inOneStep } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, recorded, recording, trackAsked, trackedBy } from "../../../track.ts";
import { minting } from "../table/office.ts";
import { shortenedAll } from "../text/office.ts";
import { tagGiven } from "./bind-text.ts";
import {
    Finder,
    type OfficeBindings,
    type PlaceEntry,
    type Report,
    bindingListed,
    inState,
    listed,
    namedIn,
    placeEdit,
    refId,
} from "./office.ts";

/** The choice `id` names in `report`. Rejects with a `no_binding` `ToolError` where it names none, or another binding. */
function choiceNamed(report: Report, id: string): PlaceEntry {
    const { place, option } = namedIn(report, id);
    if (option || !("choice" in place.binding)) {
        throw new ToolError(
            "no_binding",
            `${id} isn't a choice: list_bindings gives each choice's id, \`{{#choose …}}\`.`,
        );
    }
    return place;
}

/** The ids of the options and otherwise of every choice of slides, each once. */
function slideOptionIds(session: WasmSession): Set<string> {
    return new Set(
        session.presentation.model.automation
            .slideBindingRanges()
            .flatMap((range) => [
                ...range.options.map(({ id }) => id),
                ...(range.otherwise ? [range.otherwise.id] : []),
            ]),
    );
}

/** The fields of an answer that gives what changed in choices: the choices now, and the texts they're in. */
function choicesNow<
    Address extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<z.ZodRawShape, TrackOut>, Read>) {
    const text = office.text;
    return {
        bindings: z.array(bindingListed(office)).describe("Each choice it changed, as list_bindings gives it now."),
        texts: z.array(text.text).describe(`Each text a choice it changed is in, as ${text.reads} gives it now.`),
        more: z.int().min(1).optional().describe("How many more blocks it changed, left out to keep its answer short."),
        ...text.tracking.output,
    };
}

/**
 * The choices `ids` names in `office`'s document, as list_bindings gives
 * them now, and the blocks of each text one is in, as its read gives them.
 */
function choicesRead(session: WasmSession, office: OfficeBindings, ids: ReadonlySet<string>) {
    const finder = new Finder(session, office);
    const texts = new Map<string, { address: object; stretches: { from: number; to: number }[] }>();
    for (const id of ids) {
        const held = finder.textPlace(id);
        if (!held) continue;
        const key = JSON.stringify(held.address);
        const stretches = texts.get(key) ?? { address: held.address, stretches: [] };
        texts.set(key, stretches);
        stretches.stretches.push({ from: held.start.offset, to: held.end.offset });
    }
    return {
        bindings: listed(session, office).filter((entry) => entry.id !== undefined && ids.has(entry.id)),
        ...shortenedAll(
            [...texts.values()].map(({ address, stretches }) =>
                office.text.readText(session, address as never, stretches),
            ),
        ),
    };
}

/** Adds options to a template's choices: in text, of rows or of slides. */
export function addBindingOption<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    const text = office.text;
    const slides = office.docType === "presentation";
    return defineTool({
        name: "add_binding_option",
        description:
            "Adds options to the template's choices, as one step to undo, as the editor's Add option does: each " +
            'kept for its values, `{{:when "high"}}`, after the choice\'s last option, or its otherwise, ' +
            "`{{:otherwise}}`, kept where no option's values match, last. In text, a new one holds only its " +
            "placeholder: write its text at its `start` with insert_text. Of rows" +
            (slides ? " or slides" : "") +
            ", it holds a copy of the last option's, which you then change. Returns each option, where it is, " +
            `and each choice, as list_bindings gives it now, with the texts they're in, as ${text.reads} gives ` +
            "them.",
        input: z.strictObject({
            options: z
                .array(
                    z.strictObject({
                        choice: z.string().describe("The choice's id, as list_bindings gives it."),
                        tag: z
                            .string()
                            .describe('Its tag: an option\'s, `{{:when "high" "very high"}}`, or `{{:otherwise}}`.'),
                    }),
                )
                .min(1)
                .max(100)
                .describe("The options to add, in order: two for one choice go in the order given."),
            ...text.tracking.input,
        }),
        output: z.object({
            added: z
                .array(
                    z.object({
                        id: z.string().describe("Its id, which rebind and delete_binding_option take."),
                        ...bindingListed(office).pick({
                            tag: true,
                            at: true,
                            start: true,
                            end: true,
                            table: true,
                            rows: true,
                        }).shape,
                        ...(slides
                            ? { slides: z.array(z.string()).optional().describe("The ids of the slides it holds.") }
                            : {}),
                        choice: z.string().describe("The id of the choice it's in."),
                    }),
                )
                .describe(
                    "Each option it added, in the order given: its id, its tag and where it is, an option in text " +
                        "by its text's `at`, `start` and `end`, inside it; of rows by its table and `rows`.",
                ),
            ...choicesNow(office),
        }),
        errors: ["not_template", "no_binding", "bad_tag", "untrackable"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(session, office, "template", "only a template's choices take options.");
            const revision = recording(session, context, trackAsked(input));
            const { options } = input as { options: { choice: string; tag: string }[] };
            const report = office.report(session);
            const finder = new Finder(session, office);
            const mint = minting(session);
            // Each option's command, run in the order given, and its id: minted here, or by the engine for slides.
            const steps = options.map(({ choice, tag }) => {
                const place = choiceNamed(report, choice);
                const binding = tagGiven(tag, `for ${choice}`, ["option", "otherwise"]);
                const { ref } = place;
                const option = "option" in binding ? binding.option : undefined;
                if ("slides" in ref) {
                    const command = placeEdit(session, office, finder, place, {
                        slides: option
                            ? { createSlideBindingOption: { choice, binding: option } }
                            : { createSlideBindingOtherwise: { choice } },
                    });
                    return { place, tag, command, id: undefined };
                }
                const id = mint();
                const command = placeEdit(session, office, finder, place, {
                    text: option
                        ? { createTextBindingOption: { choice, option: { id, binding: option } } }
                        : { createTextBindingOtherwise: { choice, otherwise: { id } } },
                    rows: option
                        ? { createRowBindingOption: { choice, id, binding: option } }
                        : { createRowBindingOtherwise: { choice, id } },
                });
                return { place, tag, command: revision ? recorded(command, revision) : command, id };
            });
            const ids = inOneStep(session, () =>
                steps.map(({ command, id }) => {
                    if (id !== undefined) {
                        session.execute(command);
                        return id;
                    }
                    const before = slideOptionIds(session);
                    session.execute(command);
                    return [...slideOptionIds(session)].find((made) => !before.has(made))!;
                }),
            );
            const after = new Finder(session, office);
            const added = steps.map(({ place, tag }, i) => {
                const id = ids[i]!;
                const kind = Object.keys(place.ref)[0]!;
                const where = after.where({ ...place, ref: { [kind]: { id } } as PlaceEntry["ref"] });
                return { id, tag, ...where, choice: refId(place.ref) };
            });
            const choices = new Set(added.map(({ choice }) => choice));
            return { added, ...choicesRead(session, office, choices), ...trackedBy(text.tracking, revision) } as never;
        },
    });
}

/** Deletes options of a template's choices, with what they hold. */
export function deleteBindingOption<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    const text = office.text;
    return defineTool({
        name: "delete_binding_option",
        description:
            "Deletes options of the template's choices, or their otherwise, with what each holds, as one step to " +
            "undo, as the editor's Delete option does. A choice keeps one: to take a choice away, keeping one " +
            "option's content, unbind it. Returns each choice, as list_bindings gives it now, with the texts " +
            `they're in, as ${text.reads} gives them.`,
        input: z.strictObject({
            options: z
                .array(z.string())
                .min(1)
                .max(100)
                .describe("The ids of the options, or otherwise, as list_bindings gives a choice's `options`."),
            ...text.tracking.input,
        }),
        output: z.object(choicesNow(office)),
        errors: ["not_template", "no_binding", "untrackable"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(session, office, "template", "only a template's choices have options.");
            const revision = recording(session, context, trackAsked(input));
            const { options } = input as { options: string[] };
            const report = office.report(session);
            const finder = new Finder(session, office);
            const choices = new Set<string>();
            const commands = options.map((id): UDocCommand => {
                const { place, option } = namedIn(report, id);
                if (!option) {
                    throw new ToolError(
                        "no_binding",
                        `${id} is a binding place, not a choice's option: unbind takes it away, keeping what it holds.`,
                    );
                }
                choices.add(refId(place.ref));
                const otherwise = kindOf(option.binding) === "otherwise";
                const command = placeEdit(session, office, finder, place, {
                    text: otherwise
                        ? { deleteTextBindingOtherwise: { otherwise: id } }
                        : { deleteTextBindingOption: { option: id } },
                    rows: otherwise
                        ? { deleteRowBindingOtherwise: { otherwise: id } }
                        : { deleteRowBindingOption: { option: id } },
                    slides: otherwise
                        ? { deleteSlideBindingOtherwise: { otherwise: id } }
                        : { deleteSlideBindingOption: { option: id } },
                });
                return revision ? recorded(command, revision) : command;
            });
            inOneStep(session, () => {
                for (const command of commands) session.execute(command);
            });
            return { ...choicesRead(session, office, choices), ...trackedBy(text.tracking, revision) } as never;
        },
    });
}

/** Moves an option of a choice in text before another: the engine's `reorderTextBindingOption`. */
export function reorderTextBindingOption<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    const text = office.text;
    return defineTool({
        name: "reorder_text_binding_option",
        description:
            "Moves an option of a choice in text, with what it holds, before another option of the same choice, " +
            "or before its otherwise, as one step to undo: the choice keeps the first option whose values match, " +
            "so order decides which one a value two match keeps. The otherwise stays last. A choice of rows" +
            (office.docType === "presentation" ? " or slides" : "") +
            " can't be reordered. Returns the choice, as list_bindings gives it now, with the text it's in, as " +
            `${text.reads} gives it.`,
        input: z.strictObject({
            option: z.string().describe("The option's id, as list_bindings gives a choice's `options`."),
            before: z
                .string()
                .optional()
                .describe(
                    "The id of the option of the same choice it goes before. Absent for last, before its otherwise.",
                ),
            ...text.tracking.input,
        }),
        output: z.object(choicesNow(office)),
        errors: ["not_template", "no_binding", "untrackable"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(session, office, "template", "only a template's choices have options.");
            const revision = recording(session, context, trackAsked(input));
            const { option, before } = input as { option: string; before?: string };
            const report = office.report(session);
            const { place, option: moved } = namedIn(report, option);
            if (!moved || kindOf(moved.binding) === "otherwise") {
                throw new ToolError(
                    "no_binding",
                    `${option} isn't a choice's option: list_bindings gives each choice's \`options\`; its ` +
                        "otherwise stays last.",
                );
            }
            if (!("text" in place.ref)) {
                throw new ToolError(
                    "no_binding",
                    `${option} is an option of a choice of ${"rows" in place.ref ? "rows" : "slides"}, whose ` +
                        "options can't be reordered: only a choice in text's can.",
                );
            }
            if (before !== undefined) {
                const target = place.options.find((candidate) => candidate.id === before);
                if (!target || kindOf(target.binding) === "otherwise" || before === option) {
                    throw new ToolError(
                        "no_binding",
                        `${before} isn't another option of the choice ${option} is in: its options are ` +
                            `${place.options
                                .filter((candidate) => kindOf(candidate.binding) !== "otherwise")
                                .map(({ id }) => id)
                                .join(", ")}.`,
                    );
                }
            }
            const finder = new Finder(session, office);
            const command = placeEdit(session, office, finder, place, {
                text: { reorderTextBindingOption: { option, ...(before !== undefined ? { before } : {}) } },
            });
            inOneStep(session, () => session.execute(revision ? recorded(command, revision) : command));
            const choices = new Set([refId(place.ref)]);
            return { ...choicesRead(session, office, choices), ...trackedBy(text.tracking, revision) } as never;
        },
    });
}
