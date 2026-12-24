/**
 * A Word document's settings tools, each the engine's command it's named
 * for: a section's page margins set, those not given kept, and with `track`
 * a suggestion; whether the document says its changes are tracked; a section
 * there isn't, or no margin, refused; and, live, the sample document's
 * margins set, its pages laid out again, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { documentSession, executing, paragraph } from "../../model.ts";

/** The stand-in's margins, half an inch for the binding among them. */
const margins = { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36, gutter: 36 };

/** A stand-in Word document of one section, `section0`, which executes nothing. */
function document() {
    const done = executing(documentSession([paragraph("Hello")]));
    const { root } = done.session.wordprocessing.model;
    Object.assign(root, {
        section: (index: number) => ({
            properties: () => (index === 0 ? { pageMargins: margins } : undefined),
        }),
    });
    return done;
}

/** The Word document edits `commands` asked for, a revision's date left out. */
function edits(commands: UDocCommand[]): unknown[] {
    return commands.map((command) => {
        const { wordprocessing } = command as { wordprocessing: Record<string, { revision?: { date?: string } }> };
        const [[kind, edit]] = Object.entries(wordprocessing) as [[string, { revision?: { date?: string } }]];
        if (edit.revision) delete edit.revision.date;
        return { [kind]: edit };
    });
}

test("margins given are set, those not and the binding margin kept, and with `track` it's a suggestion", async () => {
    const { session, commands } = document();
    await callTool(session, "set_section_page_margins", { section: 1, left: 54, right: 54 });
    const tracked = await callTool(session, "set_section_page_margins", { section: 1, top: 36, track: true });
    assert.equal(tracked.tracked, true);
    await callTool(session, "set_track_revisions", { on: true });
    const [first, second, third] = edits(commands) as Record<string, Record<string, unknown>>[];
    assert.deepEqual(first, {
        patchSectionProperties: { section: 0, pageMargins: { ...margins, left: 54, right: 54 } },
    });
    assert.deepEqual(second!["patchSectionProperties"]!["pageMargins"], { ...margins, top: 36 });
    assert.ok(second!["patchSectionProperties"]!["revision"]);
    assert.deepEqual(third, { setTrackRevisions: { trackRevisions: true } });
});

test("a section there isn't, or no margin, is refused, and nothing is edited", async () => {
    const { session, commands } = document();
    await assert.rejects(callTool(session, "set_section_page_margins", { section: 9, top: 1 }), (error) => {
        assert.ok(error instanceof ToolError);
        assert.equal(error.code, "no_section");
        return true;
    });
    await assert.rejects(callTool(session, "set_section_page_margins", { section: 1 }), {
        code: "invalidRequest",
    });
    assert.deepEqual(commands, []);
});

test("live: a section's margins set, its pages laid out again, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const margins = () => session.wordprocessing.model.root.section(0).properties()!.pageMargins!;
        const was = margins();
        const set = await callTool(session, "set_section_page_margins", { section: 1, left: 54, right: 54 });
        const { top, bottom, header, footer } = was;
        assert.deepEqual(set.margins, { top, right: 54, bottom, left: 54, header, footer });
        assert.deepEqual(margins(), { ...was, left: 54, right: 54 });
        await callTool(session, "undo", {});
        assert.deepEqual(margins(), was);
    });
});
