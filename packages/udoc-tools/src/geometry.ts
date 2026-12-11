import {
    type ShapeCustomGeometry,
    type ShapeGeometry,
    type ShapeGeometryGuide,
    type ShapePresetGeometryType,
    presetGeometryDefinition,
} from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

/**
 * A shape's geometry, its outline's shape, as the tools give it and take it:
 * a preset's name, such as `roundRect`, and its adjust values by name, each
 * the number DrawingML writes as `val 16667`. A preset's defaults are the
 * engine's own definition of it.
 */

/** Each preset's definition, by name, as the engine gives it: undefined for a name that isn't a preset's. */
const definitions = new Map<string, ShapeCustomGeometry | undefined>();

/** The engine's definition of the preset `name`, its default adjust values in it: undefined where there's no such preset. */
export function presetDefinition(name: string): ShapeCustomGeometry | undefined {
    if (!definitions.has(name)) {
        let definition: ShapeCustomGeometry | undefined;
        try {
            definition = presetGeometryDefinition(name as ShapePresetGeometryType);
        } catch (error) {
            // The engine refuses a name that isn't one of its presets' as an invalid request.
            if (UDocError.from(error).code !== "invalidRequest") throw error;
            definition = undefined;
        }
        definitions.set(name, definition);
    }
    return definitions.get(name);
}

/** What a guide's formula says, where it's a number, `val 16667`: undefined for one it computes. */
function valueOf(formula: string): number | undefined {
    const value = /^val (-?\d+)$/u.exec(formula.trim());
    return value ? Number(value[1]) : undefined;
}

/**
 * The adjust values `geometry` draws with, by name, in its definition's
 * order: a preset's own over its defaults, by the names the preset has, or a
 * custom geometry's own. Empty for one with none, and for none at all,
 * which draws a rectangle.
 */
export function adjustOf(geometry: ShapeGeometry | null): Record<string, number> {
    if (geometry === null) return {};
    if ("custom" in geometry) return valuesOf(geometry.custom.adjustValues);
    const own = new Map(geometry.preset.adjustValues.map(({ name, formula }) => [name, formula]));
    const defaults = presetDefinition(geometry.preset.preset)?.adjustValues ?? [];
    return valuesOf(defaults.map(({ name, formula }) => ({ name, formula: own.get(name) ?? formula })));
}

/** `guides` as numbers by name, but those a formula computes. */
function valuesOf(guides: readonly ShapeGeometryGuide[]): Record<string, number> {
    const values: Record<string, number> = {};
    for (const { name, formula } of guides) {
        const value = valueOf(formula);
        if (value !== undefined) values[name] = value;
    }
    return values;
}

/** Whether `geometry` sets adjust values of its own. */
export function adjusts(geometry: ShapeGeometry | null): boolean {
    if (geometry === null) return false;
    return ("preset" in geometry ? geometry.preset.adjustValues : geometry.custom.adjustValues).length > 0;
}

/** `adjust`, adjust values by name, as the guides DrawingML writes: `val 16667`. */
export function guidesOf(adjust: Readonly<Record<string, number>>): ShapeGeometryGuide[] {
    return Object.entries(adjust).map(([name, value]) => ({ name, formula: `val ${value}` }));
}
