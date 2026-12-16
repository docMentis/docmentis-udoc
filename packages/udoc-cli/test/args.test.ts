/**
 * What the command line decides before any engine is involved: pages count
 * from 1, the output is named after the input unless given, and anything that
 * can't be run is a usage error rather than a failure halfway through.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { UsageError, parseInvocation } from "../src/args.ts";

test("render defaults to page 1 at scale 1, named after the input", () => {
    assert.deepEqual(parseInvocation(["render", "docs/Quarterly Report.pptx"]), {
        command: "render",
        input: "docs/Quarterly Report.pptx",
        page: 1,
        scale: 1,
        out: "Quarterly Report_page_1.png",
        format: "png",
    });
});

test("the page names the default output, and --out overrides it", () => {
    assert.deepEqual(parseInvocation(["render", "a.pdf", "--page", "3", "--scale", "2"]), {
        command: "render",
        input: "a.pdf",
        page: 3,
        scale: 2,
        out: "a_page_3.png",
        format: "png",
    });
    assert.deepEqual(parseInvocation(["render", "a.pdf", "-p", "3", "-o", "x.png"]), {
        command: "render",
        input: "a.pdf",
        page: 3,
        scale: 1,
        out: "x.png",
        format: "png",
    });
});

test("render writes an SVG for an --out that names one", () => {
    assert.deepEqual(parseInvocation(["render", "a.pptx", "-p", "2", "-o", "slide.SVG"]), {
        command: "render",
        input: "a.pptx",
        page: 2,
        scale: 1,
        out: "slide.SVG",
        format: "svg",
    });
});

test("export writes the whole document as a PDF", () => {
    assert.deepEqual(parseInvocation(["export", "a.docx", "--out", "a.pdf"]), {
        command: "export",
        input: "a.docx",
        out: "a.pdf",
        format: "pdf",
    });
});

test("save writes the format its output's extension names", () => {
    assert.deepEqual(parseInvocation(["save", "a.pdf", "--out", "b.PDF"]), {
        command: "save",
        input: "a.pdf",
        out: "b.PDF",
        format: "pdf",
    });
    assert.equal((parseInvocation(["save", "a.pptx", "-o", "a.udoc"]) as { format: string }).format, "udoc");
    assert.equal((parseInvocation(["save", "a.jpeg", "-o", "b.jpeg"]) as { format: string }).format, "jpg");
    assert.equal((parseInvocation(["save", "a.docx", "-o", "b.markdown"]) as { format: string }).format, "md");
    assert.equal((parseInvocation(["save", "a.docx", "-o", "b.htm"]) as { format: string }).format, "html");
    assert.equal((parseInvocation(["save", "a.pptx", "-o", "b.POTX"]) as { format: string }).format, "potx");
});

test("page-count takes the one document it counts", () => {
    assert.deepEqual(parseInvocation(["page-count", "a.pdf"]), { command: "page-count", input: "a.pdf" });
});

test("--paper names what a schedule's pages are laid out on", () => {
    const paperOf = (argv: string[]) => (parseInvocation(argv) as { print?: { paper?: string } }).print?.paper;
    assert.equal(paperOf(["export", "a.mpp", "-o", "a.pdf", "--paper", "a4"]), "a4");
    assert.equal(paperOf(["render", "a.mpp", "--paper", "A3"]), "a3");
    assert.equal(paperOf(["page-count", "a.mpp", "--paper", "tabloid"]), "tabloid");
});

test("--layout names what of a deck its pages are", () => {
    const printOf = (argv: string[]) => (parseInvocation(argv) as { print?: object }).print;
    assert.deepEqual(printOf(["export", "a.pptx", "-o", "a.pdf", "--layout", "notes-pages"]), { layout: "notesPages" });
    assert.deepEqual(printOf(["render", "a.pptx", "--layout", "slides"]), { layout: "slides" });
    assert.equal(printOf(["page-count", "a.pptx"]), undefined);
});

test("what can't be run is a usage error", () => {
    for (const argv of [
        [],
        ["print", "a.pdf"],
        ["render"],
        ["render", "a.pdf", "b.pdf"],
        ["render", "a.pdf", "--page", "0"],
        ["render", "a.pdf", "--page", "1.5"],
        ["render", "a.pdf", "--scale", "0"],
        ["render", "a.pdf", "--scale", "big"],
        ["render", "a.pdf", "--colour"],
        ["render", "a.pdf", "-o", "a.jpg"],
        ["render", "a.pdf", "-o", "a"],
        ["render", "a.pdf", "-o", "a.svg", "--scale", "2"],
        ["export", "a.docx"],
        ["export", "a.docx", "b.docx", "-o", "c.pdf"],
        ["export", "a.docx", "-o", "a.docx"],
        ["export", "a.docx", "-o", "a.pdf", "--page", "2"],
        ["export", "a.docx", "-o", "a.pdf", "--scale", "2"],
        ["page-count"],
        ["page-count", "a.pdf", "b.pdf"],
        ["page-count", "a.pdf", "--page", "2"],
        ["page-count", "a.pdf", "-o", "x.png"],
        ["save", "a.pdf"],
        ["save", "a.pdf", "b.pdf", "-o", "c.pdf"],
        ["save", "a.pdf", "-o", "a.rtf"],
        ["save", "a.pdf", "-o", "a"],
        ["save", "a.pdf", "-o", "b.pdf", "--page", "2"],
        ["save", "a.mpp", "-o", "b.mpp", "--paper", "a4"],
        ["export", "a.mpp", "-o", "a.pdf", "--paper", "b5"],
        ["save", "a.pptx", "-o", "b.pptx", "--layout", "slides"],
        ["export", "a.pptx", "-o", "a.pdf", "--layout", "handouts"],
    ]) {
        assert.throws(() => parseInvocation(argv), UsageError, JSON.stringify(argv));
    }
});
