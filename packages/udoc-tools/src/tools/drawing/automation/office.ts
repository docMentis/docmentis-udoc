import type {
    Automation,
    AutomationCommand,
    Binding,
    BindingData,
    BindingError,
    BindingSchema,
    PresentationBindingPlaceRef,
    ShapeCommand,
    SlideCommand,
    Table,
    TableCommand,
    TextBinding,
    TextCommand,
    TextStory,
    TextStoryPointer,
    UDocCommand,
    UDocSelection,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type Range, pointer } from "../../../address.ts";
import { errorSaid, rowPlacesOf, tagOf } from "../../../binding.ts";
import { ToolError } from "../../../error.ts";
import { bindingRangesIn } from "../../../text.ts";
import type { Stretch, TextRead } from "../../../read.ts";
import type { Tracking } from "../../../track.ts";
import type { TableAt } from "../table/office.ts";
import type { OfficeTextAt } from "../text/office.ts";

/**
 * How an Office document of one doc type holds its bindings, which the
 * automation tools, each defined once, act on alike: as the engine's binding
 * commands are one set, each doc type running them on the texts, tables,
 * shapes and slides it holds.
 */
export interface OfficeBindings<
    Address extends z.ZodRawShape = z.ZodRawShape,
    Tracks extends Tracking = Tracking,
    Read extends TextRead<unknown, unknown> = TextRead<unknown, unknown>,
> {
    /** Its doc type. */
    readonly docType: "presentation" | "wordprocessing";
    /** What a document of it is called, as a description says it: `document`, `presentation`. */
    readonly noun: string;
    /** How it names its texts, as the text tools do. */
    readonly text: BindingText<Address, Tracks, Read>;
    /** How it names its tables, as the table tools do. */
    readonly table: { tableAt(session: WasmSession, address: never): TableAt };
    /** The paths a binding place's `at` is, a text's or a table's, as a list's entry gives it. */
    readonly at: z.ZodType;
    /** Its automation part: what makes it a template or an instance. Undefined for a plain document. */
    automation(session: WasmSession): Automation | undefined;
    /** The engine's report of its bindings, each entry as every doc type's is. */
    report(session: WasmSession): Report;
    /** Each of its texts that may hold binding places, with its address, as the text tools take it. */
    texts(session: WasmSession): Iterable<{ address: object; story: TextStory }>;
    /** Each of its tables that may hold row binding places, with its address, as the table tools take it. */
    tables(session: WasmSession): Iterable<{ address: object; table: Table }>;
    /** The slides, by their ids, slide binding place `id` holds. Undefined for a document without slides. */
    slidesOf?(session: WasmSession, id: string): string[] | undefined;
}

/**
 * What the automation tools take of how a doc type names its texts, its
 * {@link OfficeText}: an address, which the text tools take, and the text it
 * names, as it is and as its read gives it.
 */
export interface BindingText<
    Address extends z.ZodRawShape = z.ZodRawShape,
    Tracks extends Tracking = Tracking,
    Read extends TextRead<unknown, unknown> = TextRead<unknown, unknown>,
> {
    readonly tracking: Tracks;
    readonly address: Address;
    readonly text: z.ZodType<Read>;
    readonly reads: string;
    readonly errors: readonly string[];
    textAt(session: WasmSession, address: never): OfficeTextAt;
    readText(session: WasmSession, address: never, stretches: readonly Stretch[]): Read;
    addressOf(session: WasmSession, selection: UDocSelection): (object & Range) | undefined;
}

/** The engine's report of a document's bindings, each entry as every doc type's is. */
export interface Report {
    readonly schema: BindingSchema;
    readonly entries: readonly Entry[];
}

/** An entry of the engine's report: a binding place, or a tag in a plain document's text. */
export type Entry = { readonly place: PlaceEntry } | { readonly tag: TagEntry };

/**
 * A binding place, as the engine reports it: how its doc type names it, the
 * slide it's on where it has one, by its id, what it binds and what's wrong
 * with it, and a choice's options and otherwise, by their ids.
 */
export interface PlaceEntry {
    readonly ref: PresentationBindingPlaceRef;
    readonly slide?: string | undefined;
    readonly binding: Binding;
    readonly path?: string | undefined;
    readonly error?: BindingError | undefined;
    readonly options: readonly { readonly id: string; readonly binding: Binding }[];
}

/** A tag in a plain document's text, as the engine reports it: what selects it, where it has one, and what it says. */
export interface TagEntry {
    readonly selection?: UDocSelection | undefined;
    readonly text: string;
    readonly path?: string | undefined;
    readonly error?: BindingError | undefined;
}

/** The id of the binding place, the option or the otherwise `ref` names, whatever its kind. */
export function refId(ref: { [kind: string]: { id: string } }): string {
    return Object.values(ref)[0]!.id;
}

/**
 * The binding places of one domain, as the engine's commands for them name
 * it: in text, of a table's rows, or of slides. A tool acting on them is
 * named as its command is, `unbind_rows` for UnbindRows and
 * `create_row_binding_option` for CreateRowBindingOption.
 */
export interface BindingDomain<
    Key extends "text" | "rows" | "slides" = "text" | "rows" | "slides",
    Plural extends string = string,
    Single extends string = string,
> {
    /** Its binding places' `ref`'s kind. */
    readonly key: Key;
    /** Its name in the commands on its binding places: UnbindRows, `rows`. */
    readonly plural: Plural;
    /** Its name in the commands on a choice's parts: CreateRowBindingOption, `row`. */
    readonly single: Single;
    /** Where its binding places are, as a description says it: `in text`, `of a table's rows`. */
    readonly of: string;
}

/** Binding places in text: variables, repeats, conditions and choices around a stretch of it. */
export const TEXT_DOMAIN = { key: "text", plural: "text", single: "text", of: "in text" } as const;
/** Binding places of a table's rows: a repeat, a condition or a choice around a run of them. */
export const ROWS_DOMAIN = { key: "rows", plural: "rows", single: "row", of: "of a table's rows" } as const;
/** Binding places of a deck's slides: a repeat, a condition or a choice around a run of them. */
export const SLIDES_DOMAIN = { key: "slides", plural: "slides", single: "slide", of: "of slides" } as const;

const DOMAINS: Readonly<Record<string, BindingDomain>> = {
    text: TEXT_DOMAIN,
    rows: ROWS_DOMAIN,
    slides: SLIDES_DOMAIN,
};

/** The domain binding place `place` is in, undefined for a shape's, which set_shape_binding sets. */
export function domainOf(place: PlaceEntry): BindingDomain | undefined {
    return DOMAINS[Object.keys(place.ref)[0]!];
}

/**
 * Rejects with a `no_binding` `ToolError` where `place`, which `id` names,
 * isn't in `domain`, saying what it is, `what` a binding place or an
 * option, and naming the tool `toolFor` gives for its own domain, or
 * set_shape_binding for a shape's.
 */
export function inDomain(
    place: PlaceEntry,
    domain: BindingDomain,
    id: string,
    what: string,
    toolFor: (domain: BindingDomain) => string,
): void {
    const own = domainOf(place);
    if (own?.key === domain.key) return;
    throw new ToolError(
        "no_binding",
        own
            ? `${id} is ${what} ${own.of}: ${toolFor(own)} takes it.`
            : `${id} binds a shape: set_shape_binding sets or takes off a shape's condition.`,
    );
}

/** The tool taking a binding place of `domain` away, for a refusal naming it: `unbind_rows`. */
export const unbindFor = ({ plural }: BindingDomain): string => `unbind_${plural}`;

/** The command each domain runs on its binding places, a text's, a table's or the slides'. */
export interface DomainCommands {
    readonly text: TextCommand;
    readonly rows: TableCommand;
    readonly slides: SlideCommand;
}

/** `command`, one of `domain`'s, as placeEdit takes it. */
export function domainEdit<Key extends BindingDomain["key"]>(
    domain: BindingDomain<Key>,
    command: DomainCommands[Key],
): Partial<DomainCommands> {
    return { [domain.key]: command };
}

/** Which of the three states a document is in, as its automation part says. */
export type State = "plain" | "template" | "instance";

/** The state `automation`, a document's automation part, says it's in. */
export function stateOf(automation: Automation | undefined): State {
    if (automation === undefined) return "plain";
    return "template" in automation.role ? "template" : "instance";
}

/** The data `automation` keeps: a template's sample data, or what an instance was last filled with. */
export function dataOf(automation: Automation | undefined): BindingData | undefined {
    if (automation === undefined) return undefined;
    const { role } = automation;
    return "template" in role ? role.template.sampleData : role.instance.data;
}

/** What each state is, as a message says it. */
const STATES: Record<State, string> = {
    plain: "plain, not a template",
    template: "a template",
    instance: "an instance, filled from a template's data",
};

/**
 * The automation part of `office`'s document `session` is on, checked to be
 * in state `want`. Rejects with a `not_plain`, `not_template` or
 * `not_instance` `ToolError` where it isn't, saying what it is, and `why`.
 */
export function inState(session: WasmSession, office: OfficeBindings, want: State, why: string): Automation {
    const automation = office.automation(session);
    const state = stateOf(automation);
    if (state !== want) throw new ToolError(`not_${want}`, `The ${office.noun} is ${STATES[state]}: ${why}`);
    return automation!;
}

/** `command`, run on the document's automation, whatever its doc type. */
export function automationEdit(command: AutomationCommand): { automation: AutomationCommand } {
    return { automation: command };
}

/** What a binding place's `error` and a tag's are, for a description. */
const ERRORS =
    "What's wrong with it, as the engine reads it: `unclosedTag`, `{{` with no `}}` after it in its paragraph; " +
    "`unclosedQuote`; `empty`, nothing between the braces; `unexpected: …`, something the syntax doesn't allow " +
    "where it stands; `unclosedPair`, an opening tag no closing tag closes; `unmatchedClose`, a closing tag that " +
    "doesn't close the pair opened last; `misplacedOption`, an option outside a choice or after its otherwise; " +
    "`emptyChoice`, a choice with no option; `textBeforeOption`, text in a choice before its first option; " +
    "`splitPair`, a pair's tags not standing alike, one alone in its paragraph and the other sharing one, or in " +
    "different paragraphs; `conflictingType`, a binding implying another type at its path than an earlier one " +
    "does, text where a list is, say; `separatorsOnSlides` and `separatorsOnRows`, a repeat over slides or rows " +
    "with `join` or `last`. Absent where nothing is.";

/** What a list of a document's bindings gives of each, in `office`'s documents. */
export function bindingListed(office: OfficeBindings) {
    const slides = office.docType === "presentation";
    return z.object({
        id: z
            .string()
            .optional()
            .describe(
                "Its id, which the rebind_ and unbind_ tools of its domain take. Absent for a tag in a plain " +
                    "document's text, not a binding place yet.",
            ),
        tag: z
            .string()
            .describe(
                "Its tag, braces and all, as a template's author writes it: `{{client.name}}`, a variable; " +
                    '`{{#fund in funds join ", "}}`, a repeat; `{{#if fund.closed}}`, a condition; `{{#choose ' +
                    "fund.rating}}`, a choice.",
            ),
        path: z
            .string()
            .optional()
            .describe(
                "Where in the data it binds, from its root, through the repeats around it: `funds[].name` for " +
                    "`{{fund.name}}` inside `{{#fund in funds}}`. Absent for a tag that doesn't read.",
            ),
        error: z.string().optional().describe(ERRORS),
        at: office.at
            .optional()
            .describe(
                "The path to the text it's in, with `start` and `end`; or to the text or the shapes holding its " +
                    "table, with `table` and `rows`" +
                    (slides ? "; or to the slide its shape is on, with `shape`." : ".") +
                    " Absent for a tag no address names, one in a text box.",
            ),
        start: pointer.optional().describe("Where it starts in its text, inside it."),
        end: pointer.optional().describe("Where it ends, inside it."),
        table: z.string().optional().describe("The id of the table whose rows it holds."),
        rows: z
            .object({
                from: z.int().min(1).describe("The first row it holds, counting from 1, as the table tools do."),
                to: z.int().min(1).describe("The last."),
            })
            .optional()
            .describe("The rows it holds. Absent for none."),
        ...(slides
            ? {
                  shape: z.string().optional().describe("The id of the shape it keeps shown or hides."),
                  slides: z
                      .array(z.string())
                      .optional()
                      .describe("The ids of the slides it holds, in order, for a binding place around whole slides."),
              }
            : {}),
        options: z
            .array(
                z.object({
                    id: z.string().describe("Its id, which the option tools and unbind_text's `keep` take."),
                    tag: z.string().describe('Its tag: `{{:when "low"}}`, or `{{:otherwise}}`.'),
                }),
            )
            .optional()
            .describe(
                "A choice's options, in order, its otherwise last: a template's every one, an instance's the one " +
                    "its fill kept.",
            ),
    });
}

/** A binding place or a tag, as a list gives it. */
export type Listed = z.output<ReturnType<typeof bindingListed>>;

/**
 * Each binding place of `office`'s document `session` is on, in a template
 * or an instance, as the engine reports it, with where it is in the tools'
 * terms; or in a plain document each tag the engine reports in its text,
 * where an address names it.
 */
export function listed(session: WasmSession, office: OfficeBindings, report = office.report(session)): Listed[] {
    const finder = new Finder(session, office);
    return report.entries.map((entry) => {
        if ("tag" in entry) {
            const { selection, text, path, error } = entry.tag;
            const address = selection && office.text.addressOf(session, selection);
            return {
                tag: text,
                ...(path !== undefined ? { path } : {}),
                ...(error !== undefined ? { error: errorSaid(error) } : {}),
                ...address,
            };
        }
        const { ref, binding, path, error, options } = entry.place;
        return {
            id: refId(ref),
            tag: tagOf(binding),
            ...(path !== undefined ? { path } : {}),
            ...(error !== undefined ? { error: errorSaid(error) } : {}),
            ...finder.where(entry.place),
            ...(options.length > 0 ? { options: options.map(({ id, binding }) => ({ id, tag: tagOf(binding) })) } : {}),
        };
    });
}

/** A binding place in text, as the tools find it: its text's address, its range, inside it, and the binding it is. */
export interface TextPlace {
    readonly address: object;
    readonly start: TextStoryPointer;
    readonly end: TextStoryPointer;
    readonly binding: TextBinding;
}

/**
 * Finds where binding places are in a document, in the tools' terms: a
 * text's by walking each text for its id, a table's rows by walking each
 * table's, as the engine's report gives none.
 */
export class Finder {
    readonly #session: WasmSession;
    readonly #office: OfficeBindings;
    #texts: Map<string, TextPlace> | undefined;
    #rows: Map<string, { address: object; rows?: { from: number; to: number } | undefined }> | undefined;

    constructor(session: WasmSession, office: OfficeBindings) {
        this.#session = session;
        this.#office = office;
    }

    /** Where binding place `place` is, in the tools' terms. Nothing where it's nowhere the tools reach. */
    where(place: PlaceEntry): object {
        const { ref, slide } = place;
        if ("text" in ref) return this.text(ref.text.id) ?? {};
        if ("rows" in ref) {
            const found = this.rows(ref.rows.id);
            return found ? { ...found.address, ...(found.rows ? { rows: found.rows } : {}) } : {};
        }
        if ("shape" in ref) return slide !== undefined ? { at: [{ slide }], shape: ref.shape.id } : {};
        const slides = this.#office.slidesOf?.(this.#session, ref.slides.id);
        return slides ? { slides } : {};
    }

    /** Where binding place `id` in text is: its text's address, and its range, inside it. */
    text(id: string): { start: TextStoryPointer; end: TextStoryPointer } | undefined {
        const found = this.textPlace(id);
        return found && { ...found.address, start: found.start, end: found.end };
    }

    /**
     * Binding place `id` in text, an option or an otherwise too: its text's
     * address, its range, inside it, and the binding it is, as the model
     * holds it.
     */
    textPlace(id: string): TextPlace | undefined {
        if (!this.#texts) {
            this.#texts = new Map();
            for (const { address, story } of this.#office.texts(this.#session)) {
                for (const [held, { start, end, binding }] of bindingRangesIn(story)) {
                    const inside = (offset: number) => ({ offset, markup: held });
                    this.#texts.set(held, { address, start: inside(start), end: inside(end), binding });
                }
            }
        }
        return this.#texts.get(id);
    }

    /** Where row binding place `id` is: its table's address, and the rows it holds. */
    rows(id: string): { address: object; rows?: { from: number; to: number } | undefined } | undefined {
        if (!this.#rows) {
            this.#rows = new Map();
            for (const { address, table } of this.#office.tables(this.#session)) {
                for (const place of rowPlacesOf(table.rows)) this.#rows.set(place.id, { address, rows: place.rows });
            }
        }
        return this.#rows.get(id);
    }
}

/**
 * What `id` names in `report`: a binding place, or an option or the
 * otherwise of a choice, with its choice. Rejects with a `no_binding`
 * `ToolError` for an id that names neither.
 */
export function namedIn(
    report: Report,
    id: string,
): { place: PlaceEntry; option?: { readonly id: string; readonly binding: Binding } | undefined } {
    for (const entry of report.entries) {
        if (!("place" in entry)) continue;
        const { place } = entry;
        if (refId(place.ref) === id) return { place };
        const option = place.options.find((candidate) => candidate.id === id);
        if (option) return { place, option };
    }
    throw new ToolError("no_binding", `No binding place has the id ${id}: list_bindings gives each one's.`);
}

/**
 * The command running `command`, a binding place's own, where `office`'s
 * document holds binding place `place`: on its text, its table, its slides
 * or its shape. `finder` finds where it is.
 */
export function placeEdit(
    session: WasmSession,
    office: OfficeBindings,
    finder: Finder,
    place: PlaceEntry,
    command: { text?: TextCommand; rows?: TableCommand; slides?: SlideCommand; shape?: ShapeCommand },
): UDocCommand {
    const { ref } = place;
    const id = refId(ref);
    if ("text" in ref && command.text) {
        const found = finder.textPlace(id);
        if (!found) throw new Error(`The text holding binding place ${id} isn't found.`);
        return office.text.textAt(session, found.address as never).edit(command.text);
    }
    if ("rows" in ref && command.rows) {
        const found = finder.rows(id);
        if (!found) throw new Error(`The table holding binding place ${id} isn't found.`);
        return office.table.tableAt(session, found.address as never).edit(command.rows);
    }
    if ("slides" in ref && command.slides) return { presentation: { editSlide: { command: command.slides } } };
    if ("shape" in ref && command.shape && place.slide !== undefined) {
        return { presentation: { editShape: { container: { slide: place.slide }, command: command.shape } } };
    }
    throw new Error(`Binding place ${id} takes no such command.`);
}
