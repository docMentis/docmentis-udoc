import { type OfficeBindings, ROWS_DOMAIN } from "../automation/office.ts";
import { rebind } from "../automation/rebind.ts";

/** Binds a template's binding places of a table's rows by new tags: the engine's RebindRows. */
export function rebindRows(office: OfficeBindings) {
    return rebind(office, ROWS_DOMAIN, {
        by: "the engine's RebindRows",
        edit: (bindingPlace, binding) => ({ rebindRows: { bindingPlace, binding } }),
    });
}
