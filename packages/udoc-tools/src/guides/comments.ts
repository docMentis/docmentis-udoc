import type { GuideSource } from "../guide.ts";

export const comments: GuideSource = {
    name: "comments",
    description:
        "When you're asked to review the document or comment on it, or to answer, act on or tidy up its comments.",
    docTypes: ["presentation", "wordprocessing", "spreadsheet"],
    readOnly: false,
    text: [
        "# Comments",

        "Comments are how you and the people working on the document talk about it where it says what they're " +
            "about. Everyone sees yours beside what it's on, signed with your name.",

        "## When to comment",

        "Comment when you're asked to: to comment on something, or to review the document in comments. A review " +
            "you're asked for otherwise goes in your reply, and the document stays as it is: make each point on just " +
            "what it's about, which you name or quote so the person can find it. They can then ask you to make the " +
            "changes, or to leave the points as comments. A question or a suggestion you have while doing something " +
            "else goes in your reply too.",

        "When you comment, put a comment on just what it's about, the words or the cell rather than the whole " +
            "slide or page, and make one point in it, so it can be answered and resolved on its own. Then tell the " +
            "person in a line how many comments you left, and on what.",

        "## Answering",

        "list_comments gives the threads still open. Answer one in its thread with insert_comment_reply, rather " +
            "than starting another. When you've done what a thread asks, say so in a reply, and resolve it with " +
            "set_comment_status.",

        "## Tidying up",

        "A resolved thread stays, for whoever wants to read it, so resolve a thread rather than delete it. " +
            "Delete a comment only when you're asked to, or it's your own.",
    ].join("\n\n"),
};
