/**
 * `get_structure` in a Word document: its page count, laid out whole once its
 * fonts are in; its sections' pages and the headers and footers they name, by
 * id; its headings as a tree, each with its page and its part; how many tables, drawings,
 * comments and tracked changes it holds, its body walked for the tables and
 * drawings; whether it's a template; and, live, the structure of the demo's
 * sample document, and of it made a template.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type {
    Automation,
    Comment,
    SectionProperties,
    ShapeNode,
    TextBlock,
    TextSpan,
    WasmSession,
    WordprocessingOutlineItem,
} from "@docmentis/udoc-wasm";

import type * as z from "zod";

import { callTool } from "../../../src/call.ts";
import type { ToolContext } from "../../../src/tool.ts";
import type { wordprocessingGetStructure } from "../../../src/tools/wordprocessing/get-structure.ts";
import type { Versioned } from "../../../src/version.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

type Structure = z.output<typeof wordprocessingGetStructure.output> & Versioned;

/** What a stand-in Word document holds. */
interface StandInDocument {
    /** Each section's properties, in order. */
    sections?: Partial<SectionProperties>[];
    /** The body's blocks, a paragraph whose mark holds a section ending one: none for an empty one. */
    body?: TextBlock[];
    evenAndOddHeaders?: boolean;
    outline?: WordprocessingOutlineItem[];
    /** The page each paragraph starts on, from 0, by its place in the reading order: none for hidden. */
    paragraphPages?: Record<number, number>;
    comments?: Pick<Comment, "id" | "replyTo">[];
    revisions?: number;
    automation?: Automation;
    pages?: number;
}

/**
 * A stand-in session on a Word document of `document`, and the planes and
 * scopes its pages were laid out on, in turn. It shows on plane `shown`.
 */
function wordSession(document: StandInDocument = {}, shown = 0): { session: WasmSession; laid: unknown[] } {
    const sections = document.sections ?? [];
    const laid: unknown[] = [];
    const wordprocessing = {
        model: {
            root: {
                body: () => ({ id: "body", blocks: document.body ?? [] }),
                sectionCount: () => sections.length,
                section: (index: number) => ({
                    properties: () => sections[index] && section(sections[index]),
                }),
            },
            settings: { evenAndOddHeaders: () => document.evenAndOddHeaders ?? false },
            automation: { dump: () => document.automation },
            comments: { dump: () => document.comments && { id: "comments", comments: document.comments } },
        },
        layout: {
            plane: (plane: number) => ({
                update: (scope: unknown) => laid.push([plane, scope]),
                pageCount: () => document.pages ?? 1,
            }),
        },
        outline: () => ({ items: document.outline ?? [] }),
        paragraphPage: (plane: number, paragraph: number) => {
            assert.equal(plane, shown, "the headings' pages are those shown");
            return document.paragraphPages?.[paragraph];
        },
        revisions: () => Array.from({ length: document.revisions ?? 0 }, (_, index) => ({ index })),
    };
    const session = {
        docType: () => "wordprocessing",
        frontier: () => VERSION,
        currentPlane: () => shown,
        fontStandIns: () => [],
        wordprocessing,
    } as unknown as WasmSession;
    return { session, laid };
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

/** An outline item: a heading, paragraph `paragraph` of the reading order, with `children` under it. */
const item = (title: string, paragraph: number, children: WordprocessingOutlineItem[] = []) => ({
    title,
    paragraph,
    children,
});

/** A paragraph holding `spans`. */
const paragraph = (...spans: TextSpan[]): TextBlock => ({ paragraph: { spans } }) as unknown as TextBlock;

/** A drawing whose shape tree's root is `root`. */
const drawing = (root: ShapeNode): TextSpan => ({ drawing: { tree: { root } } }) as unknown as TextSpan;

/** A table of one row whose cells hold `cells`. */
const table = (...cells: TextBlock[][]): TextBlock =>
    ({
        table: {
            table: {
                columns: cells.map((_, index) => ({ id: `c${index}` })),
                rows: [
                    {
                        regular: {
                            cells: cells.map((blocks) => ({ regular: { body: { content: { story: { blocks } } } } })),
                        },
                    },
                ],
            },
        },
    }) as unknown as TextBlock;

/** A paragraph saying `text`. */
const saying = (text: string): TextBlock => paragraph({ regular: { text } } as TextSpan);

/** A paragraph saying `text` whose mark ends a section. */
const ending = (text: string): TextBlock =>
    ({ paragraph: { end: { mark: { section: {} } }, spans: [{ regular: { text } }] } }) as unknown as TextBlock;

async function structureOf(session: WasmSession, context: ToolContext = {}): Promise<Structure> {
    return (await callTool(session, "get_structure", {}, context)) as Structure;
}

test("each section with its part of the body, how it starts, its pages, and the headers and footers it names by id", async () => {
    // The first section ends past "In a" and its mark, at 5.
    const { session } = wordSession({
        body: [ending("In a"), saying("In b")],
        sections: [
            {
                pageSize: { width: 612, height: 792 },
                pageMargins: { top: 72, right: 54, bottom: 72, left: 54, header: 36, footer: 36 },
                headers: [
                    { kind: "default", id: "h1" },
                    { kind: "first", id: "h2" },
                ],
                footers: [{ kind: "default", id: "f1" }],
                titlePage: true,
            },
            // The second names an even header alone: its default header and footer are the first's, linked to it.
            {
                start: "continuous",
                columns: { count: 2, spacing: 36, equalWidth: true, columns: [], separator: false },
                headers: [{ kind: "even", id: "h3" }],
            },
        ],
        evenAndOddHeaders: true,
        pages: 4,
    });
    const { pages, differentOddAndEvenPages, sections } = await structureOf(session);
    assert.equal(pages, 4);
    assert.equal(differentOddAndEvenPages, true);
    assert.deepEqual(sections, [
        {
            n: 1,
            part: { at: [{ body: true }], start: { offset: 0 }, end: { offset: 5 } },
            start: "nextPage",
            page: { width: 612, height: 792 },
            margins: { top: 72, right: 54, bottom: 72, left: 54 },
            differentFirstPage: true,
            headers: { default: "h1", first: "h2" },
            footers: { default: "f1" },
        },
        {
            n: 2,
            part: { at: [{ body: true }], start: { offset: 5 } },
            start: "continuous",
            columns: 2,
            headers: { even: "h3" },
        },
    ]);
});

test("the headings as a tree, as the outline has them, each with the page it starts on", async () => {
    const { session } = wordSession({
        outline: [
            item("1 Scope", 0, [item("1.1 Goals", 2)]),
            // A heading on no page is hidden.
            item("2 Plan", 5, [item("2.1.1 Risks", 7), item("2.2 Budget", 9)]),
        ],
        paragraphPages: { 0: 0, 2: 0, 5: 1, 7: 1 },
    });
    assert.deepEqual((await structureOf(session)).headings, [
        { title: "1 Scope", page: 1, headings: [{ title: "1.1 Goals", page: 1 }] },
        {
            title: "2 Plan",
            page: 2,
            headings: [{ title: "2.1.1 Risks", page: 2 }, { title: "2.2 Budget" }],
        },
    ]);
});

test("a heading's part runs to the next heading as high or higher, across sections, from a cell's table", async () => {
    // `1 Scope` runs from 0 to 7 and `text` from 8 to 12, the table is at 13, and `end`, ending the first
    // section, from 14 to 17; `2 Plan` is at 18, in the second.
    const { session } = wordSession({
        sections: [{}, {}],
        body: [
            saying("1 Scope"),
            saying("text"),
            table([saying("1.1 In a cell")]),
            ending("end"),
            saying("2 Plan"),
            saying("x"),
        ],
        outline: [item("1 Scope", 0, [item("1.1 In a cell", 2)]), item("2 Plan", 4), item("Gone", 9)],
    });
    assert.deepEqual((await structureOf(session)).headings, [
        {
            title: "1 Scope",
            part: { at: [{ body: true }], start: { offset: 0 }, end: { offset: 18 } },
            headings: [
                {
                    title: "1.1 In a cell",
                    part: { at: [{ body: true }], start: { offset: 13 }, end: { offset: 18 } },
                },
            ],
        },
        // The next heading's paragraph isn't found, so its part runs to the end.
        { title: "2 Plan", part: { at: [{ body: true }], start: { offset: 18 } } },
        { title: "Gone" },
    ]);
});

test("how many tables, drawings, comment threads and tracked changes it holds, in its tables' cells too", async () => {
    const picture = drawing({ picture: { nonVisual: {} } } as ShapeNode);
    const chart = drawing({ graphicFrame: { graphic: { chart: "c1" } } } as unknown as ShapeNode);
    const diagram = drawing({ graphicFrame: { graphic: { diagram: {} } } } as unknown as ShapeNode);
    const shape = drawing({ shape: {} } as ShapeNode);
    const { session } = wordSession({
        sections: [{}],
        body: [
            paragraph(picture, shape),
            // A table nested in a cell counts, and so do the drawings in its cells.
            table([paragraph(chart)], [table([paragraph(picture)])]),
            paragraph(diagram),
            // A drawing a tracked change deletes isn't counted.
            paragraph({ revision: { revision: { deletion: {} }, spans: [picture] } } as unknown as TextSpan),
            { control: { control: { id: "cc1" }, blocks: [table([])] } } as unknown as TextBlock,
        ],
        comments: [{ id: "c1" }, { id: "c2", replyTo: "c1" }, { id: "c3" }],
        revisions: 4,
    });
    assert.deepEqual((await structureOf(session)).counts, {
        tables: 3,
        pictures: 2,
        charts: 1,
        shapes: 2,
        comments: 2,
        revisions: 4,
    });
});

test("it's laid out whole, and again as each font it asks for arrives, before it answers", async () => {
    const { session, laid } = wordSession();
    let orders = 2;
    const settle = async () => orders-- > 0;
    assert.deepEqual(await callTool(session, "get_structure", {}, { settle }), {
        pages: 1,
        sections: [],
        headings: [],
        counts: { tables: 0, pictures: 0, charts: 0, shapes: 0, comments: 0, revisions: 0 },
        version: VERSION,
    });
    // Print Layout's pages, laid out whole each time.
    const whole = [0, { pages: { start: 0, limit: 0xffff_ffff } }];
    assert.deepEqual(laid, [whole, whole, whole]);
});

test("in Pageless view its pages are that view's", async () => {
    const { session, laid } = wordSession({ outline: [{ title: "Intro", paragraph: 0, children: [] }] }, 1);
    assert.equal((await structureOf(session)).pages, 1);
    assert.deepEqual(laid, [[1, { pages: { start: 0, limit: 0xffff_ffff } }]]);
});

test("a Word template says so, with its id and whether it holds sample data", async () => {
    const as = async (automation: Automation) => (await structureOf(wordSession({ automation }).session)).automation;
    assert.deepEqual(await as({ id: "automation", role: { template: { id: "t", sampleData: { client: "Acme" } } } }), {
        role: "template",
        template: "t",
        data: true,
    });
    assert.deepEqual(await as({ id: "automation", role: { instance: { template: "t" } } }), {
        role: "instance",
        template: "t",
    });
});

test("live: the sample document's pages, sections and headings, and it made a template", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const structure = await structureOf(session);
        assert.deepEqual(structure.sections, [
            {
                n: 1,
                part: { at: [{ body: true }], start: { offset: 0 } },
                start: "nextPage",
                page: { width: 612, height: 792 },
                margins: { top: 70.85, right: 70.85, bottom: 56.7, left: 70.85 },
            },
        ]);
        assert.ok(structure.pages > 1, `${structure.pages} pages`);
        assert.ok(structure.headings.length > 0);
        // Each heading starts on a page of the document, none before the heading above it.
        const all = (headings: typeof structure.headings): typeof structure.headings =>
            headings.flatMap((heading) => [heading, ...all(heading.headings ?? [])]);
        let last = 1;
        for (const { title, page } of all(structure.headings)) {
            assert.ok(page !== undefined && page >= last && page <= structure.pages, `${title}: page ${page}`);
            last = page;
        }
        assert.equal(structure.version, session.frontier());
        session.execute({ wordprocessing: { editAutomation: { command: "makeTemplate" } } });
        assert.equal((await structureOf(session)).automation?.role, "template");
    });
});
