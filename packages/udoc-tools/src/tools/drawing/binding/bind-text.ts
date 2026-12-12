import type { Binding, BindingOption, TextBinding, TextCommand, TextStoryPointer } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { range, rangeIn } from "../../../address.ts";
import { kindOf, readTag } from "../../../binding.ts";
import { execute, inOneStep } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { readUnits, storyUnits } from "../../../text.ts";
import { defineTool } from "../../../tool.ts";
import type { TextRead } from "../../../read.ts";
import { type Tracking, recording, trackAsked, trackedBy } from "../../../track.ts";
import { minting } from "../table/office.ts";
import { RANGE_ERRORS, addressIn, keepingLast, rangeGivenIn, shortenedAll, storyOf } from "../text/office.ts";
import { type Listed, type OfficeBindings, bindingListed, inState, listed } from "./office.ts";

/** The kinds of binding a tag binding text makes: those that make a binding place. */
const PLACES = ["variable", "repeat", "condition", "choice"];

/**
 * `given`, a tag the agent gives for `what`, read: what it binds. Rejects
 * with a `bad_tag` `ToolError` where it doesn't read as one tag, or binds
 * other than `kinds` say.
 */
export function tagGiven(given: string, what: string, kinds: readonly string[]): Binding {
    const read = readTag(given);
    if ("error" in read) throw new ToolError("bad_tag", `\`${given}\`, ${what}, doesn't read as a tag: ${read.error}.`);
    const kind = kindOf(read.binding);
    if (!kinds.includes(kind)) {
        const article = (word: string) => (/^[aeiou]/u.test(word) ? `an ${word}` : `a ${word}`);
        throw new ToolError(
            "bad_tag",
            `\`${given}\`, ${what}, is ${article(kind)}'s tag: give ${kinds.map(article).join("'s or ")}'s.`,
        );
    }
    return read.binding;
}

/** A binding place's binding, as the agent gives it, with a choice's first option. */
export interface PlaceGiven {
    readonly binding: Binding;
    readonly option?: BindingOption | undefined;
}

/**
 * `tag` and `option`, the tags the agent gives a binding place, read: what it
 * binds, of one of `kinds`, and a choice's first option. Rejects with a
 * `bad_tag` `ToolError` where either doesn't read, where a choice lacks its
 * option or another binding has one, and, where it binds whole `over`
 * (`rows`, `slides`), for a repeat with a separator, as nothing stands
 * between two of them.
 */
export function placeGiven(
    tag: string,
    option: string | undefined,
    kinds: readonly string[],
    over?: string,
): PlaceGiven {
    const binding = tagGiven(tag, "the tag", kinds);
    const first = option !== undefined ? tagGiven(option, "the option", ["option"]) : undefined;
    if ("choice" in binding !== (first !== undefined)) {
        throw new ToolError(
            "bad_tag",
            first
                ? `\`${tag}\` isn't a choice's tag, so it takes no \`option\`.`
                : `\`${tag}\` is a choice's: give its first option's tag as \`option\`, \`{{:when "low"}}\`.`,
        );
    }
    if (
        over !== undefined &&
        "repeat" in binding &&
        (binding.repeat.join !== undefined || binding.repeat.last !== undefined)
    ) {
        throw new ToolError(
            "bad_tag",
            `\`${tag}\` has \`join\` or \`last\`, which a repeat over ${over} takes none of: nothing stands between ` +
                `two ${over}.`,
        );
    }
    return { binding, option: first && "option" in first ? first.option : undefined };
}

/** A place to bind, found: its text, its range, the binding to make there, and the text it covers. */
interface Found {
    readonly index: number;
    readonly key: string;
    readonly address: object;
    start: TextStoryPointer;
    end: TextStoryPointer;
    readonly binding: Binding;
    readonly option?: BindingOption | undefined;
    readonly covered: string;
}

/** Binds text of a template's: a variable, or a repeat, a condition or a choice, over each place given. */
export function bindText<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
>(office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>) {
    const text = office.text;
    return defineTool({
        name: "bind_text",
        description:
            "Makes binding places in the template's text, each over a place as replace_text takes it, as one step " +
            "to undo, as the editor's Bind does: a variable, `{{deal.fee}}`, whose placeholder takes the place of " +
            "the text it covers, which a fill writes the data's value in; or a repeat's, a condition's or a " +
            "choice's opening tag, around the text, within a paragraph or around the paragraphs it touches. A " +
            "choice holds the text in its first option, `option`, with an empty otherwise after it. Bind every " +
            "place find_text gives in one call. A variable takes no default unless its tag gives one, `{{client." +
            'title or "Client"}}`: give the text it covered in the sample data, with set_sample_data. In a template ' +
            "typed braces are only text, so this binds, not replace_text. Returns each binding place, as " +
            `list_bindings gives it, and the paragraphs it changed, as ${text.reads} gives them now.`,
        input: z.strictObject({
            places: z
                .array(
                    z.strictObject({
                        ...text.address,
                        ...range,
                        tag: z
                            .string()
                            .describe(
                                'Its tag: a variable, `{{client.name}}`; a repeat\'s, `{{#fund in funds join ", "}}`; ' +
                                    "a condition's, `{{#if fund.closed}}` or `{{#if not fund.closed}}`; or a " +
                                    "choice's, `{{#choose fund.rating}}`.",
                            ),
                        option: z
                            .string()
                            .optional()
                            .describe(
                                'A choice\'s first option\'s tag, `{{:when "low" "medium"}}`. Only for a choice.',
                            ),
                    }),
                )
                .min(1)
                .max(500)
                .describe("Where to bind, each with its tag: none overlapping another but by holding it whole."),
            ...text.tracking.input,
        }),
        output: z.object({
            bound: z
                .array(
                    bindingListed(office).extend({
                        covered: z
                            .string()
                            .optional()
                            .describe("The text a variable's placeholder took the place of, for the sample data."),
                    }),
                )
                .describe("Each binding place it made, in the order given, as list_bindings gives it."),
            texts: z.array(text.text).describe(`Each text it changed, as ${text.reads} gives it now.`),
            more: z
                .int()
                .min(1)
                .optional()
                .describe("How many more blocks it changed, left out to keep its answer short."),
            ...text.tracking.output,
        }),
        errors: ["not_template", "bad_tag", ...text.errors, ...RANGE_ERRORS, "layout_not_ready"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, input, context) => {
            inState(
                session,
                office,
                "template",
                "only a template's text is bound. In a plain one, write each tag in the text, and make_template " +
                    "makes it a template when the person asks.",
            );
            const revision = recording(session, context, trackAsked(input));
            const places = (input as unknown as { places: (Record<string, unknown> & { tag: string })[] }).places;
            const found = places.map((place, index): Found => {
                const { binding, option } = placeGiven(place.tag, place.option as string | undefined, PLACES);
                const address = addressIn(text, place);
                const at = text.textAt(session, address as never);
                const story = storyOf(at, "it has no text to bind.");
                const { start, end } = keepingLast(story, rangeIn(story, at.name, rangeGivenIn(place)));
                const covered = readUnits(story).slice(start.offset, end.offset).join("");
                const key = JSON.stringify(address);
                return { index, key, address, start, end, binding, option, covered };
            });
            overlapsChecked(found);
            const mint = minting(session);
            const ids = new Map<number, string>();
            // In each text the last first, a place inside another before it; what follows moves by what each wrote.
            const order = [...found].sort(
                (a, b) => a.key.localeCompare(b.key) || b.start.offset - a.start.offset || a.end.offset - b.end.offset,
            );
            inOneStep(session, () => {
                for (const place of order) {
                    const id = mint();
                    ids.set(place.index, id);
                    // Found again, as a bind before it in another text may have moved the table or drawing it's in.
                    const at = text.textAt(session, place.address as never);
                    const before = storyUnits(at.story!).length;
                    execute(session, at.edit(bindCommand(place, id, mint)), revision);
                    const moved = storyUnits(text.textAt(session, place.address as never).story!).length - before;
                    for (const other of order) {
                        if (other === place || other.key !== place.key || ids.has(other.index)) continue;
                        if (other.end.offset >= place.end.offset)
                            other.end = { ...other.end, offset: other.end.offset + moved };
                    }
                }
            });
            const entries = new Map(
                listed(session, office).flatMap((entry) => (entry.id !== undefined ? [[entry.id, entry]] : [])),
            );
            const bound = found.map(({ index, binding, covered }) => {
                const entry = entries.get(ids.get(index)!) ?? ({ id: ids.get(index)!, tag: "" } as Listed);
                return "variable" in binding && covered !== "" ? { ...entry, covered } : entry;
            });
            // Each text's blocks around what it bound, in the order given.
            const texts = new Map<string, { address: object; stretches: { from: number; to: number }[] }>();
            for (const [i, { key, address }] of found.entries()) {
                const entry = bound[i]!;
                const held = texts.get(key) ?? { address, stretches: [] };
                texts.set(key, held);
                if (entry.start && entry.end) held.stretches.push({ from: entry.start.offset, to: entry.end.offset });
            }
            const now = shortenedAll(
                [...texts.values()].map(({ address, stretches }) =>
                    text.readText(session, address as never, stretches),
                ),
            );
            return { bound, ...now, ...trackedBy(text.tracking, revision) } as never;
        },
    });
}

/**
 * Check no two of `found` in one text overlap but by one holding the other
 * whole. Rejects with a `bad_range` `ToolError` where two do.
 */
function overlapsChecked(found: readonly Found[]): void {
    for (const a of found) {
        for (const b of found) {
            if (a === b || a.key !== b.key) continue;
            const [s, e, t, f] = [a.start.offset, a.end.offset, b.start.offset, b.end.offset];
            if (s < t && t < e && e < f) {
                throw new ToolError(
                    "bad_range",
                    `\`${a.covered}\` and \`${b.covered}\` overlap: a binding place holds another whole, or none of ` +
                        "it.",
                );
            }
        }
    }
}

/** The command making `place`'s binding place, by id `id`, a choice's option and otherwise by ids `mint` gives. */
function bindCommand(place: Found, id: string, mint: () => string): TextCommand {
    const { binding, option, start, end } = place;
    const bound: TextBinding =
        "variable" in binding
            ? { variable: { id, binding: binding.variable } }
            : "repeat" in binding
              ? { repeat: { id, binding: binding.repeat } }
              : "condition" in binding
                ? { condition: { id, binding: binding.condition } }
                : { choice: { id, binding: (binding as Extract<Binding, { choice: unknown }>).choice } };
    const options = option ? { option: { id: mint(), binding: option }, otherwise: { id: mint() } } : {};
    return { bindText: { range: { start, end }, binding: bound, ...options } };
}
