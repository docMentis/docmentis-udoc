import type {
    Comment,
    CommentCommand,
    CommentDraft,
    UDocCommand,
    UDocOutcome,
    WasmSession,
} from "@docmentis/udoc-wasm";
import type * as z from "zod";

import { ToolError } from "../../../error.ts";
import { addressIn } from "../text/office.ts";

/**
 * How an Office document of one doc type holds its comments, which the
 * comment tools, each defined once, act on alike: as the engine's comments
 * are one model, each doc type inserting, answering and deleting them with
 * commands of its own, alike but for where they are.
 */
export interface OfficeComments<
    Address extends z.ZodRawShape = z.ZodRawShape,
    Code extends string = string,
    Anchor extends z.ZodRawShape = z.ZodRawShape,
    AnchorCode extends string = string,
    On extends z.ZodRawShape = z.ZodRawShape,
> {
    /** Its doc type. */
    readonly docType: "presentation" | "wordprocessing" | "spreadsheet";
    /** The fields of a tool's input that say where comments are: none where the document holds them all. */
    readonly address: Address;
    /** Where comments are, as a description says it: `on a slide`, or nothing. */
    readonly where: string;
    /** The codes of the `ToolError`s finding where comments are rejects with. */
    readonly errors: readonly Code[];
    /** The comments `address` names. Rejects with a `ToolError` for a place there isn't. */
    commentsAt(session: WasmSession, address: z.infer<z.ZodObject<Address>>): CommentsAt;

    /** The fields of `insert_comment`'s input that say what a comment is on, and where that is. */
    readonly anchor: Anchor;
    /** The codes of the `ToolError`s finding what a comment is on, and where, rejects with. */
    readonly anchorErrors: readonly AnchorCode[];
    /** What a comment goes on, as `insert_comment`'s description says it, a sentence or two. */
    readonly commenting: string;
    /**
     * The command inserting a comment on what `input`, `insert_comment`'s, says
     * it's on, by its anchor. Rejects with a `ToolError` for something there
     * isn't, before any comment is drafted.
     */
    inserting(session: WasmSession, input: object): (comment: CommentDraft) => UDocCommand;

    /** The order `list_comments` lists threads in, as its description says it, and where they are. */
    readonly listed: string;
    /** What a thread is on, as `list_comments`'s description says it. */
    readonly said: string;
    /** The fields of a thread `list_comments` lists that say what it's on. */
    readonly on: On;
    /** Every thread, in the order `list_comments` lists them. */
    threads(session: WasmSession): Threads<z.infer<z.ZodObject<On>>>;
}

/** The comments in one place, and the commands on them. */
export interface CommentsAt {
    /** Every comment there, replies among them. */
    readonly comments: readonly Comment[];
    /** Where they are, as a message starts saying it: `Slide s1`, `The document`. */
    readonly name: string;
    /** The command adding `comment` to thread `thread`. */
    reply(thread: string, comment: CommentDraft): UDocCommand;
    /** The command running `command` on comment `id`. */
    edit(id: string, command: CommentCommand): UDocCommand;
    /** The command deleting comments `ids`, a thread's replies with it. */
    delete(ids: readonly string[]): UDocCommand;
}

/** Every thread in a document, and every comment, replies among them. */
export interface Threads<On> {
    /** Each comment that opens a thread, in order, with what it's on, read once it's asked for. */
    readonly opening: readonly { readonly comment: Comment; on(): On }[];
    /** Every comment, replies among them. */
    readonly comments: readonly Comment[];
}

/** The comments `input` names, by its fields of `office`'s address. Rejects as `office.commentsAt` does. */
export function commentsIn(session: WasmSession, office: OfficeComments, input: object): CommentsAt {
    return office.commentsAt(session, addressIn(office, input));
}

/**
 * The id of the thread comment `id` in `at` is in: of the comment that opens
 * it, its own for one that does. Rejects with a `no_comment` `ToolError` for
 * a comment there isn't.
 */
export function threadIn(at: CommentsAt, id: string): string {
    const found = at.comments.find((comment) => comment.id === id);
    if (!found) throw noComment(at, [id]);
    return found.replyTo ?? id;
}

/** A `no_comment` `ToolError` for comments `ids`, which `at` hasn't. */
export function noComment(at: CommentsAt, ids: readonly string[]): ToolError {
    return new ToolError(
        "no_comment",
        `${at.name} has no comment with the id ${ids.join(", ")}: list_comments gives them.`,
    );
}

/** `office`'s place for comments, as a description says it after what they are: ` on a slide`, or nothing. */
export function whereSaid(office: OfficeComments): string {
    return office.where ? ` ${office.where}` : "";
}

/** The ids of the comments `outcome` says were inserted or deleted: none where it says nothing of them. */
export function commentIds(outcome: UDocOutcome | undefined, what: "commentsInserted" | "commentsDeleted"): string[] {
    const result = outcome ? (Object.values(outcome)[0] as unknown) : undefined;
    if (typeof result !== "object" || result === null || !(what in result)) return [];
    return (result as Record<typeof what, { ids: string[] }>)[what].ids;
}
