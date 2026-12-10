import type { Action, Annotation, Destination, Page, Rect, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import type { Paged } from "../../render.ts";
import { VIEWER } from "../../search.ts";

/**
 * The index of the page a bookmark or a link goes to, as a reader follows
 * it: where its action goes, else to its destination, a named one through the
 * document's named destinations. None where it goes elsewhere, another file,
 * a web page or a script, or to a page the document no longer holds.
 */
export function pageOf(
    session: WasmSession,
    { action, destination }: { action: Action | null; destination: Destination | null },
): number | undefined {
    const goes: Destination | null =
        action === null ? destination : typeof action === "object" && "goTo" in action ? action.goTo.destination : null;
    const { portable } = session;
    const explicit = goes && "named" in goes ? portable.model.namedDestinations.get(goes.named) : goes;
    if (!explicit || !("explicit" in explicit)) return undefined;
    return portable.model.root.pageIndexById(explicit.explicit.page);
}

/** A box on a page, in points from its top left corner as it shows. */
export const box = z
    .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .describe(
        "Where it is on the page, in points, 72 to the inch: from the page's top left corner as it shows, turned " +
            "as it's turned, across and down, as get_structure sizes the page.",
    );

/** A box on a page, as read. */
export type Box = z.output<typeof box>;

/**
 * `rect`, a rectangle on `page` as the model holds it, as a box on the page as
 * it shows: turned as the page is, to a tenth of a point. The model holds a
 * page upright, from its media box's top left corner and down, the media box
 * itself from 0, 0, as get_structure sizes it.
 */
export function boxOn(page: Page, rect: Rect): Box {
    const { x0, y0, x1, y1 } = page.mediaBox;
    const [width, height] = [Math.abs(x1 - x0), Math.abs(y1 - y0)];
    const across = Math.abs(rect.x1 - rect.x0);
    const down = Math.abs(rect.y1 - rect.y0);
    const x = Math.min(rect.x0, rect.x1) - Math.min(x0, x1);
    const y = Math.min(rect.y0, rect.y1) - Math.min(y0, y1);
    const turned: Box =
        page.rotation === "clockwise90"
            ? { x: height - (y + down), y: x, width: down, height: across }
            : page.rotation === "clockwise180"
              ? { x: width - (x + across), y: height - (y + down), width: across, height: down }
              : page.rotation === "clockwise270"
                ? { x: y, y: width - (x + across), width: down, height: across }
                : { x, y, width: across, height: down };
    const tenth = (n: number) => Math.round(n * 10) / 10;
    return { x: tenth(turned.x), y: tenth(turned.y), width: tenth(turned.width), height: tenth(turned.height) };
}

/** What `annotation` is, as the PDF names its subtype: `highlight`, `freeText`, `link`, …. */
export function kindOf({ kind }: Annotation): string {
    if (typeof kind === "string") return kind;
    if ("unknown" in kind) return kind.unknown.subtype;
    return Object.keys(kind)[0] ?? "unknown";
}

/** A PDF's pages, each laid out on its own, all of them known from the open. */
export const portablePages: Paged = {
    plane: 0,
    layOut(session, first, last) {
        const count = session.portable.model.root.pageIds().length;
        if (first < count) session.updateLayout(VIEWER, { pages: { start: first, limit: Math.min(last, count - 1) } });
        return count;
    },
};
