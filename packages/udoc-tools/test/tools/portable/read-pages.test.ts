/**
 * `read_pages` in a PDF: each page's text, or that it has none; its links,
 * each with the page or the address it goes to; its annotations as they show,
 * with who made each and what it says, a reply under the one it answers, and
 * neither a popup, a form's widget nor one hidden among them; each box on the
 * page as it shows, turned as it's turned; stopping short at its size limit,
 * saying where to go on; and, live, the demo's and the corpus' PDFs.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Annotation, Destination, FileSpecification, Page, Rect, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { boxOn } from "../../../src/tools/portable/pages.ts";
import { live, withSample } from "../../live.ts";
import { VERSION } from "../../model.ts";

/** A page of a stand-in PDF: its text, its media box's size and rotation, its annotations. */
interface StandInPage {
    text: string;
    size?: [number, number];
    rotation?: Page["rotation"];
    annotations?: Partial<Annotation>[];
}

/** A stand-in session on a PDF of `pages`, by id, with `named` destinations and `elements`, each by its page. */
function pdfSession(
    pages: Record<string, StandInPage>,
    named: Record<string, object> = {},
    elements: Record<string, string> = {},
): WasmSession {
    const ids = Object.keys(pages);
    const annotationsOf = (id: string): Annotation[] =>
        (pages[id]!.annotations ?? []).map((annotation, index) => ({
            id: `${id}-a${index}`,
            rect: { x0: 0, y0: 0, x1: 10, y1: 10 },
            contents: null,
            flags: { hidden: false, invisible: false, noView: false },
            kind: "trapNet",
            ...annotation,
        })) as Annotation[];
    const portable = {
        resolveDestination: (to: Destination) => {
            if ("named" in to) return named[to.named];
            const page = "structure" in to ? elements[to.structure.element] : to.explicit.page;
            return page !== undefined && ids.includes(page) ? explicit(page) : undefined;
        },
        pageText: (index: number) => (index < ids.length ? pages[ids[index]!]!.text : undefined),
        model: {
            root: {
                pageIds: () => ids,
                pageIndexById: (id: string) => (ids.includes(id) ? ids.indexOf(id) : undefined),
            },
            page: (id: string) => ({
                dump: () => {
                    const { size: [width, height] = [612, 792], rotation = "none" } = pages[id]!;
                    return { id, mediaBox: { x0: 0, y0: 0, x1: width, y1: height }, rotation };
                },
                annotations: { dump: () => ({ annotations: annotationsOf(id).map(({ id }) => id) }) },
                annotation: (annotationId: string) => ({
                    dump: () => annotationsOf(id).find(({ id }) => id === annotationId),
                }),
            }),
        },
    };
    return { docType: () => "portable", frontier: () => VERSION, portable } as unknown as WasmSession;
}

const rect = (x0: number, y0: number, x1: number, y1: number): Rect => ({ x0, y0, x1, y1 });

/** A link annotation at `at` going `to` by its action or its destination. */
const link = (at: Rect, to: { action?: object; destination?: object }): Partial<Annotation> => ({
    rect: at,
    kind: { link: { action: to.action ?? null, destination: to.destination ?? null } } as Annotation["kind"],
});

/** A markup annotation of `kind`, by `author`, saying `contents`, in reply to `inReplyTo`. */
const markup = (
    kind: string,
    { author = null, contents = null, inReplyTo = null, ...rest }: Record<string, unknown> = {},
): Partial<Annotation> => ({
    contents: contents as string | null,
    kind: { [kind]: { markup: { author, inReplyTo } } } as Annotation["kind"],
    ...rest,
});

/** A file named alone. */
const fileSpecification = (file: string): FileSpecification => ({
    file,
    unicodeFile: null,
    fileSystem: null,
    embedded: null,
    related: [],
    description: null,
    relationship: null,
    fileId: null,
    volatile: false,
});

const explicit = (page: string) => ({ explicit: { page, view: "fit" } });

/** A place at the structure element `element`. */
const heading = (element: string) => ({ structure: { element, view: "fit" } });

/** A go-to action to `structureDestination`, else `destination`. */
const goTo = (structureDestination: object, destination: object | null) => ({
    kind: { goTo: { destination, structureDestination } },
    next: [],
});

test("a page's text, or that it has none, its links with where they go, and its annotations with what they say", async () => {
    const session = pdfSession(
        {
            p1: {
                text: "Contents\nIntroduction 2",
                annotations: [
                    link(rect(72, 100, 300, 114), { destination: explicit("p2") }),
                    link(rect(72, 120, 300, 134), {
                        action: { kind: { goTo: { destination: { named: "intro" } } }, next: [] },
                    }),
                    link(rect(72, 140, 300, 154), {
                        action: { kind: { uri: { uri: "https://example.com", isMap: false } }, next: [] },
                    }),
                    link(rect(72, 160, 300, 174), {
                        action: {
                            kind: {
                                goToR: { file: fileSpecification("other.pdf"), destination: null, newWindow: null },
                            },
                            next: [],
                        },
                    }),
                    // Neither a page, an address nor a file: its box alone.
                    link(rect(72, 180, 300, 194), {
                        action: { kind: { javaScript: { script: "print()" } }, next: [] },
                    }),
                    link(rect(72, 200, 300, 214), { destination: explicit("gone") }),
                    // A heading, one the document no longer has beside a page, and one alone.
                    link(rect(72, 220, 300, 234), { destination: heading("h1") }),
                    link(rect(72, 240, 300, 254), { action: goTo(heading("h1").structure, explicit("p1")) }),
                    link(rect(72, 260, 300, 274), { action: goTo(heading("deleted").structure, explicit("p1")) }),
                    link(rect(72, 280, 300, 294), { action: goTo(heading("deleted").structure, null) }),
                    markup("text", {
                        id: "note",
                        author: " Ann ",
                        contents: "Check this.",
                        rect: rect(500, 20, 520, 40),
                    }),
                    markup("text", { author: "Bob", contents: "Done.", inReplyTo: "note" }),
                    // A reply to one not shown stands by itself.
                    markup("text", { author: "Cy", contents: "Late.", inReplyTo: "hidden" }),
                    markup("highlight", { rect: rect(72, 300, 200, 312) }),
                    { kind: { popup: { parent: "note", open: false } } as Annotation["kind"] },
                    { kind: { widget: {} } as Annotation["kind"] },
                    markup("text", { id: "hidden", flags: { hidden: true, invisible: false, noView: false } }),
                    markup("text", { flags: { hidden: false, invisible: false, noView: true } }),
                    markup("text", { ephemeral: true }),
                    // Unseen only where the reader doesn't know its kind.
                    { kind: { unknown: { subtype: "Foo" } }, flags: { hidden: false, invisible: true, noView: false } },
                    markup("square", { flags: { hidden: false, invisible: true, noView: false } }),
                ] as Partial<Annotation>[],
            },
            p2: { text: " \n" },
        },
        { intro: explicit("p2") },
        { h1: "p2" },
    );
    const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
    assert.deepEqual(await callTool(session, "read_pages", {}), {
        pages: [
            {
                n: 1,
                text: "Contents\nIntroduction 2",
                source: "udoc:text?page=1",
                links: [
                    { box: box(72, 100, 228, 14), page: 2 },
                    { box: box(72, 120, 228, 14), page: 2 },
                    { box: box(72, 140, 228, 14), uri: "https://example.com" },
                    { box: box(72, 160, 228, 14), file: "other.pdf" },
                    { box: box(72, 180, 228, 14) },
                    { box: box(72, 200, 228, 14) },
                    { box: box(72, 220, 228, 14), page: 2 },
                    { box: box(72, 240, 228, 14), page: 2 },
                    { box: box(72, 260, 228, 14), page: 1 },
                    { box: box(72, 280, 228, 14) },
                ],
                annotations: [
                    {
                        id: "note",
                        kind: "text",
                        box: box(500, 20, 20, 20),
                        author: "Ann",
                        text: "Check this.",
                        replies: [{ id: "p1-a11", author: "Bob", text: "Done." }],
                    },
                    { id: "p1-a12", kind: "text", box: box(0, 0, 10, 10), author: "Cy", text: "Late." },
                    { id: "p1-a13", kind: "highlight", box: box(72, 300, 128, 12) },
                    { id: "p1-a20", kind: "square", box: box(0, 0, 10, 10) },
                ],
            },
            { n: 2, noText: true },
        ],
        version: VERSION,
    });
});

test("a box on a page as it shows, turned as the page is turned", () => {
    // A 600 by 800 page, the box 10 from its left, 20 from its top, 100 across and 50 down.
    const at = rect(10, 20, 110, 70);
    const on = (rotation: Page["rotation"]) => boxOn({ mediaBox: rect(0, 0, 600, 800), rotation } as Page, at);
    assert.deepEqual(on("none"), { x: 10, y: 20, width: 100, height: 50 });
    // A quarter turn clockwise: the page's left edge is its top, its top its right.
    assert.deepEqual(on("clockwise90"), { x: 730, y: 10, width: 50, height: 100 });
    assert.deepEqual(on("clockwise180"), { x: 490, y: 730, width: 100, height: 50 });
    assert.deepEqual(on("clockwise270"), { x: 20, y: 490, width: 50, height: 100 });
    // To a tenth of a point.
    assert.deepEqual(boxOn({ mediaBox: rect(0, 0, 600, 800), rotation: "none" } as Page, rect(1.234, 2.25, 3.5, 4)), {
        x: 1.2,
        y: 2.3,
        width: 2.3,
        height: 1.8,
    });
});

test("pages from and to, stopping short at its size limit, and saying where to go on", async () => {
    const pages = Object.fromEntries(
        Array.from({ length: 5 }, (_, index) => [`p${index + 1}`, { text: `Page ${index + 1} `.repeat(4_000) }]),
    );
    const session = pdfSession(pages);
    const read = async (input: object) =>
        (await callTool(session, "read_pages", input)) as { pages: { n: number }[]; next?: number };
    const numbers = (result: { pages: { n: number }[] }) => result.pages.map(({ n }) => n);

    const first = await read({});
    // Some 28,000 characters a page: two fit in 60,000.
    assert.deepEqual(numbers(first), [1, 2]);
    assert.equal(first.next, 3);
    const rest = await read({ from: 4, to: 9 });
    assert.deepEqual(numbers(rest), [4, 5]);
    assert.equal(rest.next, undefined);
    // Always one page, however much it holds.
    const huge = pdfSession({ p1: { text: "x".repeat(100_000) }, p2: { text: "y" } });
    const one = (await callTool(huge, "read_pages", {})) as { pages: { n: number }[]; next?: number };
    assert.deepEqual(numbers(one), [1]);
    assert.equal(one.next, 2);
    // Past the last page, none.
    assert.deepEqual(numbers(await read({ from: 7 })), []);
});

test("live: a PDF's text, its table of contents' links over their lines, a note at its corner", live, async () => {
    await withSample("pdf/nasa-hubble-focus-black-holes-ebook.pdf", async (session) => {
        const { pages } = (await callTool(session, "read_pages", { from: 2, to: 2 })) as {
            pages: { n: number; text?: string; links?: { box: Record<string, number>; page?: number }[] }[];
        };
        const [page] = pages;
        assert.equal(page?.n, 2);
        assert.ok(page.links && page.links.length > 5);
        // The engine's highlight of each line of the page's text, top to bottom.
        const text = page.text!;
        const lines: { text: string; top: number; bottom: number }[] = [];
        for (let start = 0; start < text.length; ) {
            const end = text.includes("\n", start) ? text.indexOf("\n", start) : text.length;
            const ys = session.portable.pageTextQuads(1, start, end).flatMap(({ points }) => points.map(({ y }) => y));
            if (ys.length > 0)
                lines.push({ text: text.slice(start, end), top: Math.min(...ys), bottom: Math.max(...ys) });
            start = end + 1;
        }
        // Each link goes to a later page, over the line of its entry, to a point.
        const near = (a: number, b: number) => Math.abs(a - b) <= 1;
        for (const { box, page: to } of page.links) {
            assert.ok(to !== undefined && to > 2);
            const line = lines.find(({ top, bottom }) => near(top, box.y!) && near(bottom, box.y! + box.height!));
            assert.ok(line, `no line under the link at ${JSON.stringify(box)}`);
        }
        const first = page.links[0]!;
        const line = lines.find(({ top }) => near(top, first.box.y!));
        assert.match(line?.text ?? "", /^About the Hubble Space Telescope/u);
        assert.equal(first.page, 3);
    });
    await withSample("../../../../docmentis-udoc-test-cases/cases/pdf/math_page_1/document.pdf", async (session) => {
        const { pages } = (await callTool(session, "read_pages", {})) as {
            pages: { text?: string; annotations?: unknown[] }[];
        };
        assert.match(pages[0]?.text ?? "", /\S/u);
        // Prince's note, at the top right of a 612 by 792 page; its popup isn't listed.
        assert.deepEqual(pages[0]?.annotations, [
            {
                id: "0-6",
                kind: "text",
                box: { x: 572, y: 15, width: 25, height: 25 },
                author: "www.princexml.com",
                text: "This document was created with Prince, a great way of getting web content onto paper.",
                lineWidth: 2,
            },
        ]);
    });
});

test("live: a picture book's pages without text, read a stretch at a time", live, async () => {
    await withSample("pdf/nasa-earth-art.pdf", async (session) => {
        const total = session.portable.model.root.pageIds().length;
        let from = 1;
        const blank: number[] = [];
        for (let calls = 0; from <= total; calls++) {
            assert.ok(calls < total);
            const read = (await callTool(session, "read_pages", { from })) as {
                pages: { n: number; text?: string; noText?: true }[];
                next?: number;
            };
            assert.equal(read.pages[0]?.n, from);
            assert.ok(JSON.stringify(read).length < 70_000);
            for (const page of read.pages) {
                assert.ok((page.text === undefined) === (page.noText === true));
                if (page.noText) blank.push(page.n);
            }
            if (read.next === undefined) break;
            from = read.next;
        }
        // Every page is read, and the pictures alone have no text.
        assert.ok(blank.length > 0 && blank.length < total);
        assert.equal(session.portable.pageText(blank[0]! - 1)?.trim(), "");
    });
});
