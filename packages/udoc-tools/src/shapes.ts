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

/** What a shape is, as a read tool tells it. */
export const SHAPE_KINDS = [
    "shape",
    "picture",
    "media",
    "table",
    "chart",
    "diagram",
    "object",
    "model",
    "group",
    "connector",
    "other",
] as const;

/** What a shape is: one of {@link SHAPE_KINDS}. */
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/**
 * What `node` is: `shape` for a text box, a placeholder or a drawn shape,
 * `media` for a video or a sound, `diagram` for a SmartArt graphic, `object`
 * for an embedded one, `model` for a 3D model.
 */
export function kindOf(node: ShapeNode): ShapeKind {
    if ("shape" in node) return "shape";
    if ("group" in node) return "group";
    if ("picture" in node) return node.picture.nonVisual.media ? "media" : "picture";
    if ("connector" in node) return "connector";
    const { graphic } = node.graphicFrame;
    if ("table" in graphic) return "table";
    if ("chart" in graphic || "chartEx" in graphic) return "chart";
    if ("diagram" in graphic) return "diagram";
    if ("oleObject" in graphic) return "object";
    if ("model3d" in graphic) return "model";
    return "other";
}

/** `node`, whatever its kind, as a shape: none but a shape's has text. */
export function anyShape(node: ShapeNode): AnyShape {
    if ("shape" in node) return node.shape;
    if ("group" in node) return { ...node.group, textBody: null };
    if ("picture" in node) return { ...node.picture, textBody: null };
    if ("connector" in node) return { ...node.connector, textBody: null };
    return { ...node.graphicFrame, textBody: null };
}

/** Each shape in `tree`, in tree order, each group before what's in it: the root's children and theirs. */
export function* shapesOf(tree: ShapeTree): Generator<AnyShape> {
    if ("group" in tree.root) yield* within(tree.root.group.children);
}

/**
 * Each shape in `tree`, its root too, in tree order: where the root is a
 * shape of its own, as a drawing in a Word document's text is, a selection
 * names it.
 */
export function* shapesIn(tree: ShapeTree): Generator<AnyShape> {
    yield anyShape(tree.root);
    yield* shapesOf(tree);
}

function* within(nodes: readonly ShapeNode[]): Generator<AnyShape> {
    for (const node of nodes) {
        yield anyShape(node);
        if ("group" in node) yield* within(node.group.children);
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

/** Why `node`, which has no text body, has no text, after its name. */
export function textless(node: Exclude<ShapeNode, { shape: unknown }>): string {
    if ("group" in node) return "is a group, which has no text: each shape in it has its own.";
    if ("picture" in node) return "is a picture, which has no text.";
    if ("connector" in node) return "is a connector, which has no text.";
    if ("table" in node.graphicFrame.graphic)
        return "is a table, whose text is in its cells: set_table_cells sets them.";
    return "is a chart, a diagram or another graphic, which has no text of its own.";
}

/** Why `node`, a connector or a graphic frame, takes no other outline's shape, after its name. */
export function geometryless(node: Extract<ShapeNode, { connector: unknown } | { graphicFrame: unknown }>): string {
    if ("connector" in node) return "is a connector, a line between shapes, which takes no other outline's shape.";
    if ("table" in node.graphicFrame.graphic) return "is a table, which has no outline's shape of its own.";
    return "is a chart, a diagram or another graphic, which has no outline's shape of its own.";
}
