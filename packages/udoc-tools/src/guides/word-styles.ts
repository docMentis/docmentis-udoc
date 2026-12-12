import type { GuideSource } from "../guide.ts";

export const wordStyles: GuideSource = {
    name: "word-styles",
    description: "Before you add headings, lists or new text to a Word document, or change how its text looks.",
    docTypes: ["wordprocessing"],
    readOnly: false,
    text: [
        "# Styles in a Word document",

        "A Word document keeps its look by its paragraph styles: `heading 1` and `heading 2` for its headings, " +
            "`List Bullet` and `List Number` for its lists, `Normal` for its body text, or styles of its own. " +
            "read_text says which style each paragraph is in, and list_styles what each style sets and how much " +
            "text is in it. Its look, its outline and its table of contents follow them, so work with its styles " +
            "rather than formatting text by hand.",

        "## New text",

        "Text you insert takes the format where it goes. Give a new paragraph a `style` with insert_text or " +
            "replace_text, the one the paragraphs like it are in, so a new heading is a heading and not bold " +
            "text. A style the document doesn't have gets an error that lists those it has.",

        "## How text looks",

        "Changing how every heading or all the body text looks is a change to a style, which no tool makes yet: " +
            "say so, rather than formatting each paragraph. Format text by hand, with " +
            "patch_character_properties, for what's its own: a word in bold or italics, a link. " +
            "read_text_properties says how text is formatted, and which of it is set by hand, its `set`, beside " +
            "what its style gives. " +
            "apply_paragraph_style clears what's set by hand on the paragraphs it touches, so set a paragraph's " +
            "style first, and what's its own after.",

        "## Lists",

        "A list is paragraphs in a list style, such as `List Bullet` or `List Number`: apply_paragraph_style puts " +
            "paragraphs in one, and indent_paragraphs moves an item a level in or out.",
    ].join("\n\n"),
};
