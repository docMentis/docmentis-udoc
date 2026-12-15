// What the server asks its host before it answers a request
// (docs/design/node-authorization.md): whether the request may do what it asks.
// Who is asking, and what they may do, are the host's to know. The server says
// what is asked for, by the ids it acts on, and enforces the answer: one it
// doesn't wholly understand is no access, so a host that sets a limit this
// server is too old to know never has it ignored.

import type { IncomingMessage } from "node:http";
import { inspect } from "node:util";

import { HttpFailure, messageOf, noDocument, notFound } from "./http.ts";

/**
 * One thing a request asks to do, by the ids the server acts on: `branch` is
 * `"main"` where the request's path leaves it unsaid. Deny an `action` you
 * don't know: a later release may add one.
 *
 * - `create`: keep a new document, or, with `document`, start a branch of that one.
 * - `read`: read a branch as it is now, its edit history included, or a version
 *   as it was; with neither, what belongs to the whole document: its original,
 *   and the lists of its branches and versions.
 * - `edit`: change a branch, or save a version of it. Joining its collaboration
 *   is an `edit`, and gives its content too, so allow `read` where you allow `edit`.
 * - `delete`: delete a branch, or, without one, the document.
 */
export type Access =
    | { action: "create"; document?: string }
    | { action: "read"; document: string; branch?: string; version?: number }
    | { action: "edit"; document: string; branch: string }
    | { action: "delete"; document: string; branch?: string };

/**
 * A host's answer to an {@link Access}. A denial's `code` is what the client is
 * told: `unauthenticated` (`401`) when it isn't known who is asking; `forbidden`
 * (`403`); or `notFound` (`404`), where they shouldn't learn there is such a
 * document. The server refuses the request, as its own failure (`500`), on any
 * other answer, a key it doesn't know among them.
 */
export type Authorization =
    | { effect: "allow" }
    | { effect: "deny"; code: "unauthenticated" | "forbidden" | "notFound" };

/**
 * Whether `request` may have `access`. `request` is there to say who is asking,
 * by its cookies or its headers; leave its body unread. It is asked for every
 * request, and opening a document makes many, so it should be quick.
 */
export type Authorize = (access: Access, request: IncomingMessage) => Authorization | Promise<Authorization>;

type Denial = Extract<Authorization, { effect: "deny" }>["code"];

/** What each denial is answered with. */
const DENIALS: Record<Denial, (access: Access) => HttpFailure> = {
    unauthenticated: () => new HttpFailure(401, "unauthenticated", "the request doesn't say who is asking"),
    forbidden: () => new HttpFailure(403, "forbidden", "the request isn't allowed"),
    notFound: ({ document }) => (document === undefined ? notFound() : noDocument(document)),
};

/**
 * Settles once `authorize` allows `request` each of `accesses`, asked in turn;
 * rejects with the failure the first it doesn't allow is answered with. With no
 * `authorize`, every request is allowed.
 */
export async function authorized(
    authorize: Authorize | undefined,
    accesses: readonly Access[],
    request: IncomingMessage,
): Promise<void> {
    if (!authorize) return;
    for (const access of accesses) {
        let answer: Authorization;
        try {
            answer = understood(await authorize(access, request));
        } catch (error) {
            // Why is the host's to see, not the client's.
            console.error(`udoc-server: authorize didn't answer for ${JSON.stringify(access)}: ${messageOf(error)}`);
            throw new HttpFailure(500, "internal", "the request couldn't be authorized");
        }
        if (answer.effect === "deny") throw DENIALS[answer.code](access);
    }
}

/** `answer`, if it is an {@link Authorization} and nothing more; throws if it isn't. */
function understood(answer: unknown): Authorization {
    if (typeof answer === "object" && answer !== null) {
        const { effect, code, ...unknown } = answer as Record<string, unknown>;
        if (Object.keys(unknown).length === 0) {
            if (effect === "allow" && code === undefined) return { effect };
            if (effect === "deny" && isDenial(code)) return { effect, code };
        }
    }
    throw new Error(`${inspect(answer)} is no Authorization this server knows`);
}

function isDenial(code: unknown): code is Denial {
    return typeof code === "string" && Object.hasOwn(DENIALS, code);
}
