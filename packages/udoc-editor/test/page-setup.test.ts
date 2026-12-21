/**
 * The Page Setup dialog's pure half: what it opens on, and the section edit
 * its OK sends.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SectionProperties } from "@docmentis/udoc-wasm";

import { pageSetupEdit, pageSetupSeed } from "../src/page-setup-edits.ts";

/** A section as the selection reads it: A4, an inch of margin, the header and
 *  footer half an inch from the edges, starting on a new page. */
function section(overrides: Partial<SectionProperties> = {}): SectionProperties {
    return {
        start: "nextPage",
        pageSize: { width: 595.28, height: 841.89 },
        pageMargins: { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36 },
        headers: [],
        footers: [],
        titlePage: false,
        columns: null,
        ...overrides,
    };
}

test("the dialog opens on the section's paper, margins, start and first page", () => {
    const seed = pageSetupSeed(section({ start: "continuous", titlePage: true }));
    assert.deepEqual(seed, {
        pageSize: { width: 595.28, height: 841.89 },
        pageMargins: { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36 },
        start: "continuous",
        titlePage: true,
    });
});

test("a section stating no paper or margins opens on Letter and an inch", () => {
    const seed = pageSetupSeed(section({ pageSize: null, pageMargins: null }));
    assert.deepEqual(seed.pageSize, { width: 612, height: 792 });
    assert.deepEqual(seed.pageMargins, { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36 });
});

test("nothing changed sends nothing", () => {
    const seed = pageSetupSeed(section());
    assert.equal(pageSetupEdit(seed, pageSetupSeed(section())), null);
    const nudged = pageSetupSeed(section());
    nudged.pageSize.width += 0.001;
    assert.equal(pageSetupEdit(seed, nudged), null, "within a hundredth of a point");
});

test("OK sends only the facets that changed, each whole", () => {
    const seed = pageSetupSeed(section());
    const landscape = pageSetupSeed(section());
    landscape.pageSize = { width: 841.89, height: 595.28 };
    assert.deepEqual(pageSetupEdit(seed, landscape), {
        family: "section",
        kind: "patchSectionProperties",
        pageSize: { width: 841.89, height: 595.28 },
    });

    const header = pageSetupSeed(section());
    header.pageMargins.header = 18;
    header.start = "oddPage";
    header.titlePage = true;
    assert.deepEqual(pageSetupEdit(seed, header), {
        family: "section",
        kind: "patchSectionProperties",
        pageMargins: { top: 72, right: 72, bottom: 72, left: 72, header: 18, footer: 36 },
        start: "oddPage",
        titlePage: true,
    });
});
