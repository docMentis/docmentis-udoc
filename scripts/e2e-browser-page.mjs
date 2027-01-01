// What scripts/e2e-browser.mjs runs in the browser: real editors, in their real
// workers, against the real server, with the server's own cuts. Nothing here
// reaches past the editor's public API.
/* global document, location, window */
import { UDocEditor } from "@docmentis/udoc-editor";
import { UDocViewer } from "@docmentis/udoc-viewer";

const results = [];
/** What every editor and viewer is created with: the suites' license, if any (scripts/e2e-identity.mjs). */
let licensed = {};
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail: String(detail) });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(condition, ms = 20_000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
        if (await condition()) return true;
        await sleep(50);
    }
    return false;
}

/** What each edit changes: a workbook's sheets, anything else's pages. */
const count = (ui) => (ui.docType === "spreadsheet" ? ui.sheetCount : ui.pageCount);

const rendersAPage = async (ui) => (await ui.exportPageToBytes(0, { png: { scale: 0.25 } })).length > 100;

let sheets = 0;

async function scenario(id, command) {
    // A sheet each its own name: two offline editors picking one name is another question.
    const insert = () =>
        command.spreadsheet
            ? { spreadsheet: { editWorkbook: { command: { createWorksheet: { index: 0, name: `S${sheets++}` } } } } }
            : command;
    const packageUrl = `/documents/${id}/package`;
    const collaboration = `${location.origin.replace(/^http/, "ws")}/documents/${id}/collaboration`;
    const cuts = async () => (await (await fetch(`${packageUrl}/cuts`)).json()).versions;
    const failures = [];

    async function editor(name) {
        const ui = await UDocEditor.create(null, licensed);
        ui.on("collaboration:failed", ({ code, reason }) => failures.push(`${name}: ${code} ${reason}`));
        await ui.openRemote(packageUrl);
        return ui;
    }
    /** Resolves with whether `start` led to the far side answering a join. */
    const answered = (ui, start, ms = 20_000) => {
        const joined = new Promise((resolve) => {
            const off = ui.on("collaboration:joined", () => {
                off();
                resolve(true);
            });
        });
        start();
        return Promise.race([joined, sleep(ms).then(() => false)]);
    };
    const join = (ui, name) => answered(ui, () => ui.joinRemoteCollaboration(collaboration, name));
    const resume = (ui) => answered(ui, () => ui.resumeCollaboration());

    const one = await editor("one");
    const two = await editor("two");
    check("two editors joined", (await join(one, "One")) && (await join(two, "Two")));
    const n = count(one);
    await one.execute(insert());
    check("an edit reaches the other editor", await until(() => count(two) === n + 1), `${count(two)}, from ${n}`);
    await sleep(200);

    one.pauseCollaboration();
    two.pauseCollaboration();
    check(
        "both paused, the server's idle session cuts the log",
        await until(async () => (await cuts()).length === 1),
        JSON.stringify(await cuts()),
    );

    await two.execute(insert());
    check("a paused editor edits on: this edit is unsent", count(two) === n + 2, count(two));

    check("the editor with nothing unsent resumes, catches up and joins", await resume(one), failures.join("; "));
    check("and still holds the document", count(one) === n + 1, count(one));
    check("and renders", await rendersAPage(one));

    const three = await editor("three");
    check("a fresh editor opens on the cut", count(three) === n + 1, count(three));
    check("and joins", await join(three, "Three"));
    await three.execute(insert());
    check("its first edit reaches the editor that came back", await until(() => count(one) === n + 2), count(one));

    check("the editor with an unsent edit resumes, catches up and joins", await resume(two), failures.join("; "));
    const everyone = (want) => until(() => count(one) === want && count(two) === want && count(three) === want);
    const counts = () => [count(one), count(two), count(three)];
    check("its unsent edit reaches everyone, and it takes theirs", await everyone(n + 3), counts());
    check("it renders", await rendersAPage(two));

    await one.undo();
    check(
        "the editor with nothing unsent undoes its edit from before the cut, for everyone",
        await everyone(n + 2),
        counts(),
    );

    await two.execute(insert());
    check("the editor that was rebased edits on, for everyone", await everyone(n + 3), counts());
    check("nobody's collaboration failed", failures.length === 0, failures.join("; "));

    await sleep(200);
    one.pauseCollaboration();
    two.leaveCollaboration();
    three.leaveCollaboration();
    check(
        "a second idle close cuts again",
        await until(async () => (await cuts()).length === 2),
        JSON.stringify(await cuts()),
    );
    check("the editor behind the second cut resumes, catches up and joins", await resume(one), failures.join("; "));
    const four = await editor("four");
    check(
        "a fresh editor opened on the second cut holds the same pages",
        count(four) === n + 3 && count(one) === n + 3,
        [count(four), count(one)],
    );
    check("and renders", await rendersAPage(four));
    for (const ui of [one, two, three, four]) ui.destroy();
    return { before: n, insert };
}

const rejects = (promise) =>
    promise.then(
        () => false,
        () => true,
    );

/** What makes checkpoint v1, which held `count` pages or sheets, read-only in `ui`, whichever class made it. */
async function readOnlyCheckpoint(label, ui, id, atV1, insert) {
    await ui.openRemote(`/documents/${id}/checkpoints/1/package`);
    check(`${label}: a checkpoint opens as the document was then`, count(ui) === atV1, count(ui));
    check(`${label}: and renders`, await rendersAPage(ui));
    check(`${label}: an edit rejects`, await rejects(ui.execute(insert())));
    check(`${label}: its server gives a copy of it`, (await ui.requestRemoteCopy()).length > 100);
    check(`${label}: but isn't asked to checkpoint it`, await rejects(ui.requestRemoteCheckpoint()));
    let joined = true;
    try {
        ui.joinRemoteCollaboration(`${location.origin.replace(/^http/, "ws")}/documents/${id}/collaboration`, "Reader");
    } catch {
        joined = false;
    }
    check(`${label}: it joins no collaboration`, !joined);
    check(`${label}: it saves what it holds`, (await ui.saveToBytes()).length > 100);
    const downloaded = new Promise((resolve) => ui.on("document:downloaded", () => resolve(true)));
    await ui.download("checkpoint");
    check(`${label}: it downloads`, await Promise.race([downloaded, sleep(5000).then(() => false)]));
    check(`${label}: and is as it was`, count(ui) === atV1, count(ui));
}

async function checkpoints(id, before, insert) {
    const { versions } = await (await fetch(`/documents/${id}/checkpoints`)).json();
    check("the checkpoints are listed", versions[0] === 0 && versions[1] === 1 && versions[2] === 2, versions);

    const viewer = await UDocViewer.create(null, licensed);
    await viewer.openRemote(`/documents/${id}/checkpoints/0/package`);
    check("viewer: checkpoint v0 is the document as uploaded", count(viewer) === before, count(viewer));
    await readOnlyCheckpoint("viewer", viewer, id, before + 1, insert);
    viewer.destroy();

    const editor = await UDocEditor.create(null, licensed);
    await readOnlyCheckpoint("editor", editor, id, before + 1, insert);
    check("editor: it stays in view mode", editor.mode === "view", editor.mode);
    editor.setMode("edit");
    check("editor: and can't leave it", editor.mode === "view", editor.mode);

    // On the page, what edits isn't offered: the mode switch, and the tabs that need a feature,
    // on the ribbon's strip or, as View and Present are, menus in the toolbar.
    const container = document.createElement("div");
    container.style.cssText = "width: 1000px; height: 700px";
    document.body.append(container);
    const shown = await UDocEditor.create(container, licensed);
    const offered = () => ({
        modeSwitch: container.querySelector(".udoc-mode-switch")?.checkVisibility() ? 1 : 0,
        tabs: [...container.querySelectorAll(".udoc-toolbar [data-tab]")].map((tab) => tab.dataset.tab),
    });
    await shown.openRemote(`/documents/${id}/package`);
    const editable = offered();
    // In view mode, as a checkpoint is: what is left to tell them apart is what a feature gives.
    shown.setMode("view");
    await until(() => offered().tabs.length > 0);
    const viewed = offered();
    await shown.openRemote(`/documents/${id}/checkpoints/1/package`);
    await until(() => offered().tabs.length > 0);
    const readOnly = offered();
    check("editor on the page: the document offers the mode switch", editable.modeSwitch > 0, JSON.stringify(editable));
    check("editor on the page: a checkpoint doesn't", readOnly.modeSwitch === 0, JSON.stringify(readOnly));
    if (shown.docType === "portable") {
        check("editor on the page: a PDF offers Annotate", viewed.tabs.includes("annotate"), viewed.tabs);
        check("editor on the page: a checkpoint of it doesn't", !readOnly.tabs.includes("annotate"), readOnly.tabs);
    }
    shown.destroy();
    container.remove();

    // The document itself, opened after it, can be edited again.
    await editor.openRemote(`/documents/${id}/package`);
    editor.setMode("edit");
    check("editor: the next document can be edited", editor.mode === "edit", editor.mode);
    const current = count(editor);
    await editor.execute(insert());
    check("editor: and takes an edit", count(editor) === current + 1, count(editor));
    editor.destroy();
}

/** What `ui.download()` hands the browser: the file's name, and its bytes. */
async function downloaded(ui) {
    const createObjectURL = URL.createObjectURL;
    let blob;
    URL.createObjectURL = (object) => {
        blob = object;
        return createObjectURL.call(URL, object);
    };
    let filename;
    const off = ui.on("document:downloaded", (event) => (filename = event.filename));
    try {
        await ui.download();
    } finally {
        URL.createObjectURL = createObjectURL;
        off();
    }
    return { filename, bytes: new Uint8Array(await blob.arrayBuffer()) };
}

const same = (a, b) => a.length === b.length && a.every((byte, at) => byte === b[at]);

/** Download: the file opened while nothing changes it, in the viewer; else a save, as `.xlsx` for a CSV, in the editor. */
window.runDownloads = async (files, options) => {
    const viewer = await UDocViewer.create(null, options);
    const editor = await UDocEditor.create(null, options);
    const decode = (base64) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    try {
        for (const [filename, base64] of Object.entries(files)) {
            const bytes = decode(base64);
            await viewer.open(bytes, { filename });
            const got = await downloaded(viewer);
            check(
                `download: an unchanged ${filename} is the file opened`,
                got.filename === filename && same(got.bytes, bytes),
                got.filename,
            );
        }

        const deck = decode(files["deck.pptx"]);
        await editor.open(deck, { filename: "deck.pptx" });
        const slides = editor.pageCount;
        await editor.execute({ presentation: { editSlide: { command: { createSlide: { index: 0 } } } } });
        const saved = await downloaded(editor);
        check("download: a changed deck is saved", saved.filename === "deck.pptx" && !same(saved.bytes, deck));
        await viewer.open(saved.bytes);
        check("download: with the change", viewer.pageCount === slides + 1, viewer.pageCount);

        const csv = new TextEncoder().encode("Name,Price\r\nTea,1.5\r\n");
        await editor.open(csv, { filename: "prices.csv" });
        const unchanged = await downloaded(editor);
        check("download: an unchanged CSV is the file opened", same(unchanged.bytes, csv), unchanged.filename);
        await editor.execute({
            spreadsheet: { editWorkbook: { command: { createWorksheet: { index: 1, name: "Added" } } } },
        });
        const workbook = await downloaded(editor);
        check("download: a changed CSV is saved as .xlsx", workbook.filename === "prices.xlsx", workbook.filename);
        await viewer.open(workbook.bytes);
        check(
            "download: with the change",
            viewer.sourceFormat === "xlsx" && viewer.sheetCount === 2,
            `${viewer.sourceFormat} ${viewer.sheetCount}`,
        );
    } catch (error) {
        check("the downloads ran to their end", false, error?.stack ?? error);
    } finally {
        viewer.destroy();
        editor.destroy();
    }
    return results;
};

window.runCut = async (id, command, options) => {
    licensed = options;
    try {
        const { before, insert } = await scenario(id, command);
        await checkpoints(id, before, insert);
    } catch (error) {
        check("the scenario ran to its end", false, error?.stack ?? error);
    }
    return results;
};
window.cutReady = true;
