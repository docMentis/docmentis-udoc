/**
 * A tool's own failure, which it rejects with: a code the tool declares in its
 * `errors`, for a program to branch on, and a message saying why, for a person
 * or the model to read. A failure that isn't the tool's own, such as no such
 * tool or the engine failing, is a `UDocError`.
 */
export class ToolError extends Error {
    readonly code: string;

    constructor(code: string, message: string) {
        super(message);
        this.name = "ToolError";
        this.code = code;
    }
}
