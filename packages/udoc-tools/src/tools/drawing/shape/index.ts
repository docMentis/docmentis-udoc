import type * as z from "zod";

import { deleteShapes } from "./delete-shapes.ts";
import type { Tracking } from "../../../track.ts";
import type { OfficeShapes } from "./office.ts";
import { patchShapesLine } from "./patch-shapes-line.ts";
import { patchShapesTextBodyProperties } from "./patch-shapes-text-body-properties.ts";
import { readShapeProperties } from "./read-shape-properties.ts";
import { renderShapes } from "./render-shapes.ts";
import { setShapesFill } from "./set-shapes-fill.ts";
import { setShapesGeometry } from "./set-shapes-geometry.ts";
import { setShapesHidden } from "./set-shapes-hidden.ts";

export { readShapeProperties, renderShapes };

/**
 * The shape tools of an Office document of `office`'s doc type, each the
 * engine's shape command it's named for, defined once for every doc type
 * that holds shapes: shapes deleted and hidden, filled, outlined, their
 * outline's shape changed, and the way their text sits in them set.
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
        setShapesHidden(office),
        setShapesFill(office),
        patchShapesLine(office),
        setShapesGeometry(office),
        patchShapesTextBodyProperties(office),
    ] as const;
}
