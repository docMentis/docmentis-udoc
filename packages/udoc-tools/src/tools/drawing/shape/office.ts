import type { ShapeCommand, ShapeNode, UDocCommand, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../../error.ts";
import type { Paged, ShapeArea } from "../../../render.ts";
import { changedNow, substitutionsOutput } from "../../../settle.ts";
import type { ToolContext } from "../../../tool.ts";
import { addressIn } from "../text/office.ts";
import type { Tracking } from "../../../track.ts";

/**
 * How an Office document of one doc type names its shapes, which the shape
 * tools, each defined once, act on alike: as the engine's shape commands are
 * one set, each doc type running them on the shape trees it holds, a slide's
 * or a drawing's in a Word document's text.
 */
export interface OfficeShapes<
    Address extends z.ZodRawShape = z.ZodRawShape,
    Code extends string = string,
    Now extends z.ZodRawShape = z.ZodRawShape,
    Properties extends z.ZodRawShape = z.ZodRawShape,
    Tracks extends Tracking = Tracking,
> {
    /** Its doc type. */
    readonly docType: "presentation" | "wordprocessing";
    /**
     * The fields its editing tools take and answer for Track Changes: a Word
     * document's `track` and `tracked`, which delete_shapes alone takes, none
     * in a presentation.
     */
    readonly tracking: Tracks;
    /** The fields of a tool's input that say which shapes it acts on: where they are, and their ids. */
    readonly address: Address;
    /** What a description calls the shapes a tool acts on: `shapes on a slide`. */
    readonly what: string;
    /** What a description says of a shape hidden: where it's still read. */
    readonly hidden: string;
    /** The codes of the `ToolError`s finding the shapes rejects with. */
    readonly errors: readonly Code[];
    /** The tool that reads its shapes, as a description names it: `read_slides`. */
    readonly reads: string;
    /** What a tool that changes shapes answers with, as a description says it: `the shapes, as read_slides …`. */
    readonly nowSaid: string;
    /** The fields of what a tool that changes shapes answers: the shapes, as its read gives them, laid out. */
    readonly now: Now;
    /** The shapes `address` names, each once, as they are now. */
    shapesAt(session: WasmSession, address: z.output<z.ZodObject<Address>>): ShapesAt;
    /** The shapes `address` names, each once, as its read gives them now, laid out, in `now`'s fields. */
    readShapes(session: WasmSession, address: z.output<z.ZodObject<Address>>): z.output<z.ZodObject<Now>>;
    /** The field of its address and its answers that names its shapes: `shapes`, or a Word document's `drawings`. */
    readonly named: "shapes" | "drawings";
    /** The pages its shapes are laid out on, as render_shapes renders them, and what one is called. */
    readonly pages: Paged & { readonly noun: "slide" | "page" };
    /**
     * Where the shapes `address` names paint, each once, in the order given:
     * on its page, where it shows. Undefined where they aren't laid out.
     */
    areas(session: WasmSession, address: z.output<z.ZodObject<Address>>): ShapeArea[] | undefined;
    /** What render_shapes says of shapes it can't render, as they aren't laid out: where else to see them. */
    readonly unlaid: string;
    /** The fields of what read_shape_properties answers: the shapes, read for their properties, as the address names them. */
    readonly properties: Properties;
    /** The shapes `address` names, each once, read for their properties now, laid out, in `properties`' fields. */
    readProperties(session: WasmSession, address: z.output<z.ZodObject<Address>>): z.output<z.ZodObject<Properties>>;
}

/**
 * What a tool that changes shapes answers: the shapes after, as `office`'s
 * read gives them, laid out, and the fonts that stood in for others.
 */
export function shapesNow<Now extends z.ZodRawShape>(office: OfficeShapes<z.ZodRawShape, string, Now>) {
    return z.object({ ...office.now, substitutions: substitutionsOutput });
}

/**
 * The shapes `input` names, as `office`'s read gives them once the pages
 * they're on are settled, after an edit; and the fonts that stood in.
 */
export async function shapesChanged<Address extends z.ZodRawShape, Now extends z.ZodRawShape>(
    session: WasmSession,
    office: OfficeShapes<Address, string, Now>,
    input: object,
    context: ToolContext,
): Promise<z.output<ReturnType<typeof shapesNow<Now>>>> {
    const address = addressIn(office, input);
    const now = await changedNow(session, context, office.reads, () => office.readShapes(session, address));
    // What `now`'s fields and the fonts that stood in give, which a generic `Now` hides from the compiler.
    return now as z.output<ReturnType<typeof shapesNow<Now>>>;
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
    /** The shapes, each with the id of the group it's in, where the tree has groups: its root group's at the top. */
    readonly shapes: readonly {
        readonly id: string;
        readonly node: ShapeNode;
        readonly name: string;
        readonly parent?: string;
    }[];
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

/**
 * The shapes `at` holds, where they're all in one tree and one group, as the
 * commands arranging shapes take them: siblings, which they move, order or
 * group together. Rejects with a `not_siblings` `ToolError` for shapes in two
 * groups, or a group and the slide.
 */
export function siblingsIn(at: ShapesAt): { tree: ShapeTreeAt; ids: string[] } {
    const [tree, ...others] = at.trees;
    const parents = new Set(tree?.shapes.map(({ parent }) => parent));
    if (!tree || others.length > 0 || parents.size > 1) {
        throw new ToolError(
            "not_siblings",
            "The shapes aren't side by side in one group, or all on the slide outside any: give shapes that are, " +
                "as read_slides nests them.",
        );
    }
    return { tree, ids: tree.shapes.map(({ id }) => id) };
}

/** The shapes `ids`, where `input` names others, as `office`'s read gives them once settled, after an edit. */
export async function shapesChangedTo<Address extends z.ZodRawShape, Now extends z.ZodRawShape>(
    session: WasmSession,
    office: OfficeShapes<Address, string, Now>,
    input: object,
    ids: readonly string[],
    context: ToolContext,
): Promise<z.output<ReturnType<typeof shapesNow<Now>>>> {
    return await shapesChanged(session, office, { ...input, [office.named]: [...ids] }, context);
}
