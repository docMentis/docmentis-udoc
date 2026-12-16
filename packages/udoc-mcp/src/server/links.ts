// The person's view of a document in a tab of their browser, for a client that
// shows no MCP Apps: the same page, at an address of its own on this computer,
// which show_document gives the agent to pass on (docs/design/tools-mcp-link.md).
//
// The address is a secret, and each document has another: whoever has it can
// read that document, edit it and save it to its file. It's good for as long as
// the document is open.
//
// The same calls are answered to another copy of this server, for a view that
// its client has asking there (copies.ts), under a secret of their own.

import type { IncomingMessage, ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";

import { ToolError } from "@docmentis/udoc-node";
import * as z from "zod";

import { appPage } from "./app.ts";
import type { DocumentServer } from "./document-server.ts";
import type { Documents } from "./documents.ts";
import { viewCalls } from "./view-calls.ts";
import type { ViewCall } from "./view-calls.ts";
import type { Views } from "./views.ts";

/** A link's path: the document's secret, and what its page calls. */
const PATH = /^\/([\w-]{22})(?:\/([a-z_]+))?$/;

/** The most a call says: what it holds of a document, as a version vector. */
const MOST_BYTES = 1024 * 1024;

/** How long a tab has, once its document is closed, to take the file as it was saved. */
const CLOSED_MS = 60_000;

/** The number of a tab's view: no later one takes its place, as a person has as many tabs as they like. */
const TAB = Number.MAX_SAFE_INTEGER;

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
    /** The secret under which the other copies of this server ask, where there may be any. */
    readonly copies?: string;
}

export class Links {
    readonly #documents: Pick<Documents, "state">;
    readonly #views: Pick<Views, "knows">;
    readonly #server: Pick<DocumentServer, "listen" | "engine">;
    readonly #calls: ReadonlyMap<string, ViewCall>;
    readonly #page: () => Promise<string>;
    readonly #copies: string | undefined;
    /** The secret of each document that has one, and the document each is of. */
    readonly #secrets = new Map<string, string>();
    readonly #handles = new Map<string, string>();

    /** Links to `documents`, whose pages `server` answers for beside its own. */
    constructor(
        documents: Pick<Documents, "state" | "onChange">,
        views: Views,
        server: Pick<DocumentServer, "listen" | "serve" | "engine">,
        { page = appPage, closedMs = CLOSED_MS, copies }: LinksOptions = {},
    ) {
        this.#documents = documents;
        this.#views = views;
        this.#server = server;
        this.#calls = new Map(viewCalls(views).map((call) => [call.name, call]));
        this.#page = page;
        this.#copies = copies;
        server.serve((request, response) => this.#answer(request, response));
        documents.onChange((handle) => {
            const secret = this.#secrets.get(handle);
            if (secret === undefined || this.#isOpen(handle)) return;
            this.#secrets.delete(handle);
            setTimeout(() => this.#handles.delete(secret), closedMs).unref();
        });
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
        // Which document a tab's call is about is its address's to say; a copy says it, and which view.
        const of = secret === this.#copies ? {} : handle !== undefined ? { document: handle, view: TAB } : undefined;
        const answering =
            name === undefined
                ? this.#answerPage(handle, request, response)
                : this.#answerCall(of, this.#calls.get(name), request, response);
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

    async #answerCall(
        of: { document: string; view: number } | Record<string, never> | undefined,
        call: ViewCall | undefined,
        request: IncomingMessage,
        response: ServerResponse,
    ): Promise<void> {
        const reply = (status: number, value: object) =>
            void response
                .writeHead(status, { "content-type": "application/json", "cache-control": "no-store" })
                .end(JSON.stringify(value));
        if (!of || !call) return reply(404, { message: "This document isn't open any more." });
        if (request.method !== "POST") return reply(405, { message: "POST it." });
        // A page of another origin can't send this without asking, and nothing here says it may.
        if (request.headers["content-type"] !== "application/json") return reply(415, { message: "Send JSON." });
        const left = new AbortController();
        response.once("close", () => left.abort());
        try {
            const said = z.record(z.string(), z.unknown()).parse(await bodyOf(request));
            const input = call.input.parse({ ...said, ...("document" in call.input.shape ? of : {}) });
            // It may be another copy's yet.
            if (!("document" in of) && !this.#views.knows(input)) return reply(404, { message: "It isn't here." });
            reply(200, await call.run(input as never, left.signal));
        } catch (error) {
            if (error instanceof z.ZodError || error instanceof SyntaxError) reply(400, { message: error.message });
            else if (error instanceof ToolError) reply(422, { message: error.message });
            else throw error;
        }
    }
}

/** The JSON `request` sends. */
async function bodyOf(request: IncomingMessage): Promise<unknown> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > MOST_BYTES) throw new SyntaxError("It's too long.");
        chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString());
}
