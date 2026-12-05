/**
 * A JSON Schema, in the part of the standard the tools use: what a tool takes,
 * and what the data of its result holds. A call's input is checked against its
 * tool's schema before the tool runs.
 */
export interface JsonSchema {
    readonly type?: "object" | "array" | "string" | "number" | "integer" | "boolean" | "null";
    readonly description?: string;
    /** An object's properties, each by its name. */
    readonly properties?: Readonly<Record<string, JsonSchema>>;
    /** The properties an object must have. */
    readonly required?: readonly string[];
    /** `false` when an object may have no property but its `properties`. */
    readonly additionalProperties?: boolean;
    /** What each of an array's items is. */
    readonly items?: JsonSchema;
    /** The values allowed, when only these are. */
    readonly enum?: readonly (string | number | boolean | null)[];
}

/** The JSON Schema of an object, which a tool's input and its result's data are. */
export interface ObjectSchema extends JsonSchema {
    readonly type: "object";
}

/**
 * What is wrong with `value` as `schema` describes it, in words a model can act
 * on, or `undefined` when nothing is. `at` is the value's path in the input,
 * such as `shapes[2].id`, and empty for the input itself. Only the first
 * problem is told.
 */
export function problemWith(schema: JsonSchema, value: unknown, at = ""): string | undefined {
    const subject = at === "" ? "The input" : `\`${at}\``;
    if (schema.enum !== undefined && !schema.enum.some((allowed) => allowed === value)) {
        return `${subject} must be one of ${schema.enum.map((allowed) => JSON.stringify(allowed)).join(", ")}`;
    }
    switch (schema.type) {
        case undefined:
            return undefined;
        case "object": {
            if (typeof value !== "object" || value === null || Array.isArray(value)) {
                return `${subject} must be an object`;
            }
            for (const name of schema.required ?? []) {
                if (!Object.hasOwn(value, name)) return `\`${pathOf(at, name)}\` is required`;
            }
            for (const [name, item] of Object.entries(value)) {
                const property = schema.properties?.[name];
                if (property === undefined) {
                    if (schema.additionalProperties === false) return `${subject} has no property \`${name}\``;
                    continue;
                }
                const problem = problemWith(property, item, pathOf(at, name));
                if (problem !== undefined) return problem;
            }
            return undefined;
        }
        case "array": {
            if (!Array.isArray(value)) return `${subject} must be an array`;
            if (schema.items === undefined) return undefined;
            for (const [index, item] of value.entries()) {
                const problem = problemWith(schema.items, item, `${at}[${index}]`);
                if (problem !== undefined) return problem;
            }
            return undefined;
        }
        case "string":
            return typeof value === "string" ? undefined : `${subject} must be a string`;
        case "number":
            return typeof value === "number" && Number.isFinite(value) ? undefined : `${subject} must be a number`;
        case "integer":
            return Number.isInteger(value) ? undefined : `${subject} must be an integer`;
        case "boolean":
            return typeof value === "boolean" ? undefined : `${subject} must be true or false`;
        case "null":
            return value === null ? undefined : `${subject} must be null`;
    }
}

function pathOf(at: string, name: string): string {
    return at === "" ? name : `${at}.${name}`;
}
