import type { Binding, BindingOption, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { kindOf } from "../../../binding.ts";
import { inOneStep } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import type { TextRead } from "../../../read.ts";
import { defineTool } from "../../../tool.ts";
import { type Tracking, recorded, recording, trackAsked, trackedBy } from "../../../track.ts";
import { minting } from "../table/office.ts";
import { shortenedAll } from "../text/office.ts";
import {
    type BindingDomain,
    type DomainCommands,
    Finder,
    type OfficeBindings,
    type PlaceEntry,
    type Report,
    bindingListed,
    domainEdit,
    inDomain,
    inState,
    listed,
    namedIn,
    placeEdit,
    refId,
} from "./office.ts";
import { tagGiven } from "./tags.ts";

/** The choice `id` names in `report`. Rejects with a `no_binding` `ToolError` where it names none, or another binding. */
export function choiceNamed(report: Report, id: string): PlaceEntry {
    const { place, option } = namedIn(report, id);
    if (option || !("choice" in place.binding)) {
        throw new ToolError(
            "no_binding",
            `${id} isn't a choice: list_bindings gives each choice's id, \`{{#choose …}}\`.`,
        );
    }
    return place;
}

/** The fields of an answer that gives what changed in choices: the choices now, and the texts they're in. */
export function choicesNow<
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
export function choicesRead(session: WasmSession, office: OfficeBindings, ids: ReadonlySet<string>) {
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

/** The tool making or deleting a choice's `part` in `domain`, for a refusal naming it. */
const partTool = (verb: "create" | "delete", part: Part) => (domain: BindingDomain) =>
    `${verb}_${domain.single}_binding_${part}`;

/** A choice's part: an option, kept for its values, or its otherwise, kept where none match. */
export type Part = "option" | "otherwise";

/** A part to make: in choice `choice`, kept for `option`'s values where it's an option. */
export type Made<P extends Part> = { readonly choice: string } & (P extends "option"
    ? { readonly option: BindingOption }
    : unknown);

/**
 * How a domain makes a choice's part: what a new one holds, and the command
 * making it, which takes the id the tool mints for it, or, where the engine
 * mints it, makes it without, `ids` reading every option's and otherwise's
 * id of the domain to find it.
 */
export type Creating<Key extends BindingDomain["key"], P extends Part> = {
    /** What a new one holds, as the tool's description says it. */
    readonly holds: string;
} & (
    | {
          readonly mints: "tool";
          readonly edit: (made: Made<P> & { readonly id: string }) => DomainCommands[Key];
      }
    | {
          readonly mints: "engine";
          readonly edit: (made: Made<P>) => DomainCommands[Key];
          readonly ids: (session: WasmSession) => ReadonlySet<string>;
      }
);

/**
 * The tool making options, or otherwise, in a template's choices of
 * `domain`, after each choice's last option, or last, by `creating`'s
 * command: `create_row_binding_option` and its like, each defined in its
 * domain's tools.
 */
export function createBindingPart<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
    Key extends BindingDomain["key"],
    Single extends string,
    P extends Part,
>(
    office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>,
    domain: BindingDomain<Key, string, Single>,
    part: P,
    creating: Creating<Key, P>,
) {
    const text = office.text;
    const otherwise = part === "otherwise";
    const given = otherwise
        ? {
              choices: z
                  .array(z.string())
                  .min(1)
                  .max(100)
                  .describe(`The ids of the choices ${domain.of}, as list_bindings gives them, each without one.`),
          }
        : {
              options: z
                  .array(
                      z.strictObject({
                          choice: z.string().describe(`The choice's id, as list_bindings gives it.`),
                          tag: z
                              .string()
                              .describe('Its tag, the values it\'s kept for: `{{:when "high" "very high"}}`.'),
                      }),
                  )
                  .min(1)
                  .max(100)
                  .describe("The options to make, in order: two for one choice go in the order given."),
          };
    return defineTool({
        name: `create_${domain.single}_binding_${part}`,
        description:
            (otherwise
                ? `Makes an otherwise in the template's choices ${domain.of}, as one step to undo, as the editor's ` +
                  "Add otherwise does: `{{:otherwise}}`, last, kept where no option's values match. A choice has " +
                  "one at most. "
                : `Makes options in the template's choices ${domain.of}, as one step to undo, as the editor's Add ` +
                  'option does: each kept for its values, `{{:when "high"}}`, after the choice\'s last option, ' +
                  "before its otherwise. ") +
            `${creating.holds} Returns each one made, where it is, and each choice, as list_bindings gives it now, with ` +
            `the texts they're in, as ${text.reads} gives them.`,
        input: z.strictObject({ ...given, ...text.tracking.input }),
        output: z.object({
            added: z
                .array(
                    z.object({
                        id: z.string().describe(`Its id, which rebind_${domain.plural} and the delete tools take.`),
                        ...bindingListed(office).pick({
                            tag: true,
                            at: true,
                            start: true,
                            end: true,
                            table: true,
                            rows: true,
                        }).shape,
                        ...(domain.key === "slides"
                            ? { slides: z.array(z.string()).optional().describe("The ids of the slides it holds.") }
                            : {}),
                        choice: z.string().describe("The id of the choice it's in."),
                    }),
                )
                .describe(
                    "Each one it made, in the order given: its id, its tag and where it is, in text by its text's " +
                        "`at`, `start` and `end`, inside it; of rows by its table and `rows`.",
                ),
            ...choicesNow(office),
        }),
        errors: ["not_template", "no_binding", "bad_tag", "has_otherwise", "untrackable"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(session, office, "template", "only a template's choices take options.");
            const revision = recording(session, context, trackAsked(input));
            const asked = otherwise
                ? (input as { choices: string[] }).choices.map((choice) => ({ choice, tag: "{{:otherwise}}" }))
                : (input as { options: { choice: string; tag: string }[] }).options;
            const report = office.report(session);
            const finder = new Finder(session, office);
            const mint = minting(session);
            const minted = creating.mints === "engine" ? creating.ids : undefined;
            // Each one's command, run in the order given, and its id: minted here, or by the engine.
            const steps = asked.map(({ choice, tag }) => {
                const place = choiceNamed(report, choice);
                inDomain(place, domain, choice, "a choice", partTool("create", part));
                if (otherwise && place.options.some(({ binding }) => kindOf(binding) === "otherwise")) {
                    throw new ToolError("has_otherwise", `Choice ${choice} has an otherwise already.`);
                }
                const option = otherwise
                    ? undefined
                    : (tagGiven(tag, `for ${choice}`, ["option"]) as Extract<Binding, { option: unknown }>).option;
                const made = (option ? { choice, option } : { choice }) as Made<P>;
                let id: string | undefined;
                let edit: DomainCommands[Key];
                if (creating.mints === "engine") edit = creating.edit(made);
                else {
                    id = mint();
                    edit = creating.edit({ ...made, id });
                }
                const command = placeEdit(session, office, finder, place, domainEdit(domain, edit));
                return { place, tag, command: revision ? recorded(command, revision) : command, id };
            });
            const ids = inOneStep(session, () =>
                steps.map(({ command, id }) => {
                    if (!minted) {
                        session.execute(command);
                        return id!;
                    }
                    const before = minted(session);
                    session.execute(command);
                    return [...minted(session)].find((made) => !before.has(made))!;
                }),
            );
            const after = new Finder(session, office);
            const added = steps.map(({ place, tag }, i) => {
                const id = ids[i]!;
                const where = after.where({ ...place, ref: { [domain.key]: { id } } as PlaceEntry["ref"] });
                return { id, tag, ...where, choice: refId(place.ref) };
            });
            const choices = new Set(added.map(({ choice }) => choice));
            return { added, ...choicesRead(session, office, choices), ...trackedBy(text.tracking, revision) } as never;
        },
    });
}

/** How a domain deletes a choice's part: the command deleting the one `id` names. */
export interface Deleting<Key extends BindingDomain["key"]> {
    readonly edit: (id: string) => DomainCommands[Key];
}

/**
 * The tool deleting options, or otherwise, of a template's choices of
 * `domain`, with what each holds, by `deleting`'s command:
 * `delete_row_binding_option` and its like, each defined in its domain's
 * tools.
 */
export function deleteBindingPart<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
    Key extends BindingDomain["key"],
    Single extends string,
    P extends Part,
>(
    office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>,
    domain: BindingDomain<Key, string, Single>,
    part: P,
    deleting: Deleting<Key>,
) {
    const text = office.text;
    const otherwise = part === "otherwise";
    const field = otherwise ? "otherwises" : "options";
    const ids = z
        .array(z.string())
        .min(1)
        .max(100)
        .describe(`The ids of the ${field}, as list_bindings gives a choice's \`options\`.`);
    const given = otherwise ? { otherwises: ids } : { options: ids };
    return defineTool({
        name: `delete_${domain.single}_binding_${part}`,
        description:
            (otherwise
                ? `Deletes the otherwise of the template's choices ${domain.of}, with what it holds, as one step to ` +
                  "undo, as the editor's Delete otherwise does: a value no option matches then keeps nothing. "
                : `Deletes options of the template's choices ${domain.of}, with what each holds, as one step to ` +
                  "undo, as the editor's Delete option does. A choice keeps one option: ") +
            (otherwise
                ? ""
                : `to take a choice away, keeping one option's content, unbind_${domain.plural} does it. `) +
            "Returns each choice, as list_bindings gives it now, with the texts they're in, as " +
            `${text.reads} gives them.`,
        input: z.strictObject({ ...given, ...text.tracking.input }),
        output: z.object(choicesNow(office)),
        errors: ["not_template", "no_binding", "untrackable"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(session, office, "template", "only a template's choices have options.");
            const revision = recording(session, context, trackAsked(input));
            const named = (input as Record<string, string[]>)[field]!;
            const report = office.report(session);
            const finder = new Finder(session, office);
            const choices = new Set<string>();
            const commands = named.map((id): UDocCommand => {
                const { place, option } = namedIn(report, id);
                if (!option) {
                    throw new ToolError(
                        "no_binding",
                        `${id} is a binding place, not a choice's ${part}: unbind_${domain.plural} takes it away, ` +
                            "keeping what it holds.",
                    );
                }
                inDomain(place, domain, id, `the ${part} of a choice`, partTool("delete", part));
                if ((kindOf(option.binding) === "otherwise") !== otherwise) {
                    throw new ToolError(
                        "no_binding",
                        `${id} is a choice's ${otherwise ? "option" : "otherwise"}: ` +
                            `${partTool("delete", otherwise ? "option" : "otherwise")(domain)} deletes it.`,
                    );
                }
                choices.add(refId(place.ref));
                const command = placeEdit(session, office, finder, place, domainEdit(domain, deleting.edit(id)));
                return revision ? recorded(command, revision) : command;
            });
            inOneStep(session, () => {
                for (const command of commands) session.execute(command);
            });
            return { ...choicesRead(session, office, choices), ...trackedBy(text.tracking, revision) } as never;
        },
    });
}
