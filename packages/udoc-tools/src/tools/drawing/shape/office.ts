import type {
    Affine,
    Rect,
    ShapeCommand,
    ShapeGroup,
    ShapeNode,
    ShapeSelection,
    UDocCommand,
    UDocSelection,
    WasmSession,
} from "@docmentis/udoc-wasm";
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
    /**
     * What a description of a tool arranging shapes says of a whole drawing,
     * where the doc type has them: a Word document's, placed in the text.
     */
    readonly whole?: string;
    /**
     * Where shapes are side by side, as the tools arranging them take them:
     * `side by side in one group, or all on the slide outside any`.
     */
    readonly siblings: string;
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
    /**
     * Shape `id`, where `address` is, as the tools arranging shapes place it:
     * its node, the groups whose child space it's placed in, and how the
     * layout lifts it and the group it's in onto its page. Rejects as
     * `shapesAt` does.
     */
    placing(session: WasmSession, address: z.output<z.ZodObject<Address>>, id: string): Placing;
    /**
     * What align_shapes takes beside the shapes to line them up on their page's
     * own edges, and the frame they line up in: a slide's. None where shapes
     * line up with each other alone.
     */
    readonly aligning?: Aligning | undefined;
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
        /**
         * Why the tools arranging shapes don't move it, where it's a whole a
         * shape tree is: a Word drawing, which stands where its placement in
         * the text puts it.
         */
        readonly whole?: string;
    }[];
    /** `command`, run on the tree. */
    edit(command: ShapeCommand): UDocCommand;
    /** `selection`, a selection in the tree, as the editor holds one: in what holds it, level by level. */
    select(selection: ShapeSelection): UDocSelection;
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
 * group together. Rejects with a `not_siblings` `ToolError` for shapes that
 * aren't, as `office.siblings` says they must be.
 */
export function siblingsIn(at: ShapesAt, office: OfficeShapes): { tree: ShapeTreeAt; ids: string[] } {
    const [tree, ...others] = at.trees;
    const parents = new Set(tree?.shapes.map(({ parent }) => parent));
    if (!tree || others.length > 0 || parents.size > 1) {
        throw new ToolError(
            "not_siblings",
            `The shapes aren't ${office.siblings}: give shapes that are, as ${office.reads} nests them.`,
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
    return await shapesChanged(session, office, { ...input, shapes: [...ids] }, context);
}

/** A shape as the tools arranging shapes place it, from {@link OfficeShapes.placing}. */
export interface Placing {
    /** Its node. */
    readonly node: ShapeNode;
    /** The groups whose child space it's placed in, outermost first: none for a shape on its page outside any. */
    readonly groups: readonly ShapeGroup[];
    /**
     * How the layout lifts it, and the group it's in, onto its page. Absent
     * where the page isn't laid out, where its own space is the page's: a
     * slide's speaker notes.
     */
    readonly laid?: { readonly shape: readonly [Rect, Affine] | undefined; readonly frame: Affine | undefined };
    /** Why it stands nowhere, where the layout places it nowhere: `it's hidden, or …`. */
    readonly nowhere: string;
    /** What a message calls where it stands: `the slide`, `its page`. */
    readonly page: string;
}

/** What align_shapes takes to line shapes up on their page's own edges, and the frame it gives. */
export interface Aligning<Input extends z.ZodRawShape = z.ZodRawShape> {
    /** The fields it takes beside the shapes. */
    readonly input: Input;
    /** The minimum shapes it lines up, as `input` asks: one, lining up on the page's edges. */
    least(input: object): number;
    /**
     * The frame `input` lines the shapes up in, where it asks for the page's
     * edges, or undefined for each other's. Rejects with a `not_on_slide`
     * `ToolError` for shapes in a group.
     */
    frame(
        session: WasmSession,
        input: object,
        parent: string | undefined,
    ): { x0: number; y0: number; x1: number; y1: number } | undefined;
    /** What a description says of it: ``, or with `toSlide` of the slide``. */
    readonly said: string;
}

/**
 * The shapes `input` names, all side by side in one group or on their page
 * outside any, as the commands arranging shapes take them. Rejects as
 * `siblingsIn` does, with a `whole_drawing` `ToolError` for a whole Word
 * drawing, and a `few_shapes` one for fewer than `least`.
 */
export function siblingsOf(session: WasmSession, office: OfficeShapes, input: object, least = 1, doing = "") {
    const at = shapesIn(session, office, input);
    notWhole(at);
    const siblings = siblingsIn(at, office);
    if (siblings.ids.length < least) {
        throw new ToolError("few_shapes", `Give at least ${least} shapes ${doing}.`);
    }
    return { ...siblings, at, parent: siblings.tree.shapes[0]?.parent };
}

/** Rejects with a `whole_drawing` `ToolError` where `at` holds a whole Word drawing, which stands where it's placed. */
export function notWhole(at: ShapesAt): void {
    for (const { shapes } of at.trees) {
        const whole = shapes.find((shape) => shape.whole !== undefined);
        if (whole) throw new ToolError("whole_drawing", whole.whole!);
    }
}

/** The nodes `at` holds, by id. */
export function nodesOf(at: ShapesAt): { id: string; node: ShapeNode; name: string }[] {
    return at.trees.flatMap((tree) => tree.shapes.map(({ id, node, name }) => ({ id, node, name })));
}
