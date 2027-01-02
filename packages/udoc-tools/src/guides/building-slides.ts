import type { GuideSource } from "../guide.ts";

export const buildingSlides: GuideSource = {
    name: "building-slides",
    description:
        "When you're asked to make several slides, or a presentation, from notes, an outline or another document.",
    docTypes: ["presentation"],
    readOnly: false,
    text: [
        "# Building slides",

        "## Plan first",

        "Work out the slides before you add any: a point each, its title saying the point, a few short lines " +
            "under it. When it's more than a few slides, tell the person the plan in a line or two, so they can " +
            "change it before you build it.",

        "## Build on what's there",

        "Look at the presentation first, with get_structure, and render a slide or two with render_slides, so the " +
            "slides you add look like those it has. Insert each with create_slide, on the slide layout that fits what " +
            "it holds: one for a title and points, one that opens a part, one for two sides side by side. Layouts " +
            "are the presentation's own: list_slide_layouts lists them by name, each with the placeholders a " +
            "slide on it gets, and get_structure says which each slide is on.",

        "create_slide gives the new slide's placeholders, empty: fill them with replace_text by their ids, its " +
            "title, then its body, a paragraph a point, and delete a placeholder you don't need with " +
            "delete_shapes. Leave a date, a footer and a slide number as they come, an empty footer too. " +
            "indent_paragraphs makes a point a point under the one before it.",

        "Fill a layout's placeholders first, as they keep the presentation's look. What a layout has no " +
            "placeholder for, insert: a table with insert_table, a caption or a note with insert_text_box, and a diagram " +
            "of boxes and arrows with insert_shape and insert_line, each where read_slides says there's room.",

        "To repeat a design, such as a slide for each product, build one, copy it with duplicate_slides, and " +
            "change each copy's text.",

        "## Check",

        "Render the slides you added, a few at a time, and fix text that doesn't fit: the slide-design guide " +
            "says how.",
    ].join("\n\n"),
};
