// Whether the page can reach the server on the person's computer, which a
// browser may ask them first.

import type { ViewRemote } from "../protocol.ts";

/** What a browser calls the permission to reach the computer it's on. */
const LOOPBACK = "loopback-network" as PermissionName;

/**
 * Resolves once the server answers the page, however long the person takes to
 * allow it: the browser holds the request while it asks them, and stops asking
 * when the request ends. Rejects where the page can't reach it, or they say no.
 */
export async function reach({ package: url }: Pick<ViewRemote, "package">): Promise<void> {
    try {
        await answers(url);
    } catch (error) {
        // Held for a minute, the request has lost its connection by the time they allow it.
        if (!(await isAllowed())) throw error;
        await answers(url);
    }
}

async function answers(url: string): Promise<void> {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`the document's server answered ${answer.status}`);
}

async function isAllowed(): Promise<boolean> {
    try {
        return (await navigator.permissions.query({ name: LOOPBACK })).state === "granted";
    } catch {
        // A browser that has no such permission.
        return false;
    }
}
