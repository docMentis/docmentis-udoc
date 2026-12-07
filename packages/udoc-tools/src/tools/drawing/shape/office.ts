import type { ShapeCommand, ShapeNode, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import type * as z from "zod";

import { addressIn } from "../text/office.ts";

/**
 * How an Office document of one doc type names its shapes, which the shape
 * tools, each defined once, act on alike: as the engine's shape commands are
 * one set, each doc type running them on the shape trees it holds, a slide's
 * or a drawing's in a Word document's text.
 */
export interface OfficeShapes<Address extends z.ZodRawShape = z.ZodRawShape, Code extends string = string> {
    /** Its doc type. */
    readonly docType: "presentation" | "wordprocessing";
    /** The fields of a tool's input that say which shapes it acts on: where they are, and their ids. */
    readonly address: Address;
    /** What a description calls the shapes a tool acts on: `shapes on a slide`. */
    readonly what: string;
    /** What a description says of a shape hidden: where it's still read. */
    readonly hidden: string;
    /** The codes of the `ToolError`s finding the shapes rejects with. */
    readonly errors: readonly Code[];
    /** The shapes `address` names, each once, as they are now. */
    shapesAt(session: WasmSession, address: z.output<z.ZodObject<Address>>): ShapesAt;
}

/** The shapes an address names. */
export interface ShapesAt {
    /** The shapes, by the shape tree each is in. */
    readonly trees: readonly ShapeTreeAt[];
    /** The commands deleting the shapes, where a shape command doesn't: a Word drawing goes with the text it's in. */
    readonly deleting?: () => UDocCommand[];
}

/**
 * Shapes of one shape tree: each one's id in the tree, its node and what a
 * message calls it, such as `drawing 0-7`; and how a shape command runs on
 * the tree.
 */
export interface ShapeTreeAt {
    readonly shapes: readonly { readonly id: string; readonly node: ShapeNode; readonly name: string }[];
    /** `command`, run on the tree. */
    edit(command: ShapeCommand): UDocCommand;
}

/** The shapes `input` names, by `office`'s address. */
export function shapesIn(session: WasmSession, office: OfficeShapes, input: object): ShapesAt {
    return office.shapesAt(session, addressIn(office, input));
}

/** The commands running the shape command `command` makes of each tree's shapes' ids on that tree. */
export function onEachTree(at: ShapesAt, command: (ids: string[]) => ShapeCommand): UDocCommand[] {
    return at.trees.map((tree) => tree.edit(command(tree.shapes.map(({ id }) => id))));
}

/** How many shapes `at` holds. */
export function countOf(at: ShapesAt): number {
    return at.trees.reduce((sum, { shapes }) => sum + shapes.length, 0);
}
