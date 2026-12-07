/**
 * `get_structure` in a presentation, read from the raw model: each slide by its
 * number and id, saying only what it has; the sections and custom shows by
 * slide number; whether the presentation is a template; and, live, the
 * structure of the demo's sample presentation.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { AutomationRole, Comment, SlideSection, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { group, shape, shapeTree } from "../../model.ts";

/** A slide as the stand-in presentation holds it. */
interface Slide {
    id: string;
    /** Its title placeholder's paragraphs, where it has one. */
    title?: string[];
    /** Its slide layout's id: `content` by default, `unnamed` for one without a name. */
    layout?: string;
    hidden?: boolean;
    /** Its notes' body placeholder's paragraphs, where it has notes. */
    notes?: string[];
    /** Its comments: whether each answers another and its status. */
    comments?: Pick<Comment, "replyTo" | "status">[];
}

/** A stand-in session on a presentation of `slides`, in their order. */
function presentationOf(
    slides: Slide[],
    more: {
        sections?: Omit<SlideSection, "id">[];
        shows?: { name: string; slideIds: string[] }[];
        role?: AutomationRole;
        size?: { width: number; height: number };
    } = {},
): WasmSession {
    const slide = (id: string) => slides.find((candidate) => candidate.id === id)!;
    const model = {
        root: {
            slideIds: () => slides.map(({ id }) => id),
            slideSize: () => more.size,
            slideSectionList: () => ({
                sections: (more.sections ?? []).map((section, index) => ({ id: `section-${index}`, ...section })),
            }),
            customShows: () => (more.shows ?? []).map((show, index) => ({ id: index, ...show })),
        },
        automation: { dump: () => more.role && { id: "automation", role: more.role } },
        slideMasters: {
            summary: () => [
                {
                    id: "master",
                    slideLayouts: [
                        { id: "content", name: "Title and Content" },
                        { id: "unnamed", name: null },
                    ],
                    plane: 3,
                    page: 0,
                },
            ],
        },
        slide: (id: string) => ({
            show: () => !slide(id).hidden,
            slideLayoutId: () => slide(id).layout ?? "content",
            comments: {
                dump: () => {
                    const { comments } = slide(id);
                    return comments && { id: "comments", comments: comments.map((comment) => ({ comment })) };
                },
            },
        }),
        shapeTree: (container: { slide: string } | { notes: string }) => ({
            dump: () => {
                if ("slide" in container) {
                    const { title } = slide(container.slide);
                    return shapeTree(
                        shape("subtitle", "Subtitle 2", { placeholder: "subTitle", text: ["Not the title"] }),
                        ...(title
                            ? [
                                  group(
                                      "group",
                                      "Group 3",
                                      shape("title", "Title 1", { placeholder: "title", text: title }),
                                  ),
                              ]
                            : []),
                    );
                }
                const { notes } = slide(container.notes);
                return (
                    notes &&
                    shapeTree(
                        shape("image", "Slide Image Placeholder 1", { placeholder: "slideImage" }),
                        shape("body", "Notes Placeholder 2", { placeholder: "body", text: notes }),
                        shape("number", "Slide Number Placeholder 3", { placeholder: "slideNumber", text: ["3"] }),
                    )
                );
            },
        }),
    };
    return { docType: () => "presentation", presentation: { model } } as unknown as WasmSession;
}

test("a slide says only what it has", async () => {
    const full: Slide = {
        id: "b",
        title: ["Q3", "Results"],
        hidden: true,
        notes: ["Speak slowly,", "then pause."],
        comments: [{}, { replyTo: "0-1" }, { status: "resolved" }, { status: "active" }],
    };
    const { slides } = await callTool(
        presentationOf([{ id: "a" }, full, { id: "c", layout: "unnamed", title: [" "] }]),
        "get_structure",
        {},
    );
    assert.deepEqual(slides, [
        { n: 1, id: "a", layout: "Title and Content" },
        { n: 2, id: "b", title: "Q3 Results", layout: "Title and Content", hidden: true, notes: 4, comments: 2 },
        { n: 3, id: "c" },
    ]);
});

test("sections run from their first slide to their last, and custom shows list theirs by number", async () => {
    const session = presentationOf(
        ["a", "b", "c", "d"].map((id) => ({ id })),
        {
            sections: [
                { name: "Intro", slideIds: ["a"] },
                { name: "Results", slideIds: ["b", "c", "d"] },
                { name: "Spare", slideIds: [] },
            ],
            // A slide deleted since stays named by the show until a save drops it.
            shows: [{ name: "Short", slideIds: ["d", "gone", "a"] }],
        },
    );
    const { sections, customShows } = await callTool(session, "get_structure", {});
    assert.deepEqual(sections, [
        { name: "Intro", from: 1, to: 1 },
        { name: "Results", from: 2, to: 4 },
        { name: "Spare" },
    ]);
    assert.deepEqual(customShows, [{ name: "Short", slides: [4, 1] }]);
});

test("a template or an instance says so, and a plain presentation says nothing of either", async () => {
    const as = async (role?: AutomationRole) =>
        (await callTool(presentationOf([], role && { role }), "get_structure", {})).template;
    assert.equal(await as({ template: { id: "t" } }), "template");
    assert.equal(await as({ instance: { template: "t" } }), "instance");
    assert.equal(await as(), undefined);
});

test("a presentation with nothing but slides leaves out what it lacks", async () => {
    assert.deepEqual(await callTool(presentationOf([{ id: "a" }]), "get_structure", {}), {
        slides: [{ n: 1, id: "a", layout: "Title and Content" }],
    });
    const sized = await callTool(presentationOf([], { size: { width: 960, height: 540 } }), "get_structure", {});
    assert.deepEqual(sized, { slideSize: { width: 960, height: 540 }, slides: [] });
});

test("live: the sample presentation's slides, every one on its Blank layout", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const structure = await callTool(session, "get_structure", {});
        const ids = session.presentation.model.root.slideIds();
        assert.deepEqual(
            structure.slides,
            ids.map((id, index) => ({ n: index + 1, id, layout: "Blank" })),
        );
        assert.equal(structure.slides.length, 10);
        assert.ok(structure.slideSize !== undefined && structure.slideSize.width > structure.slideSize.height);
        assert.equal(structure.template, undefined);
    });
});
