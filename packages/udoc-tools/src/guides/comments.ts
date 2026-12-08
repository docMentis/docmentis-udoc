import type { GuideSource } from "../guide.ts";

export const comments: GuideSource = {
    name: "comments",
    description: "When you're asked to review the document, or to answer, act on or tidy up its comments.",
    docTypes: ["presentation", "wordprocessing", "spreadsheet"],
    readOnly: false,
    text: [
        "# Comments",

        "Comments are how you and the people working on the document talk about it where it says what they're " +
            "about. Everyone sees yours beside what it's on, signed with your name.",

        "## When to comment",

        "Comment rather than edit where a change is the author's to decide: a question, a suggestion, a doubt " +
            "about a fact, a review you were asked for. Put a comment on just what it's about, the words or the " +
            "cell rather than the whole slide or page, and make one point in it, so it can be answered and resolved " +
            "on its own. After a review, tell the person in a line how many comments you left, and on what.",

        "## Answering",

        "list_comments gives the threads still open. Answer one in its thread with add_comment_reply, rather " +
            "than starting another. When you've done what a thread asks, say so in a reply, and resolve it with " +
            "set_comment_resolved.",

        "## Tidying up",

        "A resolved thread stays, for whoever wants to read it, so resolve a thread rather than delete it. " +
            "Delete a comment only when you're asked to, or it's your own.",
    ].join("\n\n"),
};
