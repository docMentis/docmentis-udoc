/**
 * The guides a host offers a model with the tools: which a document gets, and
 * what each says, naming only tools and guides there are.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocType } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { GUIDES, listGuides, readGuide } from "../src/guide.ts";
import { listTools } from "../src/list.ts";

const DOC_TYPES: UDocType[] = ["presentation", "wordprocessing", "spreadsheet", "portable", "image"];

/** The names of the guides listed for a document of `docType`. */
function guidesFor(docType: UDocType, readOnly = false): string[] {
    return listGuides(docType, { readOnly }).map((guide) => guide.name);
}

test("a document's guides are those for its doc type", () => {
    assert.deepEqual(guidesFor("presentation"), [
        "slide-design",
        "building-slides",
        "animations",
        "comments",
        "templates",
    ]);
    assert.deepEqual(guidesFor("wordprocessing"), ["word-styles", "comments", "templates"]);
    assert.deepEqual(guidesFor("spreadsheet"), ["comments"]);
    assert.deepEqual(guidesFor("portable"), []);
    assert.deepEqual(guidesFor("image"), []);
});

test("an agent whose tools only read is offered no guide to editing", () => {
    for (const docType of DOC_TYPES) assert.deepEqual(guidesFor(docType, true), []);
});

test("a guide is listed by its name and when to read it, and read whole by its name", () => {
    const [guide] = listGuides("presentation");
    assert.deepEqual(Object.keys(guide!), ["name", "description"]);
    assert.match(readGuide(guide!.name), /^# Slide design\n\n/u);
});

test("each guide's name is lowercase words joined by -, its own", () => {
    const names = GUIDES.map((guide) => guide.name);
    for (const name of names) assert.match(name, /^[a-z]+(?:-[a-z]+)*$/u);
    assert.equal(new Set(names).size, names.length);
});

test("a guide names only tools its documents have, and guides there are", () => {
    for (const docType of DOC_TYPES) {
        const tools = new Set(listTools(docType).map((tool) => tool.name));
        const guides = new Set(guidesFor(docType));
        for (const name of guides) {
            const text = readGuide(name);
            for (const tool of text.match(/\b[a-z]+(?:_[a-z]+)+\b/gu) ?? []) {
                assert.ok(tools.has(tool), `${name} names ${tool}, which a ${docType} hasn't`);
            }
            for (const [, other] of text.matchAll(/the ([a-z]+(?:-[a-z]+)+) guide/gu)) {
                assert.ok(guides.has(other!), `${name} names the ${other} guide, which a ${docType} hasn't`);
            }
        }
    }
});

test("a name no guide has is an error that says which there are", () => {
    assert.throws(
        () => readGuide("slide_design"),
        (error: unknown) =>
            error instanceof UDocError &&
            error.code === "notFound" &&
            error.message.includes("`slide_design`") &&
            error.message.includes("`slide-design`"),
    );
});
