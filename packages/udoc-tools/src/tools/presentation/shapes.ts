import type { ShapeGroup, ShapeNode, WasmSession } from "@docmentis/udoc-wasm";

import { ToolError } from "../../error.ts";
import { findShape } from "../../shapes.ts";
import { slideNamed } from "./slides.ts";

/**
 * The shape `id` on slide `slide`, with the groups it's in, outermost first:
 * the slide's shape tree's root, then any it's in on the slide. Rejects with a
 * `no_slide` `ToolError` for a slide there isn't, and a `no_shape` one for a
 * shape it hasn't.
 */
export function shapeOn(session: WasmSession, slide: string, id: string): { node: ShapeNode; groups: ShapeGroup[] } {
    slideNamed(session, slide);
    const tree = session.presentation.model.shapeTree({ slide }).dump();
    const found = tree && "group" in tree.root ? findShape(tree.root.group, id) : undefined;
    if (!found) throw new ToolError("no_shape", `Slide ${slide} has no shape with the id ${id}.`);
    return found;
}

/**
 * `ids`, checked against slide `slide`'s shapes, a group's included: each
 * once, in the order given. Rejects as `shapeOn` does, naming every shape the
 * slide hasn't.
 */
export function shapesOn(session: WasmSession, slide: string, ids: readonly string[]): string[] {
    slideNamed(session, slide);
    const tree = session.presentation.model.shapeTree({ slide }).dump();
    const root = tree && "group" in tree.root ? tree.root.group : undefined;
    const unknown = ids.filter((id) => !root || !findShape(root, id));
    if (unknown.length > 0) {
        throw new ToolError("no_shape", `Slide ${slide} has no shape with the id ${unknown.join(", ")}.`);
    }
    return [...new Set(ids)];
}
