import type { Comment, WasmSession } from "@docmentis/udoc-wasm";

import { ToolError } from "../../error.ts";

/** The document's comments, every reply among them: none for a document without. */
export function documentComments(session: WasmSession): Comment[] {
    return session.wordprocessing.model.comments.dump()?.comments ?? [];
}

/** Comment `id`. Rejects with a `no_comment` `ToolError` for one the document hasn't. */
export function documentComment(session: WasmSession, id: string): Comment {
    const found = documentComments(session).find((comment) => comment.id === id);
    if (!found)
        throw new ToolError("no_comment", `The document has no comment with the id ${id}: list_comments gives them.`);
    return found;
}

/** The thread comment `id` is in: the id of the comment that opens it. Rejects as `documentComment` does. */
export function documentThread(session: WasmSession, id: string): string {
    return documentComment(session, id).replyTo ?? id;
}
