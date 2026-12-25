import type { UDocType } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { animations } from "./guides/animations.ts";
import { buildingSlides } from "./guides/building-slides.ts";
import { comments } from "./guides/comments.ts";
import { slideDesign } from "./guides/slide-design.ts";
import { templates } from "./guides/templates.ts";
import { wordStyles } from "./guides/word-styles.ts";
import type { ToolListOptions } from "./list.ts";

/** A guide as a host offers it to a model: its name, and when to read it. */
export interface Guide {
    /** Its name: lowercase words joined by `-`, such as `slide-design`. */
    readonly name: string;
    /** When to read it, written for the model, such as before changing how slides look. */
    readonly description: string;
}

/** A guide, with what it says and the documents it's for. */
export interface GuideSource extends Guide {
    /** The doc types it's for. */
    readonly docTypes: readonly UDocType[];
    /** Whether it's for an agent whose tools only read, as well as one whose tools edit. */
    readonly readOnly: boolean;
    /** What it says, as markdown, under a heading of its own. */
    readonly text: string;
}

/** Every guide, in the order a model is offered them, each by a name of its own. */
export const GUIDES: readonly GuideSource[] = [
    slideDesign,
    buildingSlides,
    animations,
    wordStyles,
    comments,
    templates,
];

/**
 * The guides for a document of `docType`, for a host to offer a model with the
 * tools `listTools` lists, given the same `options`: each on doing a kind of
 * task well here, across the tools, by its name and when to read it, for
 * {@link readGuide} to give whole when the model asks for it. Needs no session.
 */
export function listGuides(docType: UDocType, options: ToolListOptions = {}): Guide[] {
    return GUIDES.filter(
        (guide) => guide.docTypes.includes(docType) && (options.readOnly !== true || guide.readOnly),
    ).map(({ name, description }) => ({ name, description }));
}

/**
 * What the guide named `name` says, as markdown. Throws a `UDocError` for a
 * name no guide has. Needs no session.
 */
export function readGuide(name: string): string {
    const guide = GUIDES.find((candidate) => candidate.name === name);
    if (guide === undefined) {
        const names = GUIDES.map((candidate) => `\`${candidate.name}\``).join(", ");
        throw new UDocError("notFound", `There is no guide \`${name}\`. The guides: ${names}.`);
    }
    return guide.text;
}
