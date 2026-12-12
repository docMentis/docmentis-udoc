import type { TextCommand, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { capital, range, rangeIn } from "../../address.ts";
import { executeAll } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { commentedRange, commentMarksIn, readUnits } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { RANGE_ERRORS, rangeGivenIn } from "../drawing/text/office.ts";
import { SECTION_TEXT_ERRORS, type SectionTextPath, sectionTextAt, sectionTextPath, textsIn } from "./address.ts";

/** The field naming the comment whose marks a tool writes. */
const comment = z.string().describe("The comment's id, as list_comments gives it.");

/** Where comment `id`'s marks are in the document's body texts: each text holding one, and which. */
function marksOf(session: WasmSession, id: string): { at: SectionTextPath; start: boolean; end: boolean }[] {
    const { model } = session.wordprocessing;
    const found: { at: SectionTextPath; start: boolean; end: boolean }[] = [];
    for (const section of model.root.sectionIds()) {
        const body = model.root.section(section).story();
        if (!body) continue;
        for (const { at, story } of textsIn(body, [{ section }])) {
            const { starts, ends } = commentMarksIn(story);
            if (starts.has(id) || ends.has(id)) found.push({ at, start: starts.has(id), end: ends.has(id) });
        }
    }
    return found;
}

/** Comment `id` of the document. Rejects with a `no_comment` `ToolError` where it has none. */
function commentNamed(session: WasmSession, id: string): void {
    const comments = session.wordprocessing.model.comments.dump()?.comments ?? [];
    if (!comments.some((one) => one.id === id)) {
        throw new ToolError("no_comment", `The document has no comment with the id ${id}: list_comments gives them.`);
    }
}

/** What a mark tool says it refuses: a comment whose range has the mark it would write already. */
function hasMark(id: string, which: string): ToolError {
    return new ToolError(
        "has_range",
        `Comment ${id}'s range has its ${which} already: delete_comment_range takes its marks out first.`,
    );
}

/** The text comment `id`'s marks bracket in the text `at` reaches, as list_comments quotes it. */
function quoteOf(session: WasmSession, at: SectionTextPath, id: string): string {
    const story = sectionTextAt(session, at).story;
    const marked = story && commentedRange(story, id);
    return story && marked ? readUnits(story).slice(marked.start, marked.end).join("") : "";
}

/** `command`, on the text `at` reaches. */
function onText(session: WasmSession, at: SectionTextPath, command: TextCommand): UDocCommand {
    return sectionTextAt(session, at).edit(command);
}

/** A comment's range put around text: the engine's `insertCommentRange`. */
export const wordprocessingInsertCommentRange = defineTool({
    name: "insert_comment_range",
    description:
        "Puts a comment of a Word document on text, as one step to undo: its marks around the text between " +
        "`start` and `end`, or that `quote` says, in the text `at` reaches, a section's body or a cell's, as " +
        "read_text or find_text gives it. For a comment on no text, as one whose text was deleted is, or one " +
        "delete_comment_range took off its text to move it. insert_comment opens a new thread.",
    input: z.strictObject({ at: sectionTextPath, ...range, comment }),
    output: z.object({ quote: z.string().describe("The text it's on now.") }),
    errors: [...SECTION_TEXT_ERRORS, ...RANGE_ERRORS, "no_comment", "has_range"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, input) => {
        const { at, comment: id } = input as { at: SectionTextPath; comment: string };
        commentNamed(session, id);
        if (marksOf(session, id).length > 0) throw hasMark(id, "marks");
        const text = sectionTextAt(session, at);
        if (!text.story) throw new ToolError("no_text", `${capital(text.name)} is empty.`);
        const found = rangeIn(text.story, text.name, rangeGivenIn(input));
        executeAll(session, [onText(session, at, { insertCommentRange: { range: found, comment: id } })]);
        return { quote: quoteOf(session, at, id) };
    },
});

/** The fields of a tool that writes one of a comment's marks: where, and whose. */
const marking = {
    at: sectionTextPath,
    offset: z.int().min(0).describe("Where the mark goes in that text, as read_text gives offsets."),
    comment,
};

/** One end of a comment's range written, whose other end stands in another text: `insertCommentRangeStart` or `…End`. */
function insertCommentRangeMark<Name extends string>(name: Name, which: "start" | "end") {
    const other = which === "start" ? "end" : "start";
    return defineTool({
        name,
        description:
            `Puts the ${which} of a Word document's comment's range at a place in text, as one step to undo, a ` +
            `section's body or a cell's: for a range whose ${other} stands in another text, which ` +
            `insert_comment_range_${other} puts there. For a range in one text, insert_comment_range puts both. ` +
            `A comment whose range has its ${which} already is refused: delete_comment_range takes its marks out.`,
        input: z.strictObject(marking),
        output: z.object({}),
        errors: [...SECTION_TEXT_ERRORS, "bad_range", "no_comment", "has_range"],
        readOnly: false,
        docTypes: ["wordprocessing"],
        run: async (session, input) => {
            const { at, offset, comment: id } = input as { at: SectionTextPath; offset: number; comment: string };
            commentNamed(session, id);
            if (marksOf(session, id).some((marks) => marks[which])) throw hasMark(id, which);
            const text = sectionTextAt(session, at);
            if (!text.story) throw new ToolError("no_text", `${capital(text.name)} is empty.`);
            const units = readUnits(text.story).length;
            if (offset > units) {
                throw new ToolError(
                    "bad_range",
                    `${capital(text.name)} ends at ${units}, before ${offset}: read_text gives its offsets.`,
                );
            }
            const command: TextCommand =
                which === "start"
                    ? { insertCommentRangeStart: { at: { offset }, comment: id } }
                    : { insertCommentRangeEnd: { at: { offset }, comment: id } };
            executeAll(session, [onText(session, at, command)]);
            return {};
        },
    });
}

/** A comment's range's start written: the engine's `insertCommentRangeStart`. */
export const wordprocessingInsertCommentRangeStart = insertCommentRangeMark("insert_comment_range_start", "start");

/** A comment's range's end written: the engine's `insertCommentRangeEnd`. */
export const wordprocessingInsertCommentRangeEnd = insertCommentRangeMark("insert_comment_range_end", "end");

/** A comment taken off its text, staying in its thread: the engine's `deleteCommentRange`. */
export const wordprocessingDeleteCommentRange = defineTool({
    name: "delete_comment_range",
    description:
        "Takes a Word document's comment off the text it's on, as one step to undo: its marks out of every text " +
        "they're in, the comment and its replies staying, on no text. insert_comment_range puts it on other " +
        "text; delete_comments deletes it.",
    input: z.strictObject({ comment }),
    output: z.object({}),
    errors: ["no_comment", "no_range"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, input) => {
        const { comment: id } = input as { comment: string };
        commentNamed(session, id);
        const marks = marksOf(session, id);
        if (marks.length === 0) throw new ToolError("no_range", `Comment ${id} is on no text.`);
        executeAll(
            session,
            marks.map(({ at }) => onText(session, at, { deleteCommentRange: { comment: id } })),
        );
        return {};
    },
});
