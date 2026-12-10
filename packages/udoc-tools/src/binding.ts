import {
    type Binding,
    type BindingError,
    type BindingSchema,
    type BindingTag,
    type ShapeBinding,
    type SlideBindingRange,
    type TableRow,
    type TextBinding,
    bindingTag,
    bindingTags,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

/**
 * Bindings as the tools give them: each by its tag, as a template's author
 * writes it, `{{client.name}}`, written by the engine's own writer, and a
 * tag the agent gives read by the engine's own reader. A document's binding
 * places are the engine's model; the tools only find where each is.
 */

/** `binding` as its tag, braces and all, as the engine writes it: `{{client.name}}`, `{{:when "low"}}`. */
export function tagOf(binding: Binding): string {
    return bindingTag(binding);
}

/** The binding `binding`, a binding in text, binds, minus its id. */
export function bindingOf(binding: TextBinding): Binding {
    if ("variable" in binding) return { variable: binding.variable.binding };
    if ("repeat" in binding) return { repeat: binding.repeat.binding };
    if ("condition" in binding) return { condition: binding.condition.binding };
    if ("choice" in binding) return { choice: binding.choice.binding };
    if ("option" in binding) return { option: binding.option.binding };
    return { otherwise: {} };
}

/** `binding`, a binding in text, as its tag. */
export function textTagOf(binding: TextBinding): string {
    return tagOf(bindingOf(binding));
}

/** `binding`, a shape's, as its tag. */
export function shapeTagOf(binding: ShapeBinding): string {
    return tagOf(binding);
}

/**
 * The tags in `text`, as making a document a template reads them: each where
 * it is, by codepoint offsets, what it says and what's wrong with it.
 */
export function tagsIn(text: string): BindingTag[] {
    return bindingTags(text);
}

/** What's wrong with a tag as written, rather than where it stands among the others. */
const SYNTAX: ReadonlySet<string> = new Set(["unclosedTag", "unclosedQuote", "empty"]);

/**
 * `given`, a tag an agent gives, read as making a document a template reads
 * one: what it binds; or what's wrong with it as written, as
 * {@link errorSaid} says it, or why it isn't one tag that binds.
 */
export function readTag(given: string): { binding: Binding } | { error: string } {
    const text = given.trim();
    const tags = tagsIn(text);
    const [tag] = tags;
    if (tags.length !== 1 || !tag || tag.text !== text) return { error: "it isn't one tag, `{{` to `}}`" };
    // Standing alone, a pair's tag isn't closed, an option isn't in its choice: what's wrong where it stands.
    if (tag.error !== undefined && (typeof tag.error !== "string" || SYNTAX.has(tag.error))) {
        return { error: errorSaid(tag.error) };
    }
    if (!tag.kind || !("binding" in tag.kind)) {
        return {
            error: tag.kind && "close" in tag.kind ? "it's a closing tag, which binds nothing" : "it binds nothing",
        };
    }
    return { binding: tag.kind.binding };
}

/** `error`, one of the engine's, as a tool says it: its name, `unexpected: …` with what's unexpected. */
export function errorSaid(error: BindingError): string {
    return typeof error === "string" ? error : `unexpected: ${error.unexpected.found || "the tag's end"}`;
}

/** The kind of binding `binding` is: `variable`, `repeat`, `condition`, `choice`, `option` or `otherwise`. */
export function kindOf(binding: Binding): string {
    return Object.keys(binding)[0]!;
}

/** A row binding place of a table, as a read gives it: its tag and the rows it holds. */
export interface RowBindingRead {
    tag: string;
    rows?: { from: number; to: number } | undefined;
}

/** What a table's row binding places are, as a read gives them. */
export const rowBindings = z
    .array(
        z.object({
            tag: z.string().describe("Its tag, as a template's author writes it, such as `{{#holding in holdings}}`."),
            rows: z
                .object({
                    from: z.int().min(1).describe("The first row it holds, counting from 1, as the table tools do."),
                    to: z.int().min(1).describe("The last."),
                })
                .optional()
                .describe("The rows it holds. Absent for none."),
        }),
    )
    .optional()
    .describe(
        "The binding places around its rows, in a template or an instance, outermost first, each in the order it " +
            "starts: a repeat, a condition, or a choice, each of its options after it. Absent for none.",
    );

/**
 * The row binding places of a table whose rows are `rows`, in the order
 * each starts, outermost first, a choice's options after it: each with its
 * tag and the rows it holds, as the table tools number them.
 */
export function rowBindingsOf(rows: readonly TableRow[]): RowBindingRead[] {
    return rowPlacesOf(rows).map(({ tag, rows: held }) => (held ? { tag, rows: held } : { tag }));
}

/** A row binding place, or a choice's option or otherwise, by its id, its tag and the rows it holds. */
export interface RowPlace extends RowBindingRead {
    readonly id: string;
}

/**
 * The row binding places of a table whose rows are `rows`, as
 * {@link rowBindingsOf} gives them, each with its id: a choice's options'
 * and otherwise's too.
 */
export function rowPlacesOf(rows: readonly TableRow[]): RowPlace[] {
    const read: RowPlace[] = [];
    let count = 0;
    // Each binding place, where it starts, then what it holds; the rows it holds once they're counted.
    const held = (id: string, binding: Binding, inner: () => void) => {
        const place: RowPlace = { id, tag: tagOf(binding) };
        read.push(place);
        const from = count + 1;
        inner();
        if (count >= from) place.rows = { from, to: count };
    };
    const walk = (list: readonly TableRow[]) => {
        for (const row of list) {
            if ("regular" in row) count++;
            else if ("control" in row) walk(row.control.rows ?? []);
            else if ("customXml" in row) walk(row.customXml.rows ?? []);
            else {
                const { binding } = row;
                if ("repeat" in binding) {
                    const { id, binding: repeat, rows: inner = [] } = binding.repeat;
                    held(id, { repeat }, () => walk(inner));
                } else if ("condition" in binding) {
                    const { id, binding: condition, rows: inner = [] } = binding.condition;
                    held(id, { condition }, () => walk(inner));
                } else {
                    const { id, binding: choice, options = [], otherwise } = binding.choice;
                    held(id, { choice }, () => {
                        for (const option of options) {
                            held(option.id, { option: option.binding }, () => walk(option.rows ?? []));
                        }
                        if (otherwise) held(otherwise.id, { otherwise: {} }, () => walk(otherwise.rows ?? []));
                    });
                }
            }
        }
    };
    walk(rows);
    return read;
}

/**
 * The tags of the slide binding places the slide at `index` in the slide
 * order is in, of `ranges`, a deck's, outermost first, and of a choice's, the
 * option or otherwise it's in after it.
 */
export function slideBindingsOf(ranges: readonly SlideBindingRange[], index: number): string[] {
    const within = (slides: { start: number; end: number }) => slides.start <= index && index < slides.end;
    return ranges
        .filter(({ slides }) => within(slides))
        .sort((a, b) => a.depth - b.depth)
        .flatMap(({ binding, options, otherwise }) => {
            const option = options.find(({ slides }) => within(slides));
            const part = option
                ? [tagOf({ option: option.binding })]
                : otherwise && within(otherwise.slides)
                  ? [tagOf({ otherwise: {} })]
                  : [];
            return [tagOf(binding), ...part];
        });
}

/**
 * How `data` matches `schema`, a document's, both from the data's root:
 * `missing`, each path the schema has and the data lacks, or holds `null`
 * at, an array's item's path written `[]` after the array's, once however
 * many items lack it; and `unused`, each path the data holds and the schema
 * hasn't, alike.
 */
export function dataMatched(schema: BindingSchema, data: unknown): { missing: string[]; unused: string[] } {
    const missing = new Set<string>();
    const unused = new Set<string>();
    const named = (path: string, name: string) => (path ? `${path}.${name}` : name);
    const match = (wanted: BindingSchema, value: unknown, path: string) => {
        if (value === undefined || value === null) {
            missing.add(path);
            return;
        }
        if (typeof wanted !== "object" || "text" in wanted) return;
        if ("array" in wanted) {
            const { item } = wanted.array;
            if (Array.isArray(value) && item) for (const each of value) match(item, each, `${path}[]`);
            return;
        }
        if (typeof value !== "object" || Array.isArray(value)) return;
        const { properties } = wanted.object;
        const held = value as Record<string, unknown>;
        for (const [name, inner] of Object.entries(properties)) match(inner, held[name], named(path, name));
        for (const name of Object.keys(held)) if (!(name in properties)) unused.add(named(path, name));
    };
    match(schema, data, "");
    return { missing: [...missing], unused: [...unused] };
}
