import type {
    ContentControl,
    ContentControlKind,
    ContentControlLock,
    TextCommand,
    TextStory,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital, pointer, range, rangeIn } from "../../address.ts";
import { execute } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { controlRangesIn, readUnits } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { recording, trackAsked, trackedBy, WORD_TRACKING } from "../../track.ts";
import { RANGE_ERRORS, rangeGivenIn } from "../drawing/text/office.ts";
import { SECTION_TEXT_ERRORS, type SectionTextPath, sectionTextAt, sectionTextPath, textsIn } from "./address.ts";

const LOCKS = ["unlocked", "controlLocked", "contentLocked", "both"] as const satisfies readonly ContentControlLock[];

/** What a lock says, for a description. */
const LOCKED =
    "What it keeps from being edited: `unlocked`, nothing; `controlLocked`, the control, which can't be deleted; " +
    "`contentLocked`, what it holds, which can't be edited; `both`.";

/** A content control, as list_content_controls lists it. */
const controlListed = z.object({
    id: z.string().describe("Its id, which unwrap_markup and set_markup take."),
    kind: z
        .string()
        .describe(
            "What it holds: `richText`, `plainText`, `picture`, `comboBox`, `dropDownList`, `date`, `checkBox`, " +
                "`group`, `repeatingSection` and others, as Word's Developer tab names them.",
        ),
    title: z.string().optional().describe("Its title, shown on its tab in Word."),
    tag: z.string().optional().describe("Its tag, a name code finds it by, which several may share."),
    lock: z.enum(LOCKS).optional().describe(`${LOCKED} Absent for unlocked.`),
    level: z
        .enum(["block", "span"])
        .describe("Whether it holds whole paragraphs and tables, `block`, or text within a paragraph, `span`."),
    at: sectionTextPath.describe("The path to the text it's in, as the editing tools take it."),
    start: pointer.describe("Where what it holds starts."),
    end: pointer.describe("Where it ends."),
    quote: z.string().describe("The text it holds."),
});

type ControlListed = z.output<typeof controlListed>;

/** Every content control in the document's body texts, in the order of their text. */
function controlsOf(session: WasmSession): (ControlListed & { story: TextStory })[] {
    const { model } = session.wordprocessing;
    const listed: (ControlListed & { story: TextStory })[] = [];
    for (const section of model.root.sectionIds()) {
        const body = model.root.section(section).story();
        if (!body) continue;
        for (const { at, story } of textsIn(body, [{ section }])) {
            const ranges = controlRangesIn(story);
            if (ranges.size === 0) continue;
            const units = readUnits(story);
            for (const { control, start, end, level } of ranges.values()) {
                listed.push({
                    id: control.id,
                    kind: kindName(control.kind),
                    ...(control.alias !== undefined ? { title: control.alias } : {}),
                    ...(control.tag !== undefined ? { tag: control.tag } : {}),
                    ...(control.lock !== undefined && control.lock !== "unlocked" ? { lock: control.lock } : {}),
                    level,
                    at,
                    start: { offset: start },
                    end: { offset: end },
                    quote: units.slice(start, end).join(""),
                    story,
                });
            }
        }
    }
    return listed;
}

/** The name of a control's kind. */
function kindName(kind: ContentControlKind): string {
    return typeof kind === "string" ? kind : Object.keys(kind)[0]!;
}

/** Content control `id`. Rejects with a `no_control` `ToolError` where the document has none. */
function controlNamed(session: WasmSession, id: string): ControlListed & { story: TextStory } {
    const found = controlsOf(session).find((control) => control.id === id);
    if (!found) {
        throw new ToolError(
            "no_control",
            `The document has no content control with the id ${id}: list_content_controls gives them.`,
        );
    }
    return found;
}

/** `listed`, as an answer gives it: without the story it's in. */
function answered({ story: _story, ...listed }: ControlListed & { story: TextStory }): ControlListed {
    return listed;
}

/** The content controls of a Word document's text, listed. */
export const wordprocessingListContentControls = defineTool({
    name: "list_content_controls",
    description:
        "Lists the content controls in a Word document's body text, its cells' and its text boxes', in the order " +
        "of their text: each one's id, what it holds, its title and tag, its lock, and where it is, as the " +
        "editing tools take it, with its text. A form's fields are usually content controls. read_text reads " +
        "the text they hold; a binding place of a template is one of list_bindings', not one of these.",
    input: z.strictObject({}),
    output: z.object({ controls: z.array(controlListed).describe("Each content control, in the order of its text.") }),
    errors: [],
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session) => ({ controls: controlsOf(session).map(answered) }),
});

/** What a new content control is: its kind, title, tag and lock. */
const controlGiven = z
    .strictObject({
        kind: z
            .enum(["richText", "plainText"])
            .default("richText")
            .describe("What it holds: `richText`, formatted text, or `plainText`, text in one format."),
        title: z.string().min(1).optional().describe("Its title, shown on its tab in Word."),
        tag: z.string().min(1).optional().describe("Its tag, a name code finds it by."),
        lock: z.enum(LOCKS).optional().describe(LOCKED),
    })
    .default({ kind: "richText" });

/** A new content control's markup, with id `id`. */
function controlOf(
    id: string,
    { kind, title, tag, lock }: z.output<typeof controlGiven>,
): { contentControl: ContentControl } {
    return {
        contentControl: {
            id,
            kind: kind === "plainText" ? { plainText: { multiLine: false } } : "richText",
            ...(title !== undefined ? { alias: title } : {}),
            ...(tag !== undefined ? { tag } : {}),
            ...(lock !== undefined ? { lock } : {}),
        },
    };
}

/** Text wrapped in a new content control, at the level `level` says: the engine's `wrapBlocks` or `wrapSpans`. */
function wrap<Name extends string>(name: Name, level: "block" | "span") {
    const blocks = level === "block";
    return defineTool({
        name,
        description:
            (blocks
                ? "Wraps the paragraphs and tables a range touches, whole, in a new content control"
                : "Wraps the text a range covers, within a paragraph or across several, in a new content control") +
            ", as one step to undo, as Word's Developer tab does: the range between `start` and `end`, or that " +
            "`quote` says, in the text `at` reaches, as read_text or find_text gives it. " +
            (blocks ? "wrap_spans wraps text within a paragraph." : "wrap_blocks wraps whole paragraphs.") +
            " Returns the control, as list_content_controls gives it.",
        input: z.strictObject({
            at: sectionTextPath,
            ...range,
            control: controlGiven.describe("What the control is. Absent for a rich text one, untitled."),
            ...WORD_TRACKING.input,
        }),
        output: z.object({ control: controlListed, ...WORD_TRACKING.output }),
        errors: [...SECTION_TEXT_ERRORS, ...RANGE_ERRORS],
        readOnly: false,
        docTypes: ["wordprocessing"],
        run: async (session, input, context) => {
            const { at, control } = input as { at: SectionTextPath; control: z.output<typeof controlGiven> };
            const revision = recording(session, context, trackAsked(input));
            const text = sectionTextAt(session, at);
            if (!text.story) throw new ToolError("no_text", `${capital(text.name)} is empty.`);
            const found = rangeIn(text.story, text.name, rangeGivenIn(input));
            const id = session.mintId();
            if (id === undefined) throw new Error("No document is open.");
            const markup = controlOf(id, control);
            const command: TextCommand = blocks
                ? { wrapBlocks: { range: found, markup } }
                : { wrapSpans: { range: found, markup } };
            execute(session, text.edit(command), revision);
            return { control: answered(controlNamed(session, id)), ...trackedBy(WORD_TRACKING, revision) };
        },
    });
}

/** Paragraphs and tables wrapped whole in a new content control: the engine's `wrapBlocks`. */
export const wordprocessingWrapBlocks = wrap("wrap_blocks", "block");

/** Text within paragraphs wrapped in a new content control: the engine's `wrapSpans`. */
export const wordprocessingWrapSpans = wrap("wrap_spans", "span");

/** A content control dissolved, what it holds kept: the engine's `unwrapMarkup`. */
export const wordprocessingUnwrap = defineTool({
    name: "unwrap_markup",
    description:
        "Takes a content control away, keeping what it holds where it is, as one step to undo, as Word's Remove " +
        "Content Control does. list_content_controls gives each one's id.",
    input: z.strictObject({
        control: z.string().describe("The control's id."),
        ...WORD_TRACKING.input,
    }),
    output: z.object({ ...WORD_TRACKING.output }),
    errors: ["no_control"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, input, context) => {
        const { control: id } = input as { control: string };
        const revision = recording(session, context, trackAsked(input));
        const { at } = controlNamed(session, id);
        execute(session, sectionTextAt(session, at).edit({ unwrapMarkup: { id } }), revision);
        return trackedBy(WORD_TRACKING, revision);
    },
});

/** A content control's title, tag or lock set: the engine's `setMarkup`. */
export const wordprocessingSetMarkup = defineTool({
    name: "set_markup",
    description:
        "Sets a content control's title, tag or lock, as one step to undo, as Word's Content Control Properties " +
        "do: each given, `null` taking it away, the rest as they are, and what it holds as it is. Track Changes " +
        "records none of these, as Word records none. list_content_controls gives each one's.",
    input: z
        .strictObject({
            control: z.string().describe("The control's id."),
            title: z.string().min(1).nullable().optional().describe("Its title, shown on its tab in Word."),
            tag: z.string().min(1).nullable().optional().describe("Its tag, a name code finds it by."),
            lock: z.enum(LOCKS).optional().describe(LOCKED),
        })
        .refine((given) => ["title", "tag", "lock"].some((key) => key in given), {
            message: "Give `title`, `tag` or `lock`.",
        }),
    output: z.object({ control: controlListed }),
    errors: ["no_control"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, input) => {
        const {
            control: id,
            title,
            tag,
            lock,
        } = input as {
            control: string;
            title?: string | null;
            tag?: string | null;
            lock?: ContentControlLock;
        };
        const { at, story } = controlNamed(session, id);
        const { control: was } = controlRangesIn(story).get(id)!;
        const control: ContentControl = { ...was };
        if (title === null) delete control.alias;
        else if (title !== undefined) control.alias = title;
        if (tag === null) delete control.tag;
        else if (tag !== undefined) control.tag = tag;
        if (lock !== undefined) control.lock = lock;
        execute(session, sectionTextAt(session, at).edit({ setMarkup: { id, markup: { contentControl: control } } }));
        return { control: answered(controlNamed(session, id)) };
    },
});
