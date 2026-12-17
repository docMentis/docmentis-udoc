// The person's view of a document in a tab of their browser, for a client that
// shows no MCP Apps: the same page, at an address of its own on this computer,
// which show_document gives the agent to pass on (docs/design/tools-mcp-link.md).
//
// The address is a secret, and each document has another: whoever has it can
// read that document, edit it and save it to its file. It's good for as long as
// the document is open.
//
// The other copies of this server ask here too, for a document that's open in
// this one (copies.ts), under a secret of their own.

import type { IncomingMessage, ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";

import { ToolError } from "@docmentis/udoc-node";
import * as z from "zod";

import { appPage } from "./app.ts";
import { HOLDS } from "./copies.ts";
import type { Copies, CopyAnswer } from "./copies.ts";
import type { DocumentServer } from "./document-server.ts";
import type { Documents } from "./documents.ts";
import { viewCalls } from "./view-calls.ts";
import type { ViewCall } from "./view-calls.ts";
import { PERSONS_OWN } from "./views.ts";
import type { Asked, Views } from "./views.ts";

/** A link's path: the document's secret, and what its page calls. */
const PATH = /^\/([\w-]{22})(?:\/([a-z_]+))?$/;

/** The most a tab's call says: what it holds of a document, as a version vector. */
const MOST_BYTES = 1024 * 1024;

/** The most another copy's says, which an agent's edit may be. */
const MOST_COPY_BYTES = 64 * MOST_BYTES;

/** How long a tab has, once its document is closed, to take the file as it was saved. */
const CLOSED_MS = 60_000;

/** What the page of a link to no open document says. */
const NOT_OPEN =
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>docMentis</title>' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,">' +
    "<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;margin:20vh auto;" +
    "max-width:32em;padding:0 1em;text-align:center;text-wrap:balance}</style>" +
    "<p>This document isn't open any more. Ask to see it again, and you get a new link.</p>";

/** What a page, which shows what people put in their documents, keeps to itself. */
const PAGE_HEADERS = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    // The address is the secret: a link in the document is followed without it.
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "content-security-policy": "base-uri 'none'; object-src 'none'; form-action 'none'",
};

export interface LinksOptions {
    /** The app's page: the one the build leaves beside the server, unless a test gives its own. */
    readonly page?: () => Promise<string>;
    /** How long a tab has to take a closed document's file, for a test to wait less. */
    readonly closedMs?: number;
}

/** A call that another copy of this server makes here, on a document that's open in this one. */
export interface CopyCall {
    /** What it asks of. */
    about(said: object): Asked;
    run(said: object, signal: AbortSignal): Promise<object>;
}

export class Links {
    readonly #documents: Pick<Documents, "state" | "isOpen">;
    readonly #views: Pick<Views, "knows">;
    readonly #server: Pick<DocumentServer, "listen" | "engine">;
    readonly #calls: ReadonlyMap<string, ViewCall>;
    readonly #page: () => Promise<string>;
    /** The other copies, where this answers them, and their calls. */
    #copies: Pick<Copies, "secret" | "claims"> | undefined;
    #copyCalls: ReadonlyMap<string, CopyCall> = new Map();
    /** The secret of each document that has one, and the document each is of. */
    readonly #secrets = new Map<string, string>();
    readonly #handles = new Map<string, string>();

    /** Links to `documents`, whose pages `server` answers for beside its own. */
    constructor(
        documents: Pick<Documents, "state" | "isOpen" | "onChange">,
        views: Views,
        server: Pick<DocumentServer, "listen" | "serve" | "engine">,
        { page = appPage, closedMs = CLOSED_MS }: LinksOptions = {},
    ) {
        this.#documents = documents;
        this.#views = views;
        this.#server = server;
        this.#calls = new Map(viewCalls(views).map((call) => [call.name, call]));
        this.#page = page;
        server.serve((request, response) => this.#answer(request, response));
        documents.onChange((handle) => {
            const secret = this.#secrets.get(handle);
            if (secret === undefined || this.#isOpen(handle)) return;
            this.#secrets.delete(handle);
            setTimeout(() => this.#handles.delete(secret), closedMs).unref();
        });
    }

    /** Answer the `calls` of the other copies, which ask under the secret of this one among `copies`. */
    answerCopies(copies: Pick<Copies, "secret" | "claims">, calls: readonly [name: string, call: CopyCall][]): void {
        this.#copies = copies;
        this.#copyCalls = new Map(calls);
    }

    /** The address of the document `handle` for the person's browser: nothing where this can't listen. */
    async to(handle: string): Promise<string | undefined> {
        const origin = await this.#server.listen();
        if (origin === undefined || !this.#isOpen(handle)) return undefined;
        let secret = this.#secrets.get(handle);
        if (secret === undefined) {
            secret = randomBytes(16).toString("base64url");
            this.#secrets.set(handle, secret);
            this.#handles.set(secret, handle);
        }
        return `${origin}/${secret}`;
    }

    #isOpen(handle: string): boolean {
        return this.#documents.state(handle).status === "open";
    }

    /** Answer `request` where its path is a link's, and say whether it is. */
    #answer(request: IncomingMessage, response: ServerResponse): boolean {
        const [, secret, name] = PATH.exec((request.url ?? "/").split("?", 1)[0]!) ?? [];
        if (secret === undefined) return false;
        const handle = this.#handles.get(secret);
        const answering =
            name === undefined
                ? this.#answerPage(handle, request, response)
                : secret === this.#copies?.secret
                  ? this.#answerCopy(name, request, response)
                  : this.#answerTab(handle, name, request, response);
        answering.catch((error: unknown) => {
            console.error("[udoc-mcp] a view in the browser:", error);
            if (response.headersSent) response.destroy();
            else response.writeHead(500).end();
        });
        return true;
    }

    async #answerPage(handle: string | undefined, request: IncomingMessage, response: ServerResponse): Promise<void> {
        if (request.method !== "GET" && request.method !== "HEAD") {
            response.writeHead(405, { allow: "GET, HEAD" }).end();
            return;
        }
        if (handle === undefined || !this.#isOpen(handle)) {
            response.writeHead(404, PAGE_HEADERS).end(NOT_OPEN);
            return;
        }
        // Marked, for the app to know it has no client around it, and where its engine is.
        const page = (await this.#page()).replace("<html ", `<html data-tab="${this.#server.engine}" `);
        response.writeHead(200, PAGE_HEADERS).end(page);
    }

    /** Answer the call `name` of a tab on the document `handle`, which is its address's to say, and no call's. */
    async #answerTab(
        handle: string | undefined,
        name: string,
        request: IncomingMessage,
        response: ServerResponse,
    ): Promise<void> {
        const call = this.#calls.get(name);
        if (handle === undefined || !call)
            return reply(response, 404, { message: "This document isn't open any more." });
        const of = "document" in call.input.shape ? { document: handle, view: PERSONS_OWN } : {};
        await answerCall(request, response, MOST_BYTES, async (said, signal) =>
            call.run(call.input.parse({ ...said, ...of }) as never, signal),
        );
    }

    /** Answer the call `name` of another copy of this server, where what it asks of is here. */
    async #answerCopy(name: string, request: IncomingMessage, response: ServerResponse): Promise<void> {
        await answerCall(request, response, MOST_COPY_BYTES, async (said, signal): Promise<CopyAnswer | undefined> => {
            if (name === HOLDS) {
                const { document } = z.object({ document: z.string() }).parse(said);
                const holds = this.#copies!.claims(document) || this.#documents.isOpen(document);
                return holds ? { answer: {}, open: true } : undefined;
            }
            const call = this.#copyCalls.get(name);
            const known = call && (await this.#views.knows(call.about(said)));
            return known && { answer: await call.run(said, signal), open: known === "open" };
        });
    }
}

/** Answer what `request` says, up to `most` bytes of JSON, with what `run` gives for it: nothing is a 404. */
async function answerCall(
    request: IncomingMessage,
    response: ServerResponse,
    most: number,
    run: (said: object, signal: AbortSignal) => Promise<object | undefined>,
): Promise<void> {
    if (request.method !== "POST") return reply(response, 405, { message: "POST it." });
    // A page of another origin can't send this without asking, and nothing here says it may.
    if (request.headers["content-type"] !== "application/json") return reply(response, 415, { message: "Send JSON." });
    const left = new AbortController();
    response.once("close", () => left.abort());
    try {
        const said = z.record(z.string(), z.unknown()).parse(await bodyOf(request, most));
        const answer = await run(said, left.signal);
        reply(response, answer ? 200 : 404, answer ?? { message: "It isn't here." });
    } catch (error) {
        if (error instanceof z.ZodError || error instanceof SyntaxError)
            reply(response, 400, { message: error.message });
        else if (error instanceof ToolError) reply(response, 422, { message: error.message });
        else throw error;
    }
}

function reply(response: ServerResponse, status: number, value: object): void {
    response
        .writeHead(status, { "content-type": "application/json", "cache-control": "no-store" })
        .end(JSON.stringify(value));
}

/** The JSON `request` sends, of up to `most` bytes. */
async function bodyOf(request: IncomingMessage, most: number): Promise<unknown> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > most) throw new SyntaxError("It's too long.");
        chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString());
}
