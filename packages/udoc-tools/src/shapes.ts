import type { ShapeGraphicData, ShapeNode, ShapeNonVisualProperties, ShapeTree, TextBody } from "@docmentis/udoc-wasm";

/**
 * A shape in a shape tree, whatever its kind: its id, its non-visual
 * properties, its text where it has any, and a graphic frame's graphic, such
 * as a table.
 */
export interface AnyShape {
    readonly id: string;
    readonly nonVisual: ShapeNonVisualProperties;
    readonly textBody: TextBody | null;
    readonly graphic?: ShapeGraphicData;
}

/** Each shape in `tree`, in tree order, each group before what's in it: the root's children and theirs. */
export function* shapesOf(tree: ShapeTree): Generator<AnyShape> {
    if ("group" in tree.root) yield* within(tree.root.group.children);
}

function* within(nodes: readonly ShapeNode[]): Generator<AnyShape> {
    for (const node of nodes) {
        if ("shape" in node) yield node.shape;
        else if ("group" in node) {
            yield { ...node.group, textBody: null };
            yield* within(node.group.children);
        } else if ("picture" in node) yield { ...node.picture, textBody: null };
        else if ("connector" in node) yield { ...node.connector, textBody: null };
        else yield { ...node.graphicFrame, textBody: null };
    }
}
