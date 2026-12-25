import type { GuideSource } from "../guide.ts";

export const animations: GuideSource = {
    name: "animations",
    description:
        "Before you animate shapes or text, set slides' transitions, or time a presentation to play by itself.",
    docTypes: ["presentation"],
    readOnly: false,
    text: [
        "# Animations and transitions",

        "A transition is how the slide show arrives at a slide; an animation is what a shape does once the slide is " +
            "there. Read what there is first: read_slides gives each slide's transition, read_animations what " +
            "each slide plays and at which click.",

        "## You can't see them play",

        "A slide you render has everything on it, whatever comes in later. So check an edit by the `click`, the " +
            "`start` and the order its answer gives, and tell the person to play the slide to see it.",

        "## Keep it plain",

        "Animate to pace what's said, not to decorate. Unless you're asked for more, one quiet transition for the " +
            "whole presentation, such as `fade` or `push`, set on every slide in one patch_slide_transition; and " +
            "one entrance, such as `fade`, `appear` or `wipe`, alike on slides alike, half a second or so long. " +
            "Leave a title on the slide from the start.",

        "## Order and clicks",

        "The show plays a slide's animations in order. One that starts `onClick` waits for a click; `withPrevious` " +
            "plays along with the one before it, and `afterPrevious` once that ends. `delay` waits after that.",

        "- **Points one by one**: create_animations on the shape of the text, `textBuild` `byParagraph`. Each " +
            "paragraph takes a click, and those under it come with it.\n" +
            "- **Things that belong together**, a picture and its caption: give both to one create_animations, and " +
            "they come in at one click.\n" +
            "- **One after another without a click**: a create_animations each, the first `onClick` and the rest " +
            "`afterPrevious`.\n" +
            "- **On the slide already, then gone**: an `exit`. **Swapped for another**: the exit `onClick`, and the " +
            "other's entrance `withPrevious`.\n" +
            "- **At a click on a shape**, a question that shows its answer: animate the answer, then " +
            "set_animation_trigger with the question's shape.",

        "To change what's there, replace_animations has a shape play one thing and nothing else, " +
            "set_animation_preset changes what an animation plays and keeps its timing, and patch_animations changes " +
            "its timing. create_animations adds to what a shape plays: on one that comes in already, a second " +
            "entrance is most likely a mistake.",

        "## A show that runs by itself",

        "Give the slides `advanceAfter`, long enough to read each, and `advanceOnClick` false where a click isn't to " +
            "skip on. Such a slide starts its animations that wait for a click by itself, spread over that time, and " +
            "moves on once they've played, so leave them `onClick`.",
    ].join("\n\n"),
};
