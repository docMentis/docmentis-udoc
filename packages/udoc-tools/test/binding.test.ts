/**
 * Bindings as the reads and the automation tools give them: a binding place
 * in text as `<bind>` markup by its tag, around paragraphs as their
 * `bindings`, around a table's rows by the rows it holds; a tag the agent
 * gives read by the engine's own reader; and data matched with the schema
 * the bindings imply.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { initSync } from "@docmentis/udoc-wasm";
import type { Table, TextBlock, TextSpan, TextStory } from "@docmentis/udoc-wasm";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

import { dataMatched, readTag, rowBindingsOf, tagOf } from "../src/binding.ts";
import { paragraphRead } from "../src/read.ts";
import { bindingRangesIn, blocksOf, readText } from "../src/text.ts";

// The engine's tag reader and writer are free functions: the module, no session.
initSync({ module: readFileSync(new URL(bundledWasmUrl)) });

const regular = (text: string): TextSpan => ({ regular: { properties: { props: [] }, text } }) as TextSpan;
const placeholder: TextSpan = { placeholder: { properties: { props: [] } } };

/** A story of `blocks`. */
function storyOf(...blocks: TextBlock[]): TextStory {
    return { id: "story", blocks } as unknown as TextStory;
}

/** A paragraph of `spans`. */
function paragraphOf(...spans: TextSpan[]): TextBlock {
    return { paragraph: { properties: { props: [] }, spans } } as unknown as TextBlock;
}

/** What each paragraph of `story` reads as, and the block binding places it's in. */
function read(story: TextStory): { bindings?: string[]; text: string }[] {
    return blocksOf(story).map((placed) => {
        const { bindings, text } = paragraphRead(story, placed, (placed.block as { paragraph: never }).paragraph, {});
        return bindings ? { bindings, text } : { text };
    });
}

test("a tag is written and read by the engine's own syntax", () => {
    assert.equal(tagOf({ variable: { path: "client.name" } }), "{{client.name}}");
    assert.equal(tagOf({ variable: { path: "client.title", default: "Client" } }), '{{client.title or "Client"}}');
    assert.equal(tagOf({ repeat: { item: "fund", path: "funds", join: ", " } }), '{{#fund in funds join ", "}}');
    assert.equal(tagOf({ option: { values: ["low"] } }), '{{:when "low"}}');
    assert.deepEqual(readTag(" {{client.name}} "), { binding: { variable: { path: "client.name" } } });
    // Standing alone, an opening tag is unclosed, which isn't the tag's own fault.
    assert.deepEqual(readTag("{{#if fund.closed}}"), { binding: { condition: { not: false, path: "fund.closed" } } });
    assert.deepEqual(readTag('{{:when "low"}}'), { binding: { option: { values: ["low"] } } });
    assert.deepEqual(readTag("{{client.name"), { error: "unclosedTag" });
    assert.deepEqual(readTag("{{/fund}}"), { error: "it's a closing tag, which binds nothing" });
    assert.deepEqual(readTag("{{a}} {{b}}"), { error: "it isn't one tag, `{{` to `}}`" });
    assert.deepEqual(readTag("client.name"), { error: "it isn't one tag, `{{` to `}}`" });
});

test("a binding place in a paragraph reads as markup by its tag, a variable's placeholder as nothing", () => {
    const variable = (id: string, path: string, spans: TextSpan[]): TextSpan =>
        ({ binding: { variable: { binding: { id, binding: { path } }, spans } } }) as TextSpan;
    const story = storyOf(
        // A template's variable holds only its placeholder; an instance's, its value.
        paragraphOf(regular("Dear "), variable("v1", "client.name", [placeholder]), regular(",")),
        paragraphOf(regular("Dear "), variable("v2", "client.name", [regular("Alice")]), regular(",")),
        // Two places side by side stay two, though their tags are the same.
        paragraphOf(variable("v3", "a", [regular("x")]), variable("v4", "a", [regular("y")])),
        paragraphOf({
            binding: {
                condition: {
                    binding: { id: "c1", binding: { not: false, path: "fund.paysDividend" } },
                    spans: [regular("pays "), variable("v5", "fund.dividend", [placeholder])],
                },
            },
        } as TextSpan),
        paragraphOf({
            binding: {
                choice: {
                    binding: { id: "k1", binding: { path: "fund.rating" } },
                    options: [{ binding: { id: "o1", binding: { values: ["low"] } }, spans: [regular("Low")] }],
                    otherwise: { binding: { id: "w1" }, spans: [placeholder] },
                },
            },
        } as TextSpan),
    );
    assert.deepEqual(read(story), [
        { text: "Dear <bind tag='{{client.name}}'/>," },
        { text: "Dear <bind tag='{{client.name}}'>Alice</bind>," },
        { text: "<bind tag='{{a}}'>x</bind><bind tag='{{a}}'>y</bind>" },
        { text: "<bind tag='{{#if fund.paysDividend}}'>pays <bind tag='{{fund.dividend}}'/></bind>" },
        {
            text:
                "<bind tag='{{#choose fund.rating}}'><bind tag='{{:when \"low\"}}'>Low</bind>" +
                "<bind tag='{{:otherwise}}'/></bind>",
        },
    ]);
    // A quote reads a placeholder as nothing, and no markup.
    assert.equal(readText(story).split("\n")[0], "Dear ,");
    // Each binding place by its id, from its first offset to its last's end.
    const ranges = bindingRangesIn(story);
    assert.deepEqual(
        ["v1", "v2", "c1", "v5", "k1", "o1", "w1"].map((id) => [id, ranges.get(id)?.start, ranges.get(id)?.end]),
        [
            ["v1", 5, 6],
            ["v2", 13, 18],
            ["c1", 23, 29],
            ["v5", 28, 29],
            ["k1", 30, 34],
            ["o1", 30, 33],
            ["w1", 33, 34],
        ],
    );
});

test("paragraphs in a block binding place give its tags, outermost first, a choice's option after it", () => {
    const story = storyOf(paragraphOf(regular("Funds")), {
        binding: {
            repeat: {
                binding: { id: "r1", binding: { item: "fund", path: "funds" } },
                blocks: [
                    paragraphOf(regular("Name")),
                    {
                        binding: {
                            choice: {
                                binding: { id: "k1", binding: { path: "fund.rating" } },
                                options: [
                                    {
                                        binding: { id: "o1", binding: { values: ["low", "medium"] } },
                                        blocks: [paragraphOf(regular("Careful"))],
                                    },
                                ],
                                otherwise: { binding: { id: "w1" }, blocks: [paragraphOf(regular("Bold"))] },
                            },
                        },
                    } as TextBlock,
                ],
            },
        },
    } as TextBlock);
    assert.deepEqual(read(story), [
        { text: "Funds" },
        { bindings: ["{{#fund in funds}}"], text: "Name" },
        {
            bindings: ["{{#fund in funds}}", "{{#choose fund.rating}}", '{{:when "low" "medium"}}'],
            text: "Careful",
        },
        { bindings: ["{{#fund in funds}}", "{{#choose fund.rating}}", "{{:otherwise}}"], text: "Bold" },
    ]);
    assert.deepEqual(bindingRangesIn(story).get("r1"), {
        start: 6,
        end: 23,
        level: "block",
        binding: { repeat: { id: "r1", binding: { item: "fund", path: "funds" } } },
    });
});

test("a table's row binding places give the rows each holds, as the table tools number them", () => {
    const row = (id: string) => ({ regular: { id, cells: [] } });
    const rows = [
        row("r0"),
        {
            binding: {
                repeat: {
                    id: "rep",
                    binding: { item: "holding", path: "holdings" },
                    rows: [
                        row("r1"),
                        {
                            binding: {
                                choice: {
                                    id: "k",
                                    binding: { path: "holding.kind" },
                                    options: [{ id: "o", binding: { values: ["pooled"] }, rows: [row("r2")] }],
                                    otherwise: { id: "w", rows: [row("r3")] },
                                },
                            },
                        },
                    ],
                },
            },
        },
        { binding: { condition: { id: "c", binding: { not: true, path: "closed" }, rows: [] } } },
        row("r4"),
    ] as unknown as Table["rows"];
    assert.deepEqual(rowBindingsOf(rows), [
        { tag: "{{#holding in holdings}}", rows: { from: 2, to: 4 } },
        { tag: "{{#choose holding.kind}}", rows: { from: 3, to: 4 } },
        { tag: '{{:when "pooled"}}', rows: { from: 3, to: 3 } },
        { tag: "{{:otherwise}}", rows: { from: 4, to: 4 } },
        // An edit took its rows out: it holds none.
        { tag: "{{#if not closed}}" },
    ]);
});

test("data is matched with the schema: what it lacks, and what no binding needs", () => {
    const text = { text: { values: [] } };
    const schema = {
        object: {
            properties: {
                client: { object: { properties: { name: text, title: text } } },
                funds: { array: { item: { object: { properties: { name: text, closed: "bool" as const } } } } },
            },
        },
    };
    assert.deepEqual(
        dataMatched(schema, {
            client: { name: "Alice", title: null, email: "a@example.com" },
            funds: [
                { name: "Growth", closed: false },
                { name: "Income", fee: 1 },
            ],
            extra: true,
        }),
        { missing: ["client.title", "funds[].closed"], unused: ["client.email", "funds[].fee", "extra"] },
    );
    assert.deepEqual(dataMatched(schema, {}), { missing: ["client", "funds"], unused: [] });
});
