import type * as z from "zod";

import type { TextRead } from "../../../read.ts";
import type { Tool } from "../../../tool.ts";
import type { Tracking } from "../../../track.ts";
import type { OfficeTable } from "../table/office.ts";
import { bindRows } from "./bind-rows.ts";
import { bindText } from "./bind-text.ts";
import { makePlain, makeTemplate } from "./make-template.ts";
import { addBindingOption, deleteBindingOption, reorderTextBindingOption } from "./options.ts";
import type { OfficeBindings } from "./office.ts";
import { rebind } from "./rebind.ts";
import { applyData } from "./apply-data.ts";
import { setSampleData } from "./set-sample-data.ts";
import { unbind } from "./unbind.ts";

export { listBindings } from "./list-bindings.ts";

/**
 * The automation tools of an Office document of `office`'s doc type, each
 * defined once for Word documents and presentations, in the order of the
 * three states: a plain document made a template; a template's bindings and
 * sample data edited; an instance filled again. `table` names its tables, as
 * the table tools do, and `binds` are the tools binding what only its doc
 * type holds, a deck's slides and shapes.
 */
export function bindingTools<
    Address extends z.ZodRawShape,
    TrackIn extends z.ZodRawShape,
    TrackOut extends z.ZodRawShape,
    Read extends TextRead<unknown, unknown>,
    TableAddress extends z.ZodRawShape,
    Code extends string,
    TableRead,
    Binds extends readonly Tool[],
>(
    office: OfficeBindings<Address, Tracking<TrackIn, TrackOut>, Read>,
    table: OfficeTable<TableAddress, Code, z.ZodRawShape, TableRead>,
    binds: Binds,
) {
    return [
        makeTemplate(office),
        makePlain(office),
        bindText(office),
        bindRows(office, table),
        ...binds,
        rebind(office),
        addBindingOption(office),
        reorderTextBindingOption(office),
        deleteBindingOption(office),
        unbind(office),
        setSampleData(office),
        applyData(office),
    ] as const;
}
