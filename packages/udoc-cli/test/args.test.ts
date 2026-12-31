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
        options: {},
    });
});

test("save writes the format its output's extension names", () => {
    assert.deepEqual(parseInvocation(["save", "a.pdf", "--out", "b.PDF"]), {
        command: "save",
        input: "a.pdf",
        out: "b.PDF",
        format: "pdf",
    });
    assert.deepEqual(parseInvocation(["save", "a.udoc", "-o", "a.pdf", "--break-signatures"]), {
        command: "save",
        input: "a.udoc",
        out: "a.pdf",
        format: "pdf",
        breakSignatures: true,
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

test("export takes the sheets to print, the view of a deck or a schedule, and a schedule's paper", () => {
    const optionsOf = (...argv: string[]) =>
        (parseInvocation(["export", "a.xlsx", "-o", "a.pdf", ...argv]) as { options: object }).options;
    assert.deepEqual(optionsOf(), {});
    assert.deepEqual(optionsOf("--sheets", "3,1"), { sheets: [2, 0] });
    assert.deepEqual(optionsOf("--view", "notes-page"), { view: "notesPage" });
    assert.deepEqual(optionsOf("--view", "Resource"), { view: "resource" });
    assert.deepEqual(optionsOf("--view", "resource-usage"), { view: "resourceUsage" });
    assert.deepEqual(optionsOf("--view", "task-usage"), { view: "taskUsage" });
    assert.deepEqual(optionsOf("--view", "resource-histogram"), { view: "resourceHistogram" });
    assert.deepEqual(optionsOf("--view", "network-diagram"), { view: "networkDiagram" });
    assert.deepEqual(optionsOf("--view", "calendar"), { view: "calendar" });
    assert.deepEqual(optionsOf("--paper", "A4"), { paper: "a4" });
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
        ["export", "a.udoc", "-o", "a.pdf", "--break-signatures"],
        ["save", "a.pdf"],
        ["save", "a.pdf", "b.pdf", "-o", "c.pdf"],
        ["save", "a.pdf", "-o", "a.rtf"],
        ["save", "a.pdf", "-o", "a"],
        ["save", "a.pdf", "-o", "b.pdf", "--page", "2"],
        ["save", "a.mpp", "-o", "b.mpp", "--paper", "a4"],
        ["render", "a.xlsx", "--sheets", "1"],
        ["page-count", "a.pptx", "--view", "notes-page"],
        ["render", "a.mpp", "--view", "resource"],
        ["export", "a.mpp", "-o", "a.pdf", "--view", "rows"],
        ["export", "a.xlsx", "-o", "a.pdf", "--sheets", "0"],
        ["export", "a.xlsx", "-o", "a.pdf", "--sheets", "1-3"],
        ["export", "a.mpp", "-o", "a.pdf", "--paper", "b5"],
        ["save", "a.pptx", "-o", "b.pptx", "--view", "normal"],
        ["export", "a.pptx", "-o", "a.pdf", "--view", "slide-master"],
    ]) {
        assert.throws(() => parseInvocation(argv), UsageError, JSON.stringify(argv));
    }
});
