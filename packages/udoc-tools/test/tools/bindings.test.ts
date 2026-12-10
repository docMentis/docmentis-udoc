/**
 * The automation tools, live, in each of a document's three states: tags
 * written in a plain document's text, checked and made a template, a tag in
 * a tracked change refused; a template's text bound, bound anew and unbound,
 * its sample data given; an instance filled again; and a deck's shapes and
 * slides, and a table's rows, bound as text is.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../src/call.ts";
import { live, withSample } from "../live.ts";

const WORD = "docx/nasa-artemis-status-report.docx";
const DECK = "pptx/james-webb-space-telescope.pptx";

/** The path to the Word sample's body. */
function bodyOf(session: WasmSession): [{ section: string }] {
    return [{ section: session.wordprocessing.model.root.sectionIds()[0]! }];
}

/** The text of the blocks of the Word sample's body from `start` to `end`. */
async function textOf(session: WasmSession, start: number, end: number): Promise<string[]> {
    const read = await callTool(session, "read_text", { start: { offset: start }, end: { offset: end } });
    return read.texts[0]!.blocks.flatMap((block) => ("text" in block ? [block.text] : []));
}

/** What `call` rejects with: its code and message. */
async function refusal(call: Promise<unknown>): Promise<{ code: string; message: string }> {
    try {
        await call;
    } catch (error) {
        const { code, message } = error as { code: string; message: string };
        return { code, message };
    }
    throw new Error("It didn't refuse.");
}

test("a plain document's tags are checked, refused while tracked, and made a template", live, async () => {
    await withSample(WORD, async (session) => {
        const at = bodyOf(session);
        // The title, `Lunar Exploration Status Report`, at 22 to 53.
        const title = { at, start: { offset: 22 }, end: { offset: 53 } };
        await callTool(session, "replace_text", {
            ...title,
            quote: "Lunar",
            paragraphs: [{ text: "{{report.subject}}" }],
            track: true,
        });
        const plain = await callTool(session, "list_bindings", {});
        assert.equal(plain.state, "plain");
        assert.deepEqual(plain.bindings, [
            // After the struck `Lunar`, which a tracked replace keeps.
            { tag: "{{report.subject}}", path: "report.subject", at, start: { offset: 27 }, end: { offset: 45 } },
        ]);
        // Making a template reads tracked text as if accepted, struck text beside it.
        assert.equal((await refusal(callTool(session, "make_template", {}))).code, "tracked_tags");
        const { changes } = await callTool(session, "list_tracked_changes", {});
        await callTool(session, "accept_tracked_changes", { ids: changes.map(({ id }) => id) });
        const made = await callTool(session, "make_template", { sampleData: { report: { subject: "Lunar" } } });
        assert.equal(made.state, "template");
        assert.deepEqual(made.data, { report: { subject: "Lunar" } });
        const [place] = made.bindings;
        assert.equal(place?.tag, "{{report.subject}}");
        assert.deepEqual(place?.start, { offset: 22, markup: place?.id });
        assert.deepEqual(
            (await textOf(session, 22, 23))[0],
            "<bind tag='{{report.subject}}'/> Exploration Status Report",
        );
        assert.equal((await refusal(callTool(session, "make_template", {}))).code, "not_plain");
    });
});

test("a template's text is bound, bound anew, given sample data and unbound", live, async () => {
    await withSample(WORD, async (session) => {
        const at = bodyOf(session);
        const bindText = (input: object) => callTool(session, "bind_text", input as never);
        assert.equal(
            (await refusal(bindText({ places: [{ at, quote: "Lunar", tag: "{{x}}" }] }))).code,
            "not_template",
        );
        await callTool(session, "make_template", {});
        const bound = await bindText({
            places: [
                { at, start: { offset: 22 }, end: { offset: 53 }, quote: "Lunar", tag: "{{report.subject}}" },
                {
                    at,
                    start: { offset: 55 },
                    end: { offset: 211 },
                    quote: "National Aeronautics and Space Administration",
                    tag: "{{#if nasa}}",
                },
                {
                    at,
                    start: { offset: 216 },
                    end: { offset: 244 },
                    quote: "Public Release",
                    tag: "{{#choose report.kind}}",
                    option: '{{:when "public"}}',
                },
            ],
        });
        const [subject, nasa, kind] = bound.bound;
        assert.deepEqual(
            bound.bound.map(({ tag, path, covered }) => [tag, path, covered]),
            [
                ["{{report.subject}}", "report.subject", "Lunar"],
                ["{{#if nasa}}", "nasa", undefined],
                ["{{#choose report.kind}}", "report.kind", undefined],
            ],
        );
        assert.deepEqual(
            kind?.options?.map(({ tag }) => tag),
            ['{{:when "public"}}', "{{:otherwise}}"],
        );
        const said = bound.texts.flatMap((text) =>
            text.blocks.flatMap((block) => ("text" in block ? [block.text] : [])),
        );
        assert.equal(said[0], "<bind tag='{{report.subject}}'/> Exploration Status Report");
        assert.ok(said[1]!.startsWith("<bind tag='{{#if nasa}}'>National Aeronautics and Space Administration</bind>"));
        assert.equal(
            said[2],
            "Distribution: <bind tag='{{#choose report.kind}}'><bind tag='{{:when \"public\"}}'>Public Release</bind>" +
                "<bind tag='{{:otherwise}}'/></bind>",
        );
        // Tags are the engine's: one that binds nothing, or a choice without its option, refuses.
        const bad = (tag: string) => refusal(bindText({ places: [{ at, quote: "Status", tag }] }));
        assert.equal((await bad("{{/fund}}")).code, "bad_tag");
        assert.equal((await bad("{{#choose a}}")).code, "bad_tag");

        const rebound = await callTool(session, "rebind", {
            bindings: [
                { id: subject!.id!, tag: "{{doc.subject}}" },
                { id: kind!.options![0]!.id, tag: '{{:when "public" "open"}}' },
            ],
        });
        assert.deepEqual(
            rebound.bindings.map(({ tag, options }) => [tag, options?.map((option) => option.tag)]),
            [
                ["{{doc.subject}}", undefined],
                ["{{#choose report.kind}}", ['{{:when "public" "open"}}', "{{:otherwise}}"]],
            ],
        );
        // A tag keeps its kind.
        const kindChanged = await refusal(
            callTool(session, "rebind", { bindings: [{ id: subject!.id!, tag: "{{#if x}}" }] }),
        );
        assert.equal(kindChanged.code, "bad_tag");

        assert.deepEqual(
            await callTool(session, "set_sample_data", {
                data: { doc: { subject: "Lunar" }, nasa: true, other: 1 },
            }).then(({ missing, unused }) => ({ missing, unused })),
            { missing: ["report"], unused: ["other"] },
        );

        // A choice keeps the option `keep` names when it goes.
        assert.equal((await refusal(callTool(session, "unbind", { bindings: [{ id: kind!.id! }] }))).code, "bad_keep");
        const unbound = await callTool(session, "unbind", {
            bindings: [{ id: nasa!.id! }, { id: kind!.id!, keep: kind!.options![0]!.id }],
        });
        const left = unbound.texts.flatMap((text) =>
            text.blocks.flatMap((block) => ("text" in block ? [block.text] : [])),
        );
        assert.ok(left.includes("Distribution: Public Release"));
        const { bindings } = await callTool(session, "list_bindings", {});
        assert.deepEqual(
            bindings.map(({ tag }) => tag),
            ["{{doc.subject}}"],
        );
    });
});

test("an instance is filled again from new data, what it lacks and what's unused said", live, async () => {
    await withSample(WORD, async (session) => {
        const at = bodyOf(session);
        await callTool(session, "make_template", {});
        await callTool(session, "bind_text", {
            places: [{ at, start: { offset: 22 }, end: { offset: 53 }, quote: "Lunar", tag: "{{report.subject}}" }],
        });
        assert.equal((await refusal(callTool(session, "refresh_data", { data: {} }))).code, "not_instance");
        // Filled as a host makes an instance.
        session.execute({ automation: { applyData: { data: { report: { subject: "Mars" } } } } } as UDocCommand);
        const instance = await callTool(session, "list_bindings", {});
        assert.equal(instance.state, "instance");
        assert.deepEqual(instance.data, { report: { subject: "Mars" } });
        assert.equal(
            (await textOf(session, 22, 23))[0],
            "<bind tag='{{report.subject}}'>Mars</bind> Exploration Status Report",
        );
        assert.equal(
            (await refusal(callTool(session, "bind_text", { places: [{ at, quote: "Status", tag: "{{x}}" }] }))).code,
            "not_template",
        );
        const refreshed = await callTool(session, "refresh_data", { data: { report: { subject: "Venus" }, other: 1 } });
        assert.deepEqual([refreshed.missing, refreshed.unused], [[], ["other"]]);
        const said = refreshed.texts.flatMap((text) =>
            text.blocks.flatMap((block) => ("text" in block ? [block.text] : [])),
        );
        assert.deepEqual(said, ["<bind tag='{{report.subject}}'>Venus</bind> Exploration Status Report"]);
    });
});

test("a table's rows are a binding place, read, listed, bound anew and unbound", live, async () => {
    await withSample(WORD, async (session) => {
        await callTool(session, "make_template", {});
        const { texts } = await callTool(session, "read_text", {});
        const table = texts[0]!.blocks.find((block) => block.kind === "table")!;
        assert.ok(table.kind === "table");
        const story = session.wordprocessing.model.root.section(bodyOf(session)[0].section).story()!;
        const held = story.blocks.find((block) => "table" in block);
        assert.ok(held && "table" in held);
        const rows = held.table.table.rows.map((row) => ("regular" in row ? row.regular.id : ""));
        session.execute({
            wordprocessing: {
                editSectionText: {
                    story: story.id,
                    command: {
                        editTable: {
                            offset: table.start.offset,
                            command: {
                                bindRows: {
                                    rows: [rows[1]!, rows[2]!],
                                    place: {
                                        repeat: {
                                            id: session.mintId()!,
                                            binding: { item: "m", path: "missions" },
                                            rows: [],
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
        const now = await callTool(session, "read_text", { start: table.start, end: table.end });
        const read = now.texts[0]!.blocks.find((block) => block.kind === "table")!;
        assert.ok(read.kind === "table");
        // The rows it holds are numbered with the rest.
        assert.equal(read.cells.length, rows.length);
        assert.deepEqual(read.rowBindings, [{ tag: "{{#m in missions}}", rows: { from: 2, to: 3 } }]);
        const { bindings } = await callTool(session, "list_bindings", {});
        const place = bindings.find((binding) => binding.rows)!;
        assert.deepEqual(
            { ...place, id: undefined },
            {
                id: undefined,
                tag: "{{#m in missions}}",
                path: "missions",
                at: bodyOf(session),
                table: table.table,
                rows: { from: 2, to: 3 },
            },
        );
        await callTool(session, "rebind", { bindings: [{ id: place.id!, tag: "{{#mission in missions}}" }] });
        await callTool(session, "unbind", { bindings: [{ id: place.id! }] });
        assert.deepEqual((await callTool(session, "list_bindings", {})).bindings, []);
    });
});

test("a deck's shape and slides are binding places, read, listed, bound anew and unbound", live, async () => {
    await withSample(DECK, async (session) => {
        const ids = session.presentation.model.root.slideIds();
        const [first] = (await callTool(session, "read_slides", { from: 1, to: 1 })).slides;
        const shape = first!.shapes.find((candidate) => candidate.text && !candidate.from)!;
        const at = shape.text!.at;
        await callTool(session, "replace_text", { at, quote: "NASA", paragraphs: [{ text: "{{agency}}" }] });
        const made = await callTool(session, "make_template", { sampleData: { agency: "NASA" } });
        assert.deepEqual(
            made.bindings.map(({ tag, at: where }) => [tag, where]),
            [["{{agency}}", at]],
        );
        session.execute({
            presentation: {
                editSlide: {
                    command: {
                        bindSlides: { ids: [ids[1]!, ids[2]!], binding: { repeat: { item: "f", path: "funds" } } },
                    },
                },
            },
        });
        session.execute({
            presentation: {
                editShape: {
                    container: { slide: ids[0]! },
                    command: {
                        setShapeBinding: {
                            ids: [shape.id],
                            binding: { condition: { not: false, path: "showAgency" } },
                        },
                    },
                },
            },
        });
        const { slides } = await callTool(session, "read_slides", { from: 1, to: 3 });
        assert.equal(slides[0]!.shapes.find(({ id }) => id === shape.id)?.binding, "{{#if showAgency}}");
        assert.deepEqual(
            slides.map(({ bindings }) => bindings),
            [undefined, ["{{#f in funds}}"], ["{{#f in funds}}"]],
        );
        const { bindings } = await callTool(session, "list_bindings", {});
        const onShape = bindings.find((binding) => binding.shape)!;
        const onSlides = bindings.find((binding) => binding.slides)!;
        assert.deepEqual(
            [onShape.tag, onShape.at, onShape.shape],
            ["{{#if showAgency}}", [{ slide: ids[0] }], shape.id],
        );
        assert.deepEqual([onSlides.tag, onSlides.slides], ["{{#f in funds}}", [ids[1], ids[2]]]);
        const rebound = await callTool(session, "rebind", {
            bindings: [
                { id: onShape.id!, tag: "{{#if not hideAgency}}" },
                { id: onSlides.id!, tag: "{{#fund in funds}}" },
            ],
        });
        assert.deepEqual(
            rebound.bindings.map(({ tag }) => tag),
            ["{{#if not hideAgency}}", "{{#fund in funds}}"],
        );
        await callTool(session, "unbind", { bindings: [{ id: onShape.id! }, { id: onSlides.id! }] });
        assert.deepEqual(
            (await callTool(session, "list_bindings", {})).bindings.map(({ tag }) => tag),
            ["{{agency}}"],
        );
    });
});

test("the selection says the binding places it's in, outermost first", live, async () => {
    await withSample(WORD, async (session) => {
        const at = bodyOf(session);
        await callTool(session, "make_template", {});
        const { bound } = await callTool(session, "bind_text", {
            places: [
                {
                    at,
                    start: { offset: 216 },
                    end: { offset: 244 },
                    quote: "Public Release",
                    tag: "{{#choose report.kind}}",
                    option: '{{:when "public"}}',
                },
            ],
        });
        const story = session.wordprocessing.model.root.section(at[0].section).story()!;
        const caret = { offset: bound[0]!.start!.offset + 2 };
        session.setSelection(0, {
            wordprocessing: {
                sectionText: {
                    section: at[0].section,
                    selection: { range: { story: story.id, anchor: caret, focus: caret } },
                },
            },
        });
        const state = await callTool(session, "get_editor_state", {}, { mode: "shared" });
        const { selected } = (state as { editor: { selected: { sectionText: { selection: { range: object } } } } })
            .editor;
        assert.deepEqual((selected.sectionText.selection.range as { bindings?: string[] }).bindings, [
            "{{#choose report.kind}}",
            '{{:when "public"}}',
        ]);
    });
});

test("a tracked bind deletes what a variable covers, its placeholder inserted", live, async () => {
    await withSample(WORD, async (session) => {
        const at = bodyOf(session);
        await callTool(session, "make_template", {});
        const bound = await callTool(session, "bind_text", {
            places: [{ at, start: { offset: 22 }, end: { offset: 53 }, quote: "Lunar", tag: "{{report.subject}}" }],
            track: true,
        });
        assert.equal((bound as { tracked?: boolean }).tracked, true);
        assert.equal(bound.bound[0]?.covered, "Lunar");
        const [said] = await textOf(session, 22, 50);
        assert.match(
            said!,
            /^<del by="AI" date="[^"]+">Lunar<\/del><bind tag='\{\{report\.subject\}\}'><ins by="AI" /u,
        );
        const { changes } = await callTool(session, "list_tracked_changes", {});
        assert.deepEqual(
            changes.map(({ kind, text }) => [kind, text]),
            [
                ["deletion", "Lunar"],
                ["insertion", ""],
            ],
        );
    });
});
