/**
 * `get_structure` in a Word document, a workbook, a PDF and an image, each
 * from its model's root alone, with a Word document's automation part: the
 * stand-in sessions hold nothing else, so reading any other part, or a Word
 * section's text, fails the call. A Word document's sections with their
 * pages, and whether it's a template; a workbook's sheets and the names it
 * defines; a PDF's page count and what else it holds; an image's pages; and,
 * live, the structure of each of the demo's samples. A presentation's has its
 * own test.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Automation, SectionProperties, WasmSession } from "@docmentis/udoc-wasm";

import type * as z from "zod";

import { callTool } from "../../src/call.ts";
import type { wordprocessingGetStructure } from "../../src/tools/wordprocessing/get-structure.ts";
import { live, withSample } from "../live.ts";
import { VERSION } from "../model.ts";

/**
 * A stand-in session on a document of `docType` whose model holds `root` and
 * nothing else; a Word document's its automation part too, holding
 * `automation`.
 */
function rootOnly(docType: string, root: object, automation?: Automation): WasmSession {
    const model = { root, ...(docType === "wordprocessing" ? { automation: { dump: () => automation } } : {}) };
    return { docType: () => docType, frontier: () => VERSION, [docType]: { model } } as unknown as WasmSession;
}

/** A Word document's section properties: those given, the rest as a `w:sectPr` without them reads. */
function section(properties: Partial<SectionProperties>): SectionProperties {
    return {
        start: "nextPage",
        pageSize: null,
        pageMargins: null,
        headers: [],
        footers: [],
        titlePage: false,
        columns: null,
        ...properties,
    } as SectionProperties;
}

test("a Word document's sections, each with how it starts and its pages, none of its text read", async () => {
    const sections: Record<string, SectionProperties> = {
        a: section({
            pageSize: { width: 612, height: 792 },
            pageMargins: { top: 72, right: 54, bottom: 72, left: 54, header: 36, footer: 36 },
            // A first page's header shows only where the section gives its first page its own.
            headers: [
                { kind: "first", id: "h1" },
                { kind: "default", id: "h2" },
            ],
            footers: [{ kind: "default", id: "f1" }],
        }),
        b: section({
            start: "continuous",
            titlePage: true,
            headers: [{ kind: "first", id: "h3" }],
            columns: { count: 2, spacing: 36, equalWidth: true, columns: [], separator: false },
        }),
    };
    const session = rootOnly("wordprocessing", {
        sectionIds: () => Object.keys(sections),
        section: (id: string) => ({
            properties: () => sections[id],
            story: () => {
                throw new Error("a section's text was read");
            },
        }),
    });
    assert.deepEqual(await callTool(session, "get_structure", {}), {
        sections: [
            {
                n: 1,
                section: "a",
                start: "nextPage",
                page: { width: 612, height: 792 },
                margins: { top: 72, right: 54, bottom: 72, left: 54 },
                headers: ["default"],
                footers: ["default"],
            },
            { n: 2, section: "b", start: "continuous", columns: 2, headers: ["first"] },
        ],
        version: VERSION,
    });
});

test("a Word template says so, with its id and whether it holds sample data", async () => {
    const root = { sectionIds: () => [] };
    const template = rootOnly("wordprocessing", root, {
        id: "automation",
        role: { template: { id: "t", sampleData: { client: "Acme" } } },
    });
    assert.deepEqual(await callTool(template, "get_structure", {}), {
        automation: { role: "template", template: "t", data: true },
        sections: [],
        version: VERSION,
    });
    const instance = rootOnly("wordprocessing", root, { id: "automation", role: { instance: { template: "t" } } });
    assert.deepEqual(await callTool(instance, "get_structure", {}), {
        automation: { role: "instance", template: "t" },
        sections: [],
        version: VERSION,
    });
});

test("a workbook's sheets in tab order, hidden ones said, and the names it defines as the Name Manager lists them", async () => {
    const session = rootOnly("spreadsheet", {
        sheetList: () => ({
            sheets: [
                { id: "a", name: "Data", state: "visible" },
                { id: "b", name: "Calc", state: "hidden" },
                { id: "c", name: "Macros", state: "veryHidden" },
            ],
        }),
        definedNames: () => [
            { name: "Total", sheet: null, formula: { text: "Data!$B$10" }, hidden: false },
            { name: "_xlnm.Print_Area", sheet: "a", formula: { text: "Data!$A$1:$F$20" }, hidden: false },
            { name: "_xlnm._FilterDatabase", sheet: "a", formula: { text: "Data!$A$1:$F$20" }, hidden: true },
        ],
    });
    assert.deepEqual(await callTool(session, "get_structure", {}), {
        sheets: [
            { n: 1, name: "Data" },
            { n: 2, name: "Calc", hidden: true },
            { n: 3, name: "Macros", hidden: true },
        ],
        names: [
            { name: "Total", formula: "Data!$B$10" },
            { name: "Print_Area", sheet: "Data", formula: "Data!$A$1:$F$20" },
        ],
        version: VERSION,
    });
    const plain = rootOnly("spreadsheet", {
        sheetList: () => ({ sheets: [{ id: "a", name: "Sheet1", state: "visible" }] }),
        definedNames: () => [],
    });
    assert.deepEqual(await callTool(plain, "get_structure", {}), {
        sheets: [{ n: 1, name: "Sheet1" }],
        version: VERSION,
    });
});

test("a PDF's page count, and its bookmarks, form, layers and tags where it has them", async () => {
    const pdf = (catalog: object) =>
        rootOnly("portable", {
            pageIds: () => ["p1", "p2", "p3"],
            dump: () => ({
                outline: null,
                acroForm: null,
                optionalContentProperties: null,
                markInfo: null,
                ...catalog,
            }),
        });
    assert.deepEqual(await callTool(pdf({}), "get_structure", {}), { pages: 3, version: VERSION });
    const full = pdf({
        outline: "o",
        acroForm: "f",
        optionalContentProperties: "l",
        markInfo: { marked: true, userProperties: false, suspects: false },
    });
    assert.deepEqual(await callTool(full, "get_structure", {}), {
        pages: 3,
        bookmarks: true,
        form: true,
        layers: true,
        tagged: true,
        version: VERSION,
    });
    // Marked as not following tagged PDF's conventions.
    const untagged = pdf({ markInfo: { marked: false, userProperties: false, suspects: false } });
    assert.deepEqual(await callTool(untagged, "get_structure", {}), { pages: 3, version: VERSION });
});

test("an image's pages, each with its size in pixels", async () => {
    const pages = [
        { id: "a", width: 1200, height: 800 },
        { id: "b", width: 640, height: 480 },
    ];
    const session = rootOnly("image", { pageInfoByIndex: (index: number) => pages[index] });
    assert.deepEqual(await callTool(session, "get_structure", {}), {
        pages: [
            { n: 1, width: 1200, height: 800 },
            { n: 2, width: 640, height: 480 },
        ],
        version: VERSION,
    });
});

test("live: the structure of each of the demo's samples", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const ids = session.wordprocessing.model.root.sectionIds();
        assert.deepEqual(await callTool(session, "get_structure", {}), {
            sections: [
                {
                    n: 1,
                    section: ids[0],
                    start: "nextPage",
                    page: { width: 612, height: 792 },
                    margins: { top: 70.85, right: 70.85, bottom: 56.7, left: 70.85 },
                },
            ],
            version: session.frontier(),
        });
        session.execute({ wordprocessing: { automation: { command: "makeTemplate" } } });
        const made = await callTool(session, "get_structure", {});
        const { automation } = made as z.output<typeof wordprocessingGetStructure.output>;
        assert.equal(automation?.role, "template");
    });
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        assert.deepEqual(await callTool(session, "get_structure", {}), {
            sheets: [{ n: 1, name: "6-Month Schedule" }],
            names: [{ name: "Print_Titles", sheet: "6-Month Schedule", formula: "'6-Month Schedule'!$A:$B" }],
            version: session.frontier(),
        });
    });
    await withSample("pdf/nasa-hubble-focus-black-holes-ebook.pdf", async (session) => {
        assert.deepEqual(await callTool(session, "get_structure", {}), {
            pages: 51,
            bookmarks: true,
            tagged: true,
            version: session.frontier(),
        });
    });
    await withSample("image/pillars-of-creation.png", async (session) => {
        assert.deepEqual(await callTool(session, "get_structure", {}), {
            pages: [{ n: 1, width: 1155, height: 2000 }],
            version: session.frontier(),
        });
    });
});
