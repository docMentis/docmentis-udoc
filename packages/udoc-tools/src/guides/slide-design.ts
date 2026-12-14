import type { GuideSource } from "../guide.ts";

export const slideDesign: GuideSource = {
    name: "slide-design",
    description:
        "Before you change how slides look: where shapes sit, their colors and fonts, a slide's layout, or text " +
        "that doesn't fit.",
    docTypes: ["presentation"],
    readOnly: false,
    text: [
        "# Slide design",

        "A slide looks right when it keeps to its presentation: its slide layouts, its theme's colors and fonts, " +
            "and the places its placeholders give text. Work with them rather than over them.",

        "## Look before and after",

        "read_slides says what's on a slide and where, not how it looks. Render a slide with render_slides before " +
            "you change how it looks, and again after, and fix what you see: text running out of its box or off " +
            "the slide, shapes that overlap and shouldn't, a gap where something was deleted. Render the slides " +
            "you're working on, not all of them: a picture costs as much as some 800 tokens of text. To see a " +
            "shape or a text closer, render_shapes and render_text crop to it.",

        "## Use the layouts",

        "A slide's layout places its title, its body and the like, so slides on one layout look alike. To arrange " +
            "a slide another way, put it on another layout with set_slide_layout rather than moving its " +
            "placeholders one by one, and leave placeholders where their layout puts them unless you're asked to " +
            "move them. list_slide_layouts lists the layouts there are, and get_structure the one each slide is on. " +
            "A slide's background is its layout's too: give slides one of their own with set_slide_background, " +
            "alike on slides alike, and `layout` gives them their layout's back.",

        "## Keep to the theme",

        "Give colors as the theme's, such as `accent1` or `text1`, rather than as `#RRGGBB`: they match the rest " +
            "of the presentation, and follow the theme if it changes. A placeholder's text takes its font, size " +
            "and color from its layout: to take back a change to them, clear it with clear_character_properties " +
            "rather than setting what you think it was.",

        "## Make text fit",

        "Text too long for its shape overflows it, shrinks, or grows the shape, as " +
            "patch_shape_text_body_properties sets. read_slides gives each shape's text its `fit`, as an edit of the " +
            "text does in its answer: how tall it " +
            "is, the `room` its shape holds it in, and how far autofit shrinks it; a text taller than its room " +
            "runs out of its shape. Where you wrote the text, shorten it first: a slide carries " +
            "a few short points, and detail can go in the speaker notes. Where the text is the person's, ask " +
            "before cutting it. Only then make the shape larger with set_shape_transform, or the text smaller, alike on " +
            "slides alike.",

        "## Line things up",

        "Positions are in points from the slide's upper left, and read_slides gives the slide's size. Shapes " +
            "that belong together share an edge or a center, and keep the margins the placeholders keep from the " +
            "slide's edges. What's on several slides, such as a caption or a logo, sits in the same place on each. " +
            "read_slides gives the shapes a slide's layout and master put on it, such as a logo or a band, " +
            "marked `from`: keep the slide's own clear of them.",
    ].join("\n\n"),
};
