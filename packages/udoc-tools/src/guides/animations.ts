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
            "each slide plays and at which click, both for the slides numbered `from` to `to`.",

        "## You can't see them play",

        "A slide you render has everything on it, whatever comes in later. So check an edit by the order its answer " +
            "gives, the `click` each plays at and when it starts, `at`, in seconds from that click, and tell the " +
            "person to play the slide to see it.",

        "## Keep it plain",

        "Animate to pace what's said, not to decorate. Unless you're asked for more, one quiet transition for the " +
            "whole presentation, such as `fade` or `push`, set on every slide in one patch_slide_transition; and " +
            "one entrance, such as `fade`, `appear` or `wipe`, alike on slides alike, half a second or so long. " +
            "Leave a title on the slide from the start.",

        "## Order and clicks",

        "The show plays a slide's animations in order. One that starts `onClick` waits for a click; `withPrevious` " +
            "plays together with the one before it, and `afterPrevious` once all those together have ended, " +
            "but one that `repeats` for `seconds` or until something counts as played once. `delay` " +
            "waits after that, and those that play together all count it from the same moment: one that waits 1 second " +
            "and one `withPrevious` it that waits 3 start 2 seconds apart.",

        "- **Points one by one**: create_animations on the shape of the text, `textBuild` `byParagraph`. Each " +
            "paragraph takes a click, and those under it come with it. `textBackwards` counts down, the last first, and `textAdvanceAfter` " +
            "has them follow one another without the clicks. The text's shape, where it has a fill or an outline, takes the first " +
            "click by itself: with `textWithShape` false it's there already. For each to dim as the next comes in, " +
            "`afterEffect` `{ dim }`, in a color that still reads on the slide.\n" +
            "- **Things that belong together**, a picture and its caption: give both to one create_animations, and " +
            "they come in at one click.\n" +
            "- **One after another without a click**: a create_animations each, the first `onClick` and the rest " +
            "`afterPrevious`.\n" +
            "- **On the slide already, then gone**: an `exit`. **Swapped for another**: the exit `onClick`, and the " +
            "other's entrance `withPrevious`.\n" +
            "- **At a click on a shape**, a question that shows its answer: animate the answer, then " +
            "set_animation_trigger with the question's shape. A click anywhere else moves the show on without it.\n" +
            "- **Turned another color**: the emphasis `fillColor`, `fontColor` or `lineColor`, with `color`.\n" +
            "- **Larger, turned, faded, or in another font**: the emphasis `growShrink`, `spin`, `transparency`, " +
            "`changeFont`, `changeFontSize` or `changeFontStyle`, with `setting` for how much, or which.\n" +
            "- **Typed out**, a word or a letter after another: an entrance on the shape of the text, `appear` or " +
            "`fade`, with `textUnit`. Keep it to a few words, or `lasts` in the answer runs long. Deleted again: the " +
            "exit `disappear` by letter, `backwards`.\n" +
            "- **There and back**, a pulse or a sway: `autoReverse`, which plays it back again and takes as long again. " +
            "Leave it off an entrance or an exit: what comes in would go out again.\n" +
            "- **Landing with a bounce**: an `easing` with `bounce`, 30 to 50, on what moves, turns or grows, such as " +
            "`flyIn`. Give it a `duration` of a second or more, or it's over before it's seen. Keep it for a light tone.\n" +
            "- **Along a path**: a `path` takes the shape from where it sits, most of them a quarter of the slide on, " +
            "or round and back. Its answer's `moves` says where to, and `offSlide` that it leaves the slide: give it a " +
            "`path` that stays on it, or tell the person.\n" +
            "- **To a certain place**, or by a way of your own: the path `custom`, with `path`. Its points are how far " +
            "from where the shape stands it goes, so to send a shape to another's place, take the difference of their " +
            "boxes, and bring it to the front with reorder_shapes, or it goes behind what's in front of it. `backwards` " +
            "brings it from there to where it stands. People see it stand there until then, so have it `appear` at " +
            "the same click.\n" +
            "- **On from there at the next click**: another path sets out from where the shape stands too, and the " +
            "shape jumps back first, unless its `from` is where the one before ended, its `moves`. Its points still " +
            "count from where the shape stands.",

        "To change what's there, replace_animations has a shape play one thing and nothing else, " +
            "set_animation_preset changes what an animation plays and keeps its timing, and patch_animations changes " +
            "its timing, its easing, what its text plays by, what becomes of its shape after it, its color, its setting and its path. create_animations adds to what a shape plays: on one that comes in already, a second " +
            "entrance is most likely a mistake.",

        "## A show that runs by itself",

        "Give the slides `advanceAfter`, long enough to read each, and `advanceOnClick` false where a click isn't to " +
            "skip on. Such a slide starts its animations that wait for a click by itself, spread over that time, and " +
            "moves on once they've played, so leave them `onClick`. The show then ends after the last slide: for a screen " +
            "that plays on, have it start again with patch_slide_show.",
    ].join("\n\n"),
};
