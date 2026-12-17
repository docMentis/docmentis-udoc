/**
 * A stand-in engine: sessions that open any bytes as text, whose one edit
 * appends to it, so a test says what the server does with a document without
 * a document engine to start.
 */

import { ToolError, UDocError } from "@docmentis/udoc-node";
import type { UDocNode, UDocSession, UDocType } from "@docmentis/udoc-node";

/** The password a file whose text starts with `locked` opens with. */
export const PASSWORD = "secret";

/** What a stand-in session was asked, for a test to look at. */
export interface StandIn {
    /** The context of each tool call. */
    readonly contexts: {
        fileName?: string;
        agentName?: string;
        readFile?: (path: string) => Promise<Uint8Array>;
    }[];
    /** The options of each save. */
    readonly saves: unknown[];
    /** The options of each PDF. */
    readonly exports: unknown[];
    /** Ends the session as a crash of its engine does. */
    crash(message: string): void;
}

const tool = (name: string, readOnly: boolean) => ({
    name,
    description: `${name}, described.`,
    inputSchema: { type: "object", properties: { text: { type: "string" } } },
    outputSchema: { type: "object" },
    readOnly,
});

/** An engine of stand-ins, and the sessions it has opened, in order. */
export function standInEngine(docType: UDocType = "wordprocessing") {
    const sessions: StandIn[] = [];
    const open = (bytes: Uint8Array): Promise<UDocSession> => {
        let text = new TextDecoder().decode(bytes);
        let locked = text.startsWith("locked");
        let edits = 0;
        let end!: (error: UDocError) => void;
        const closed = new Promise<UDocError>((resolve) => (end = resolve));
        const standIn: StandIn = {
            contexts: [],
            saves: [],
            exports: [],
            crash: (message) => end(new UDocError("crashed", message)),
        };
        sessions.push(standIn);
        const session = {
            closed,
            docType,
            sourceFormat: "docx",
            get needsPassword() {
                return locked;
            },
            authenticate: async (password: string) => !(locked = password !== PASSWORD),
            listTools: async () => [
                tool("get_editor_state", true),
                tool("read_text", true),
                tool("render_pages", true),
                tool("insert_text", false),
                tool("copy_of", false),
            ],
            callTool: async (name: string, input: { text?: unknown }, context: StandIn["contexts"][number] = {}) => {
                standIn.contexts.push(context);
                const version = () => String(edits);
                switch (name) {
                    case "insert_text":
                        if (typeof input.text !== "string")
                            throw new UDocError("invalidRequest", "text: expected string");
                        if (input.text === "stale") throw new ToolError("stale", "The text has changed.");
                        text += input.text;
                        edits++;
                        return { version: version() };
                    case "read_text":
                        return { text, source: "udoc:text?page=1", version: version() };
                    case "render_pages":
                        return { image: { type: "image", mimeType: "image/png", data: "AAA" }, version: version() };
                    default:
                        return { version: version() };
                }
            },
            saveToBytes: async (options: unknown) => {
                standIn.saves.push(options);
                return new TextEncoder().encode(text);
            },
            exportToBytes: async (_format: string, options: unknown) => {
                standIn.exports.push(options);
                return new TextEncoder().encode(`pdf of ${text}`);
            },
            exportPageToBytes: async (index: number) => {
                if (index > 0) throw new UDocError("notFound", "the document has 1 page(s)");
                return new TextEncoder().encode(`page of ${text}`);
            },
            close: async () => end(new UDocError("invalidRequest", "the session is closed")),
        };
        return Promise.resolve(session as unknown as UDocSession);
    };
    return { engine: async () => ({ open }) as unknown as Pick<UDocNode, "open">, sessions };
}
