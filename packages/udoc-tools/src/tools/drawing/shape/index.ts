import { alignShapes } from "./align-shapes.ts";
import { distributeShapes } from "./distribute-shapes.ts";
import { groupShapes } from "./group-shapes.ts";
import { reorderShapes } from "./reorder-shapes.ts";
import { scaleShapes } from "./scale-shapes.ts";
import { setShapeTransform } from "./set-shape-transform.ts";
import { translateShapes } from "./translate-shapes.ts";
import { ungroupShapes } from "./ungroup-shapes.ts";
import type * as z from "zod";

import { deleteShapes } from "./delete-shapes.ts";
import type { Tracking } from "../../../track.ts";
import type { OfficeShapes } from "./office.ts";
import { setShapeLine } from "./set-shape-line.ts";
import { patchShapeTextBodyProperties } from "./patch-shape-text-body-properties.ts";
import { readShapeProperties } from "./read-shape-properties.ts";
import { renderShapes } from "./render-shapes.ts";
import { setShapeFill } from "./set-shape-fill.ts";
import { setShapeGeometry } from "./set-shape-geometry.ts";
import { setShapeHidden } from "./set-shape-hidden.ts";
import { rotateShapes } from "./rotate-shapes.ts";
import { flipShapes } from "./flip-shapes.ts";
import { setShapeAdjustValues } from "./set-shape-adjust-values.ts";
import { adjustShapeHandle } from "./adjust-shape-handle.ts";
import { setTextWarpAdjustValues } from "./set-text-warp-adjust-values.ts";
import { adjustTextWarpHandle } from "./adjust-text-warp-handle.ts";

export { readShapeProperties, renderShapes };

/**
 * The shape tools of an Office document of `office`'s doc type, each the
 * engine's shape command it's named for, defined once for every doc type
 * that holds shapes: shapes deleted and hidden, turned and flipped, filled,
 * outlined, their outline's shape changed and tuned, their text's warp tuned,
 * and the way their text sits in them set.
 */
export function shapeTools<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    return [
        deleteShapes(office),
        setShapeHidden(office),
        rotateShapes(office),
        flipShapes(office),
        setShapeFill(office),
        setShapeLine(office),
        setShapeGeometry(office),
        setShapeAdjustValues(office),
        adjustShapeHandle(office),
        setTextWarpAdjustValues(office),
        adjustTextWarpHandle(office),
        patchShapeTextBodyProperties(office),
    ] as const;
}

/**
 * The tools that place and arrange shapes, each named for the engine's shape
 * command it runs, for every doc type alike: a slide's shapes, and the shapes
 * in a Word document's drawings, a group's.
 */
export function arrangeTools<
    Address extends z.ZodRawShape,
    Code extends string,
    Now extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
>(office: OfficeShapes<Address, Code, Now, z.ZodRawShape, Tracking<TrackIn, TrackOut>>) {
    return [
        setShapeTransform(office),
        translateShapes(office),
        scaleShapes(office),
        reorderShapes(office),
        groupShapes(office),
        ungroupShapes(office),
        alignShapes(office),
        distributeShapes(office),
    ] as const;
}
