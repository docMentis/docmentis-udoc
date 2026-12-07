import type {
    ShapeGraphicData,
    ShapeGroup,
    ShapeNode,
    ShapeNonVisualProperties,
    ShapeTree,
    TextBody,
} from "@docmentis/udoc-wasm";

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

/** The id of the shape `node` is, whatever its kind. */
export function shapeIdOf(node: ShapeNode): string {
    if ("shape" in node) return node.shape.id;
    if ("group" in node) return node.group.id;
    if ("picture" in node) return node.picture.id;
    if ("connector" in node) return node.connector.id;
    return node.graphicFrame.id;
}

/**
 * The shape `id` among `group`'s and those of the groups in it, with the
 * groups it's in, outermost first, `group` the first of them.
 */
export function findShape(group: ShapeGroup, id: string): { node: ShapeNode; groups: ShapeGroup[] } | undefined {
    for (const node of group.children) {
        if (shapeIdOf(node) === id) return { node, groups: [group] };
        if ("group" in node) {
            const found = findShape(node.group, id);
            if (found) return { node: found.node, groups: [group, ...found.groups] };
        }
    }
    return undefined;
}
