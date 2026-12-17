// The app a client shows beside the conversation, or the person in a tab of
// their browser: the document the agent works on, as it is after each edit, for
// the person to watch, read and point at.
//
// Its first page shows at once as a picture the server renders, while the
// engine starts under it; then the document itself, in the docMentis editor,
// for the person to edit beside the agent, save and download. While their browser asks
// them whether the app may reach the server that shares it, the pictures follow
// the agent; where it may not, they watch the document itself; and where the
// sandbox can't run the engine, the pictures stay.

import type { ViewChanges, ViewEnd, ViewLicense, ViewPlace, ViewRemote, ViewStamp } from "../protocol.ts";
import { ClientHost } from "./client-host.ts";
import type { Host } from "./host.ts";
import { LiveView } from "./live-view.ts";
import { PictureView } from "./picture-view.ts";
import { reach } from "./reach.ts";
import { ServerLink, fromBase64 } from "./server-link.ts";
import { TabHost } from "./tab-host.ts";

/** The longest the app waits before it asks again, where the client or the server didn't answer. */
const RETRY_MS = 15_000;

/** How long the server on this computer takes to answer, at the most: after that, the person is being asked. */
const REACH_MS = 3000;

/** How long the person is still for before the model is told what they're at. */
const ATTENTION_MS = 400;

/** What the person is told while they're asked whether the app may reach the server. */
const ALLOW = "To edit here, allow access to this device.";

/** What the person is told once the file holds all there is. */
const SAVED = "Saved";

/** How often, and how many times, a save is made again for the person's last edits to have reached the server. */
const SAVE_AGAIN_MS = 250;
const SAVES = 12;

/** What the person is told where they don't have the file they asked for: they may have said no to it themselves. */
const NOT_DOWNLOADED = "Not downloaded";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const bar = element("bar");
const note = element("note");
const progress = element<HTMLProgressElement>("progress");
const stage = element("stage");
const toEdit = element<HTMLButtonElement>("edit");
const saveButton = element<HTMLButtonElement>("save");
const downloadButton = element<HTMLButtonElement>("download");
const expand = element<HTMLButtonElement>("expand");

/** What this is in: the server marks the page it serves a tab, with where its engine is. */
const { tab } = document.documentElement.dataset;
const host: Host = tab !== undefined ? new TabHost(tab) : new ClientHost();

/** Where the engine is, once the server is known to be within reach: until then, jsDelivr's is. */
let engine = host.engine;
/** What the engine runs on, as the server last said: free mode with none. */
let licensed: ViewLicense | undefined;
/** What shows the document: the pictures, then the editor in their place. */
let pictures: PictureView | undefined;
/** Resolves once the first picture is there. */
let pictured: Promise<void> | undefined;
let live: LiveView | undefined;
let name = "";
/** Whether the view goes to each edit: until the person goes somewhere themselves. */
let following = true;
let lastEdit: ViewPlace | undefined;
let ended = false;
/** The request that the person is being asked about, which ends as they answer. */
let asking: Promise<void> | undefined;
/** The server, once there's a document to ask it for. */
let link: ServerLink | undefined;
/** Whether the document has edits its file doesn't: as the server last said, and of the person's since the last save. */
let unsaved = false;
let editedHere = false;
let saving = false;
/** Whether the next save is over a file something else has changed, which the person has been told. */
let overwriting = false;
let downloading = false;

expand.addEventListener("click", () => host.expand());
toEdit.addEventListener("click", () => {
    following = true;
    toEdit.hidden = true;
    if (lastEdit) void goTo(lastEdit);
});
saveButton.addEventListener("click", () => void save());
downloadButton.addEventListener("click", () => void downloadFrom(live));
window.addEventListener(
    "keydown",
    (event) => {
        if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "s")
            return;
        // The page itself is nothing to save.
        event.preventDefault();
        event.stopPropagation();
        void save();
    },
    { capture: true },
);
// Anything the person does to the document is theirs to finish: the view stays with them.
for (const event of ["wheel", "pointerdown", "keydown"] as const) {
    stage.addEventListener(event, () => (following = false), { capture: true, passive: true });
}

await host.start({
    show: (stamp) => void run(stamp),
    fail: end,
    change: layOut,
    end: () => {
        ended = true;
        live?.destroy();
        pictures?.destroy();
    },
});
layOut();

/** Show the document `stamp` names, or a tab's own, and follow it until there's no more to. */
async function run(stamp?: ViewStamp): Promise<void> {
    link = new ServerLink(host, stamp);
    progress.hidden = false;
    await onScreen();
    try {
        await follow(link, await show(link));
    } catch (error) {
        console.error("[docMentis]", error);
        end("This document can't be shown here.");
    } finally {
        progress.hidden = true;
    }
}

/** Show the document as it is now. Resolves with the state of it shown, or nothing where it won't change. */
async function show(link: ServerLink, packed = false): Promise<number | undefined> {
    const opened = await link.open(packed);
    if (opened.status === "superseded") return void ending("superseded");
    if (opened.status === "gone") return void (opened.why === undefined ? ending("gone") : end(opened.why));
    rename(opened.name);
    licensed = opened.licensed;
    if (opened.status === "closed") {
        const { name: filename, format, file } = opened;
        const bytes = await link.bytes(file, showProgress);
        const at = live?.place();
        await openLive((live) => live.open(bytes, { filename, ...(format !== undefined ? { format } : {}) }));
        if (at) await goTo(at);
        return void ending("closed");
    }
    const { change, place, remote, package: copy } = opened;
    unsaved = opened.saved === undefined;
    if (!pictures) {
        pictures = new PictureView(element("pictures"), link);
        // A document with no page yet has no picture, which is no trouble.
        pictured = pictures.show(place).catch((error: unknown) => console.debug("[docMentis]", error));
    }
    // Where the person has gone in the pictures meanwhile, or else where the agent is.
    let at = place;
    const here = () => (at = (following ? undefined : pictures?.place()) ?? place);
    if (remote) {
        try {
            if (!(await isReached(remote))) {
                await pictured;
                return change;
            }
            await openLive((live) => live.join(remote).then(here), remote);
            engine = remote.engine;
            if (at) await goTo(at);
            return change;
        } catch (error) {
            // The sandbox, the browser or the person lets no page reach their own computer. Told as text, which is
            // all a client's log has of it.
            console.warn(`[docMentis] following the agent, with no editing: ${String(error)}`);
            live?.destroy();
            live = undefined;
            return show(link, true);
        }
    }
    if (copy) {
        try {
            const bytes = await link.bytes(copy, showProgress);
            await openLive((live) => live.open(bytes).then(here));
            if (at) await goTo(at);
            return change;
        } catch (error) {
            // The sandbox lets no engine run, or the network no engine in.
            console.warn(`[docMentis] showing pictures of the pages: ${String(error)}`);
            live?.destroy();
            live = undefined;
        }
    }
    await pictured;
    return change;
}

/**
 * Whether the server at `remote` has answered: not while the person is asked
 * whether it may be reached, and `asking` ends as they answer. Rejects where it
 * can't be.
 */
async function isReached(remote: ViewRemote): Promise<boolean> {
    asking ??= reach(remote);
    let answered = true;
    try {
        answered = await Promise.race([asking.then(() => true), wait(REACH_MS).then(() => false)]);
    } finally {
        if (answered) asking = undefined;
        if (!answered) note.textContent = ALLOW;
        else if (note.textContent === ALLOW) note.textContent = "";
    }
    return answered;
}

/** Have `open` open the document in the engine, for the person to edit where it's at `remote`, and put it in the pictures' place. */
async function openLive(open: (live: LiveView) => Promise<unknown>, remote?: ViewRemote): Promise<void> {
    const { locale, theme, tab } = host;
    // One the person could edit in is no place to open a copy that nothing saves.
    if (live && live.shared !== (remote !== undefined)) {
        live.destroy();
        live = undefined;
    }
    const from = remote?.engine ?? engine;
    live ??= await LiveView.create(element("viewer"), {
        theme,
        tab,
        licensed,
        ...(locale !== undefined ? { locale } : {}),
        ...(remote ? { remote } : {}),
        ...(from !== undefined ? { engine: from } : {}),
        ...(host.openLink ? { onLink: (url: string) => host.openLink!(url) } : {}),
        ...(host.downloads ? { onDownload: download } : {}),
        onAttention: attend,
        onEdit: () => {
            editedHere = true;
            offerFile();
        },
    });
    await open(live);
    element("viewer").dataset["ready"] = "";
    offerFile();
    pictures?.destroy();
    pictures = undefined;
    attend();
}

/** Take in what changes from the state `change` of the document on, until there's no more to. */
async function follow(link: ServerLink, change: number | undefined): Promise<void> {
    progress.hidden = true;
    let failures = 0;
    while (change !== undefined && !ended) {
        await onScreen();
        let changes: ViewChanges | undefined;
        try {
            const answered = asking?.then(
                () => undefined,
                () => undefined,
            );
            const next = link.changes(change, await live?.held());
            changes = await (answered ? Promise.race([next, answered]) : next);
            failures = 0;
        } catch (error) {
            // The client may stop the server and start it again.
            console.debug("[docMentis]", error);
            await wait(Math.min(1000 * 2 ** failures++, RETRY_MS));
            continue;
        }
        if (!changes) {
            // The person has answered, so the document opens as they'd have it.
            progress.removeAttribute("value");
            progress.hidden = false;
            change = await show(link);
            progress.hidden = true;
            continue;
        }
        if (changes.status === "gone") {
            // What had it has gone, and it may be kept: it opens again as it was left, with what the person did since.
            change = await show(link);
            continue;
        }
        if (changes.status !== "open") {
            // Its file is what there is now: with edits this view never got, or where the person could edit, to read.
            if (changes.status === "closed" && live && (live.shared || changes.change !== change)) await show(link);
            else ending(changes.status);
            return;
        }
        // Told after a while that there's nothing new.
        if (changes.change === change) continue;
        change = changes.change;
        rename(changes.name);
        await heardSaved(changes.saved);
        if (live) {
            // Joined to the document, it gets the same edits that way too, and the second time they change nothing.
            // It's here that it's known when they're in, for the view to go to them; and what the pictures they
            // put in hold, which may be much, goes ahead of them there.
            const { patch, parts } = changes;
            const content = live.shared ? undefined : parts && (await link.bytes(parts));
            await live.merge(patch && (await link.bytes(patch)), content);
        } else {
            await pictures?.refresh();
        }
        if (changes.place) {
            // Asked for by name, it's where the person means to be.
            if (changes.pointed) following = true;
            await edited(changes.place);
        }
        attend();
    }
}

/** The document was edited at `place`: go there, or where the person is busy elsewhere, offer to. */
async function edited(place: ViewPlace): Promise<void> {
    lastEdit = place;
    if (following) await goTo(place);
    else toEdit.hidden = (await (live ?? pictures)?.shows(place)) ?? true;
}

async function goTo(place: ViewPlace): Promise<void> {
    try {
        await (live ?? pictures)?.goTo(place);
    } catch (error) {
        // Renamed or deleted since.
        console.debug("[docMentis]", error);
    }
}

/** Offer to save the document, where the person can edit it, while it has anything to save; and to download it. */
function offerFile(): void {
    const any = unsaved || editedHere;
    saveButton.hidden = ended || !live?.shared;
    saveButton.disabled = saving || !any;
    saveButton.textContent = overwriting ? "Replace the file" : "Save";
    downloadButton.hidden = ended || !live || !host.downloads;
    downloadButton.disabled = downloading;
    if (any && note.textContent === SAVED) note.textContent = "";
}

/** The server has the edits `saved` names in the document's file, or, with none, some of its own that aren't. */
async function heardSaved(saved: string | undefined): Promise<void> {
    unsaved = saved === undefined;
    if (saved !== undefined && live?.shared && !saving) {
        editedHere = false;
        if (await live.isAheadOf(fromBase64(saved))) editedHere = true;
        // Saved by the agent, then, whatever stood in the person's way.
        else if (!editedHere) {
            overwriting = false;
            if (note.textContent !== SAVED) note.textContent = "";
        }
    }
    offerFile();
}

/** Save the document to its file, with every edit the person has made by now. */
async function save(): Promise<void> {
    if (!link || !live?.shared || ended || saving) return;
    saving = true;
    try {
        await live.finishTyping();
        if (!(unsaved || editedHere)) return;
        note.textContent = "Saving…";
        offerFile();
        note.textContent = await saved(link, live);
    } catch (error) {
        console.error("[docMentis]", error);
        editedHere = true;
        note.textContent = "Not saved. Try again.";
    } finally {
        saving = false;
        offerFile();
    }
}

/** Save through `link` until it has all that `live` holds. Resolves with what to tell the person. */
async function saved(link: ServerLink, live: LiveView): Promise<string> {
    const overwrite = overwriting;
    overwriting = false;
    live.resume();
    for (let tries = 1; ; tries++) {
        // What's edited from here on is another save's.
        editedHere = false;
        const answer = await link.save(overwrite);
        switch (answer.status) {
            case "saved":
                unsaved = false;
                break;
            case "no_path":
                editedHere = true;
                return "It has no file yet. Ask in the chat to save it, and say where.";
            case "unsaveable_format":
                editedHere = true;
                return "A file of this type can't be saved. Ask in the chat to save it as another.";
            case "file_changed":
                editedHere = overwriting = true;
                return "Its file has been changed by something else since it was opened.";
            default:
                // Told as the view follows the document.
                return "";
        }
        if (!(await live.isAheadOf(fromBase64(answer.held)))) return SAVED;
        if (tries === SAVES) {
            editedHere = true;
            return "Saved, without your last edits. Save again.";
        }
        await wait(SAVE_AGAIN_MS);
    }
}

/** Have `live` give the person the document as a file, which takes as long as they're asked about it. */
async function downloadFrom(live: LiveView | undefined): Promise<void> {
    downloading = true;
    offerFile();
    try {
        await live?.download();
    } catch (error) {
        console.error("[docMentis]", error);
        note.textContent = NOT_DOWNLOADED;
    } finally {
        downloading = false;
        offerFile();
    }
}

/** Give the person `file`, the document as it is, under the name it has now, which a document joined to lacks. */
async function download(file: File): Promise<void> {
    const extension = /\.[^.]+$/.exec(file.name)?.[0] ?? "";
    const named = name.replace(/\.[^.]+$/, "") + extension;
    if (!(await host.download(new File([file], named, { type: file.type })))) note.textContent = NOT_DOWNLOADED;
    else if (note.textContent === NOT_DOWNLOADED) note.textContent = "";
}

/** Say why the view follows the document no more. What it shows stays, but where a newer view shows it. */
function ending(why: ViewEnd): void {
    if (why === "superseded") {
        // Where the client leaves it there, a line says where the document went.
        end("Shown again below.");
        host.leave();
    } else if (!live && !pictures) end("This document isn't open any more. Ask to see it, and it opens again.");
    else {
        if (live?.shared) {
            live.stop();
            // With the server that had it goes the copy to download.
            downloadButton.hidden = true;
        }
        saveButton.hidden = true;
        note.textContent = why === "gone" ? "No longer open" : "Closed";
    }
}

/** Show nothing but `why`. */
function end(why: string): void {
    ended = true;
    note.textContent = why;
    toEdit.hidden = true;
    saveButton.hidden = true;
    downloadButton.hidden = true;
    progress.hidden = true;
    stage.hidden = true;
    live?.destroy();
    pictures?.destroy();
    live = pictures = undefined;
    void host.tell?.("");
    layOut();
}

function rename(to: string): void {
    name = to;
    element("name").textContent = to;
    document.title = to;
}

function showProgress(fraction: number): void {
    if (fraction < 1) progress.value = fraction;
    // All here, and the rest of the opening to come.
    else progress.removeAttribute("value");
}

let attending: ReturnType<typeof setTimeout> | undefined;

/** Tell the model where the person is and what they've selected, once they're still. */
function attend(): void {
    // In a tab, they're a collaborator, and the agent asks where they are.
    if (!host.tell) return;
    clearTimeout(attending);
    attending = setTimeout(async () => {
        try {
            const attention = await live?.attention();
            if (!attention || ended) return;
            await host.tell?.(
                `In docMentis's view of ${name} (\`${link?.document}\`), this is where the person is, and where it says, ` +
                    "what they've selected, which is what they mean by `this` or `here`. Its ids, numbers and " +
                    `offsets are those the document's tools take: ${JSON.stringify(attention)}`,
            );
        } catch (error) {
            console.debug("[docMentis]", error);
        }
    }, ATTENTION_MS);
}

/** Take up the look of what this is in, and the room it gives. */
function layOut(): void {
    host.layOut({ bar, expand, ended });
    live?.setTheme(host.theme);
}

/**
 * Resolves once the app is on the screen: out of sight, it has no one to follow
 * the document for. A tab is there to come back to, and follows on: closed
 * while no one looks, the document is there to read only if its file is taken
 * then.
 */
function onScreen(): Promise<void> {
    if (host.tab) return Promise.resolve();
    return new Promise((resolve) => {
        const observer = new IntersectionObserver((entries) => {
            if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
            observer.disconnect();
            resolve();
        });
        observer.observe(document.documentElement);
    });
}

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
