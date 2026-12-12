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

        // Made plain again, its binding place is its tag, as text.
        const again = await callTool(session, "make_plain", {});
        assert.equal(again.state, "plain");
        assert.deepEqual(
            again.bindings.map(({ tag }) => tag),
            ["{{report.subject}}"],
        );
        assert.ok((await textOf(session, 22, 23))[0]!.startsWith("{{report.subject}} Exploration Status Report"));
        assert.equal((await refusal(callTool(session, "make_plain", {}))).code, "not_template");
    });
});

test("a template's text is bound, bound anew, given sample data and unbound", live, async () => {
    await withSample(WORD, async (session) => {
        const at = bodyOf(session);
        const bind = (input: object) => callTool(session, "bind_text", input as never);
        assert.equal((await refusal(bind({ places: [{ at, quote: "Lunar", tag: "{{x}}" }] }))).code, "not_template");
        await callTool(session, "make_template", {});
        const bound = await bind({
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
        const bad = (tag: string) => refusal(bind({ places: [{ at, quote: "Status", tag }] }));
        assert.equal((await bad("{{/fund}}")).code, "bad_tag");
        assert.equal((await bad("{{#choose a}}")).code, "bad_tag");

        const rebound = await callTool(session, "rebind_text", {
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
            callTool(session, "rebind_text", { bindings: [{ id: subject!.id!, tag: "{{#if x}}" }] }),
        );
        assert.equal(kindChanged.code, "bad_tag");

        assert.deepEqual(
            await callTool(session, "set_sample_data", {
                data: { doc: { subject: "Lunar" }, nasa: true, other: 1 },
            }).then(({ missing, unused }) => ({ missing, unused })),
            { missing: ["report"], unused: ["other"] },
        );

        // A choice keeps the option `keep` names when it goes.
        assert.equal(
            (await refusal(callTool(session, "unbind_text", { bindings: [{ id: kind!.id! }] }))).code,
            "bad_keep",
        );
        // A binding place in text isn't one of rows: the refusal names the tool that takes it.
        const elsewhere = await refusal(callTool(session, "unbind_rows", { bindings: [nasa!.id!] }));
        assert.equal(elsewhere.code, "no_binding");
        assert.match(elsewhere.message, /unbind_text takes it/u);
        const unbound = await callTool(session, "unbind_text", {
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
        assert.equal((await refusal(callTool(session, "apply_data", { data: {} }))).code, "not_instance");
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
        const refreshed = await callTool(session, "apply_data", { data: { report: { subject: "Venus" }, other: 1 } });
        assert.deepEqual([refreshed.missing, refreshed.unused], [[], ["other"]]);
        const said = refreshed.texts.flatMap((text) =>
            text.blocks.flatMap((block) => ("text" in block ? [block.text] : [])),
        );
        assert.deepEqual(said, ["<bind tag='{{report.subject}}'>Venus</bind> Exploration Status Report"]);
    });
});

test("a table's rows are bound, read, listed, bound anew and unbound", live, async () => {
    await withSample(WORD, async (session) => {
        const at = bodyOf(session);
        await callTool(session, "make_template", {});
        const { texts } = await callTool(session, "read_text", {});
        const table = texts[0]!.blocks.find((block) => block.kind === "table")!;
        assert.ok(table.kind === "table");
        const bindRows = (input: object) =>
            callTool(session, "bind_rows", { at, table: table.table, ...input } as never);
        // Nothing stands between two rows, and a variable binds text.
        const tags = ['{{#m in missions join ", "}}', "{{m.name}}", "{{#choose m.status}}"];
        for (const tag of tags)
            assert.equal((await refusal(bindRows({ rows: { from: 2, to: 3 }, tag }))).code, "bad_tag");

        const repeat = await bindRows({ rows: { from: 2, to: 3 }, tag: "{{#m in missions}}" });
        assert.deepEqual(
            { ...repeat.bound, id: undefined },
            {
                id: undefined,
                tag: "{{#m in missions}}",
                path: "missions",
                at,
                table: table.table,
                rows: { from: 2, to: 3 },
            },
        );
        const read = repeat.table;
        assert.ok("kind" in read && read.kind === "table");
        // The rows it holds are numbered with the rest.
        assert.equal(read.cells?.length, table.cells.length);
        assert.deepEqual(read.rowBindings, [{ tag: "{{#m in missions}}", rows: { from: 2, to: 3 } }]);
        // A choice holds its rows in its first option.
        const choice = await bindRows({
            rows: { from: 5, to: 5 },
            tag: "{{#choose status}}",
            option: '{{:when "go"}}',
        });
        assert.deepEqual(
            [choice.bound.tag, choice.bound.rows, choice.bound.options?.map(({ tag }) => tag)],
            ["{{#choose status}}", { from: 5, to: 5 }, ['{{:when "go"}}']],
        );

        const ids = [repeat.bound.id!, choice.bound.id!];
        await callTool(session, "rebind_rows", { bindings: [{ id: ids[0]!, tag: "{{#mission in missions}}" }] });
        // While the editor tracks changes, rows aren't bound or unbound: Word records no binding around them.
        session.wordprocessing.setTrackRevisions(true);
        assert.equal((await refusal(bindRows({ rows: { from: 6, to: 6 }, tag: "{{#if x}}" }))).code, "untrackable");
        assert.equal((await refusal(callTool(session, "unbind_rows", { bindings: [ids[0]!] }))).code, "untrackable");
        session.wordprocessing.setTrackRevisions(false);
        await callTool(session, "unbind_rows", { bindings: ids });
        assert.deepEqual((await callTool(session, "list_bindings", {})).bindings, []);
    });
});

test("a deck's shapes and slides are bound, read, listed, bound anew and unbound", live, async () => {
    await withSample(DECK, async (session) => {
        const ids = session.presentation.model.root.slideIds();
        const [first] = (await callTool(session, "read_slides", { from: 1, to: 1 })).slides;
        const shape = first!.shapes.find((candidate) => candidate.text && !candidate.from)!;
        const at = shape.text!.at;
        await callTool(session, "replace_text", { at, quote: "NASA", paragraphs: [{ text: "{{agency}}" }] });
        const bindSlides = (input: object) => callTool(session, "bind_slides", input as never);
        const bindShapes = (input: object) => callTool(session, "set_shape_binding", input as never);
        assert.equal((await refusal(bindSlides({ slides: [ids[1]!], tag: "{{#f in funds}}" }))).code, "not_template");
        const made = await callTool(session, "make_template", { sampleData: { agency: "NASA" } });
        assert.deepEqual(
            made.bindings.map(({ tag, at: where }) => [tag, where]),
            [["{{agency}}", at]],
        );
        assert.equal(
            (await refusal(bindSlides({ slides: [ids[1]!], tag: '{{#f in funds last " and "}}' }))).code,
            "bad_tag",
        );
        assert.equal(
            (await refusal(bindShapes({ at: [{ slide: ids[0]! }], shapes: [shape.id], tag: "{{#f in funds}}" }))).code,
            "bad_tag",
        );
        assert.equal(
            (await refusal(bindShapes({ at: [{ slide: ids[0]! }], shapes: ["nope"], tag: "{{#if x}}" }))).code,
            "no_shape",
        );

        const repeat = await bindSlides({ slides: [ids[2]!, ids[1]!], tag: "{{#f in funds}}" });
        assert.deepEqual(
            [repeat.bound.tag, repeat.bound.path, repeat.bound.slides],
            ["{{#f in funds}}", "funds", [ids[1], ids[2]]],
        );
        const choice = await bindSlides({ slides: [ids[4]!], tag: "{{#choose kind}}", option: '{{:when "pooled"}}' });
        assert.deepEqual(
            [choice.bound.tag, choice.bound.slides, choice.bound.options?.map(({ tag }) => tag)],
            ["{{#choose kind}}", [ids[4]], ['{{:when "pooled"}}']],
        );
        const onShape = await bindShapes({ at: [{ slide: ids[0]! }], shapes: [shape.id], tag: "{{#if showAgency}}" });
        assert.deepEqual(
            onShape.bound.map(({ tag, at: where, shape: id }) => [tag, where, id]),
            [["{{#if showAgency}}", [{ slide: ids[0] }], shape.id]],
        );

        const { slides } = await callTool(session, "read_slides", { from: 1, to: 5 });
        assert.equal(slides[0]!.shapes.find(({ id }) => id === shape.id)?.binding, "{{#if showAgency}}");
        assert.deepEqual(
            slides.map(({ bindings }) => bindings),
            [
                undefined,
                ["{{#f in funds}}"],
                ["{{#f in funds}}"],
                undefined,
                ["{{#choose kind}}", '{{:when "pooled"}}'],
            ],
        );
        // A shape's condition is set_shape_binding's: rebind_slides names it.
        const onShapeAgain = await refusal(
            callTool(session, "rebind_slides", { bindings: [{ id: onShape.bound[0]!.id!, tag: "{{#if x}}" }] }),
        );
        assert.match(onShapeAgain.message, /set_shape_binding/u);
        const reboundShape = await bindShapes({
            at: [{ slide: ids[0]! }],
            shapes: [shape.id],
            tag: "{{#if not hideAgency}}",
        });
        const rebound = await callTool(session, "rebind_slides", {
            bindings: [{ id: repeat.bound.id!, tag: "{{#fund in funds}}" }],
        });
        assert.deepEqual(
            [...reboundShape.bound, ...rebound.bindings].map(({ tag }) => tag),
            ["{{#if not hideAgency}}", "{{#fund in funds}}"],
        );
        assert.deepEqual(
            await bindShapes({ at: [{ slide: ids[0]! }], shapes: [shape.id], tag: null }).then(({ bound }) => bound),
            [],
        );
        await callTool(session, "unbind_slides", { bindings: [repeat.bound.id!, choice.bound.id!] });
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
            // The covered text deleted, the binding place's tag inserted, and its placeholder in it.
            [
                ["deletion", "Lunar"],
                ["tagInsertion", ""],
                ["insertion", ""],
            ],
        );
    });
});

test("a choice's options are added, written and deleted, in text, rows and slides", live, async () => {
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
        const choice = bound[0]!.id!;
        const [otherwise] = bound[0]!.options!.filter(({ tag }) => tag === "{{:otherwise}}");
        const add = (options: object[]) => callTool(session, "create_text_binding_option", { options } as never);
        assert.equal((await refusal(add([{ choice: otherwise!.id, tag: '{{:when "x"}}' }]))).code, "no_binding");
        assert.equal((await refusal(add([{ choice, tag: "{{x}}" }]))).code, "bad_tag");
        // An option tool makes options, and a choice has one otherwise at most.
        assert.equal((await refusal(add([{ choice, tag: "{{:otherwise}}" }]))).code, "bad_tag");
        assert.equal(
            (await refusal(callTool(session, "create_text_binding_otherwise", { choices: [choice] }))).code,
            "has_otherwise",
        );

        const added = await add([{ choice, tag: '{{:when "internal"}}' }]);
        const [internal] = added.added;
        assert.deepEqual([internal?.tag, internal?.choice, internal?.at], ['{{:when "internal"}}', choice, at]);
        assert.deepEqual(
            added.bindings[0]!.options!.map(({ tag }) => tag),
            ['{{:when "public"}}', '{{:when "internal"}}', "{{:otherwise}}"],
        );
        // It holds its placeholder, which the text written takes the place of.
        await callTool(session, "replace_text", {
            at,
            start: internal!.start!,
            end: internal!.end!,
            paragraphs: [{ text: "Internal Use Only" }],
        });
        const said = (await textOf(session, 200, 300)).join("\n");
        assert.ok(
            said.includes(
                "<bind tag='{{:when \"internal\"}}'>Internal Use Only</bind><bind tag='{{:otherwise}}'/></bind>",
            ),
            said,
        );
        // Moved before the first, then back last, the otherwise staying last.
        const first = added.bindings[0]!.options![0]!.id;
        const moved = await callTool(session, "reorder_text_binding_option", { option: internal!.id, before: first });
        assert.deepEqual(
            moved.bindings[0]!.options!.map(({ tag }) => tag),
            ['{{:when "internal"}}', '{{:when "public"}}', "{{:otherwise}}"],
        );
        const reorder = (input: object) => callTool(session, "reorder_text_binding_option", input as never);
        assert.equal((await refusal(reorder({ option: otherwise!.id }))).code, "no_binding");
        assert.equal((await refusal(reorder({ option: first, before: otherwise!.id }))).code, "no_binding");
        const back = await reorder({ option: internal!.id });
        assert.deepEqual(
            back.bindings[0]!.options!.map(({ tag }) => tag),
            ['{{:when "public"}}', '{{:when "internal"}}', "{{:otherwise}}"],
        );
        // An otherwise is deleted by its own tool.
        const wrongPart = await refusal(callTool(session, "delete_text_binding_option", { options: [otherwise!.id] }));
        assert.match(wrongPart.message, /delete_text_binding_otherwise deletes it/u);
        const deleted = await callTool(session, "delete_text_binding_otherwise", { otherwises: [otherwise!.id] });
        assert.deepEqual(
            deleted.bindings[0]!.options!.map(({ tag }) => tag),
            ['{{:when "public"}}', '{{:when "internal"}}'],
        );
        assert.equal(
            (await refusal(callTool(session, "delete_text_binding_option", { options: [choice] }))).code,
            "no_binding",
        );

        // A choice of rows takes a copy of its last option's rows.
        const { texts } = await callTool(session, "read_text", {});
        const table = texts[0]!.blocks.find((block) => block.kind === "table")!;
        assert.ok(table.kind === "table");
        const rows = await callTool(session, "bind_rows", {
            at,
            table: table.table,
            rows: { from: 2, to: 3 },
            tag: "{{#choose status}}",
            option: '{{:when "go"}}',
        });
        // A choice of rows is the row tools': the text's refuse it, naming them.
        const ofRows = await refusal(add([{ choice: rows.bound.id!, tag: '{{:when "hold"}}' }]));
        assert.match(ofRows.message, /create_row_binding_option takes it/u);
        const hold = await callTool(session, "create_row_binding_option", {
            options: [{ choice: rows.bound.id!, tag: '{{:when "hold"}}' }],
        });
        const fallback = await callTool(session, "create_row_binding_otherwise", { choices: [rows.bound.id!] });
        assert.deepEqual(
            [...hold.added, ...fallback.added].map(({ tag, rows: held }) => [tag, held]),
            [
                ['{{:when "hold"}}', { from: 4, to: 5 }],
                ["{{:otherwise}}", { from: 6, to: 7 }],
            ],
        );
        await callTool(session, "delete_row_binding_option", { options: [hold.added[0]!.id] });
        await callTool(session, "delete_row_binding_otherwise", { otherwises: [fallback.added[0]!.id] });
        const listedRows = (await callTool(session, "list_bindings", {})).bindings.find(
            ({ id }) => id === rows.bound.id,
        );
        assert.deepEqual(
            [listedRows?.rows, listedRows?.options?.map(({ tag }) => tag)],
            [{ from: 2, to: 3 }, ['{{:when "go"}}']],
        );
    });
    await withSample(DECK, async (session) => {
        const ids = session.presentation.model.root.slideIds();
        await callTool(session, "make_template", {});
        const choice = await callTool(session, "bind_slides", {
            slides: [ids[1]!],
            tag: "{{#choose kind}}",
            option: '{{:when "pooled"}}',
        });
        const added = await callTool(session, "create_slide_binding_option", {
            options: [{ choice: choice.bound.id!, tag: '{{:when "segregated"}}' }],
        });
        assert.equal((added.added[0]?.slides as string[] | undefined)?.length, 1);
        assert.equal(session.presentation.model.root.slideIds().length, ids.length + 1);
        const fallback = await callTool(session, "create_slide_binding_otherwise", { choices: [choice.bound.id!] });
        assert.equal(session.presentation.model.root.slideIds().length, ids.length + 2);
        await callTool(session, "delete_slide_binding_otherwise", { otherwises: [fallback.added[0]!.id] });
        await callTool(session, "delete_slide_binding_option", { options: [added.added[0]!.id] });
        assert.deepEqual(session.presentation.model.root.slideIds(), ids);
    });
});

test("a tracked bind around text is a change of its own, listed and settled alone", live, async () => {
    for (const settle of ["accept", "reject"] as const) {
        await withSample(WORD, async (session) => {
            const at = bodyOf(session);
            await callTool(session, "make_template", {});
            const { bound } = await callTool(session, "bind_text", {
                places: [{ at, start: { offset: 22 }, end: { offset: 53 }, quote: "Lunar", tag: "{{#if lunar}}" }],
                track: true,
            });
            const { changes } = await callTool(session, "list_tracked_changes", {});
            assert.deepEqual(
                changes.map(({ kind, author, text, at: where }) => [kind, author, text, where]),
                [["tagInsertion", "AI", "Lunar", at]],
            );
            await callTool(session, `${settle}_tracked_changes`, { ids: [changes[0]!.id] });
            assert.deepEqual((await callTool(session, "list_tracked_changes", {})).changes, []);
            // Accepting keeps the binding place; rejecting takes it away, its text staying.
            const tags = (await callTool(session, "list_bindings", {})).bindings.map(({ id }) => id);
            assert.deepEqual(tags, settle === "accept" ? [bound[0]!.id] : []);
            const [said] = await textOf(session, 22, 50);
            assert.ok(said!.replace(/<[^>]*>/gu, "").startsWith("Lunar Exploration"), said);
        });
    }
    await withSample(WORD, async (session) => {
        const at = bodyOf(session);
        await callTool(session, "make_template", {});
        const { bound } = await callTool(session, "bind_text", {
            places: [{ at, start: { offset: 22 }, end: { offset: 53 }, quote: "Lunar", tag: "{{#if lunar}}" }],
        });
        await callTool(session, "unbind_text", { bindings: [{ id: bound[0]!.id! }], track: true });
        const { changes } = await callTool(session, "list_tracked_changes", {});
        assert.deepEqual(
            changes.map(({ kind, text }) => [kind, text]),
            [["tagDeletion", "Lunar"]],
        );
    });
});
