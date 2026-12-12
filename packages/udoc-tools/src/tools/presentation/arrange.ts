import type { ShapeNode, WasmSession } from "@docmentis/udoc-wasm";
import type * as z from "zod";

import { ToolError } from "../../error.ts";
import { findShape } from "../../shapes.ts";
import { type ShapesAt, siblingsIn, shapesIn } from "../drawing/shape/office.ts";
import { treeAt } from "./address.ts";
import { presentationShapes } from "./shapes.ts";

/** What a tool arranging shapes on a slide takes: where they are, and their ids. */
export const arranged = presentationShapes.address;

/** The address a tool arranging shapes on a slide takes, as given. */
export type Arranged = z.output<z.ZodObject<typeof arranged>>;

/** The codes of the `ToolError`s finding shapes on a slide rejects with. */
export const ARRANGED_ERRORS = presentationShapes.errors;

/**
 * The shapes `input` names on a slide or its notes page, all side by side in
 * one group or on the page outside any, as the commands arranging shapes take
 * them. Rejects as `siblingsIn` does, and with a `few_shapes` `ToolError` for
 * fewer than `least`.
 */
export function siblingsOf(session: WasmSession, input: Arranged, least = 1, doing = "") {
    const at = shapesIn(session, presentationShapes, input);
    const siblings = siblingsIn(at);
    if (siblings.ids.length < least) {
        throw new ToolError("few_shapes", `Give at least ${least} shapes ${doing}.`);
    }
    return { ...siblings, at, parent: siblings.tree.shapes[0]?.parent };
}

/**
 * The shape `id` where `input` is, with the groups it's in, outermost first:
 * the root's, then any on the page. Undefined for one it hasn't.
 */
export function placedIn(session: WasmSession, input: Arranged, id: string) {
    const tree = treeAt(session, input.at[0]).tree;
    const root = tree && "group" in tree.root ? tree.root.group : undefined;
    return root && findShape(root, id);
}

/** Whether the shapes are on their page outside any group: the root's children. */
export function onThePage(session: WasmSession, input: Arranged, parent: string | undefined): boolean {
    const tree = treeAt(session, input.at[0]).tree;
    return !!tree && "group" in tree.root && tree.root.group.id === parent;
}

/** The nodes `at` holds, by id. */
export function nodesOf(at: ShapesAt): { id: string; node: ShapeNode; name: string }[] {
    return at.trees.flatMap((tree) => tree.shapes.map(({ id, node, name }) => ({ id, node, name })));
}
