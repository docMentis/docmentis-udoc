/**
 * The briefing a host gives a model with the tools: one for each doc type,
 * naming only the tools the model is given with it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocType } from "@docmentis/udoc-wasm";

import { agentBriefing } from "../src/briefing.ts";
import { listTools } from "../src/list.ts";

const DOC_TYPES: UDocType[] = ["presentation", "wordprocessing", "spreadsheet", "portable", "image"];

/** The tool names `text` mentions: lowercase words joined by `_`. */
function toolsNamed(text: string): string[] {
    return [...new Set(text.match(/\b[a-z]+(?:_[a-z]+)+\b/gu) ?? [])];
}

test("a briefing names only the tools listed with it, editing or reading", () => {
    for (const docType of DOC_TYPES) {
        for (const readOnly of [false, true]) {
            const listed = new Set(listTools(docType, { readOnly }).map((tool) => tool.name));
            const named = toolsNamed(agentBriefing(docType, { readOnly }));
            assert.ok(named.length > 0, `${docType} names no tool`);
            for (const name of named) {
                assert.ok(listed.has(name), `${docType}${readOnly ? ", reading," : ""} names ${name}, not listed`);
            }
        }
    }
});

test("a briefing says it's docMentis, then what the document is", () => {
    const briefing = agentBriefing("presentation");
    assert.match(briefing, /^# Working in docMentis\n\n/u);
    assert.match(briefing, /isn't Microsoft Office/u);
    assert.match(briefing, /\n\n## The presentation\n\n/u);
    assert.match(agentBriefing("wordprocessing"), /\n\n## The document\n\n/u);
    assert.match(agentBriefing("spreadsheet"), /\n\n## The workbook\n\n/u);
});

test("every briefing says the document is live: loading, laid out and edited as the agent works", () => {
    for (const docType of DOC_TYPES) {
        for (const readOnly of [false, true]) {
            const briefing = agentBriefing(docType, { readOnly });
            assert.match(briefing, /^# Working in docMentis\n\n[^\n]+\n\nThis is a live viewer and editor/u);
            assert.match(briefing, /in one of two modes, and only these two:\n\n- \*\*Shared mode\.\*\* /u);
            assert.match(briefing, /\n- \*\*Dedicated mode\.\*\* You have a viewer or editor of your own/u);
            assert.match(briefing, /\n\nIn both modes, these always hold:\n\n1\. /u);
            assert.match(briefing, /\n1\. The document's parts load lazily/u);
            assert.match(briefing, /\n2\. Its layout is updated on demand/u);
            assert.match(briefing, /\n3\. If other collaborators are on the same document/u);
        }
    }
});

test("an agent whose tools only read is told it can't change the document", () => {
    const editing = agentBriefing("presentation");
    const reading = agentBriefing("presentation", { readOnly: true });
    assert.match(editing, /how you see the document and change it/u);
    assert.doesNotMatch(editing, /they only read it/u);
    assert.match(reading, /they only read it: you can't change it/u);
    assert.doesNotMatch(reading, /`quote`/u);
    // A PDF's and an image's tools edit them too, and a PDF's text is reached by a quote on a page, not `at`.
    for (const docType of ["portable", "image"] as const) {
        assert.match(agentBriefing(docType), /how you see the document and change it/u);
        assert.match(agentBriefing(docType, { readOnly: true }), /they only read it/u);
    }
    assert.doesNotMatch(agentBriefing("portable"), /takes `at`/u);
});

test("an agent whose host opens and saves documents isn't told it can't", () => {
    for (const docType of DOC_TYPES) {
        assert.match(agentBriefing(docType), /can't open another document, or save, download, print or share/u);
        const briefing = agentBriefing(docType, { files: true });
        assert.doesNotMatch(briefing, /can't open another document/u);
        assert.match(briefing, /can't print or share this document/u);
    }
});
