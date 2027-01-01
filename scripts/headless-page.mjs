// What scripts/headless.mjs runs in the browser: the viewer and the editor,
// each created with `null` for its container, on one document of each kind.
// A check that gets no answer fails rather than stalls: waiting on a person
// who isn't there is the way a headless UI goes wrong.
/* global createImageBitmap, document, KeyboardEvent, OffscreenCanvas, window */
import { UDocEditor } from "@docmentis/udoc-editor";
import { UDocViewer } from "@docmentis/udoc-viewer";

/** What every viewer and editor is created with: the license, if any (scripts/e2e-identity.mjs). */
let licensed = {};

/** One blank page, protected by the password "secret" (`qpdf --encrypt secret owner 256`). */
const PROTECTED_PDF =
    "JVBERi0xLjcKJb/3ov4KMSAwIG9iago8PCAvRXh0ZW5zaW9ucyA8PCAvQURCRSA8PCAvQmFzZVZlcnNpb24gLzEuNyAvRXh0ZW5z" +
    "aW9uTGV2ZWwgOCA+PiA+PiAvUGFnZXMgMiAwIFIgL1R5cGUgL0NhdGFsb2cgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL0NvdW50IDEg" +
    "L0tpZHMgWyAzIDAgUiBdIC9UeXBlIC9QYWdlcyA+PgplbmRvYmoKMyAwIG9iago8PCAvTWVkaWFCb3ggWyAwIDAgMjAwIDIwMCBd" +
    "IC9QYXJlbnQgMiAwIFIgL1R5cGUgL1BhZ2UgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0NGIDw8IC9TdGRDRiA8PCAvQXV0aEV2ZW50" +
    "IC9Eb2NPcGVuIC9DRk0gL0FFU1YzIC9MZW5ndGggMzIgPj4gPj4gL0ZpbHRlciAvU3RhbmRhcmQgL0xlbmd0aCAyNTYgL08gPDhm" +
    "OTg3MGU5YjBhNTJjNWRiM2JmOTQ4NGNmNWVkZWE2ZWM0YmIwNzljMGYwNWRmODM5NjA4NmM4ZWZiMjlmY2Y4MjJlOGI3YzJjZWRk" +
    "Y2ZhZTJlNzc5OTU3NGY2MGEwOD4gL09FIDwyMTZlM2M4ZTg5ZjI3MmYwYmU4YWVhODM1ZmZlMWIyMjkwOTIxNDU0ODczZDY5ZWFl" +
    "NWI2ZWM0OTYxNWI5NGY0PiAvUCAtNCAvUGVybXMgPDkyMmYzOGQyMGRkMTI5ZGFmOWUwOTQwNDQ4ZmFhMDE4PiAvUiA2IC9TdG1G" +
    "IC9TdGRDRiAvU3RyRiAvU3RkQ0YgL1UgPGJmNjFhMThiNGNlNjUxMzhmZTBmOTlkZDllNTY1MDQ3MGFlNmFjYThhODQ1MDkyYjhi" +
    "MTFmNjE4MTIzNzlmNjhjNDBjN2JhN2NkOWM3NzE2Nzk4MDRlOTI5YzQ0ZGZhMT4gL1VFIDw1N2M2YWU1MDU5NWYzNGY5YjU1ODYx" +
    "NDMzODVkODc5OWM2OTdlZTA1Nzg4MWQ1NmYyODU5ZmFmYmI0ZWUwNzY2PiAvViA1ID4+CmVuZG9iagp4cmVmCjAgNQowMDAwMDAw" +
    "MDAwIDY1NTM1IGYgCjAwMDAwMDAwMTUgMDAwMDAgbiAKMDAwMDAwMDEzMCAwMDAwMCBuIAowMDAwMDAwMTg5IDAwMDAwIG4gCjAw" +
    "MDAwMDAyNjIgMDAwMDAgbiAKdHJhaWxlciA8PCAvUm9vdCAxIDAgUiAvU2l6ZSA1IC9JRCBbPDdiOTA4YzcyMDUyNTZlNjdjMzM5" +
    "ZTk0ZjllNDdhZjVjPjw3YjkwOGM3MjA1MjU2ZTY3YzMzOWU5NGY5ZTQ3YWY1Yz5dIC9FbmNyeXB0IDQgMCBSID4+CnN0YXJ0eHJl" +
    "Zgo4MDkKJSVFT0YK";

/** Fields no delimiter splits alike, so the engine's guess isn't certain and the UI would ask. */
const AMBIGUOUS_CSV = "a;b,c\nd e\nf|g\th\n";

/** What the demo serves, which scripts/headless.mjs serves here too. */
const PAGED = [
    { path: "/pdf/nasa-hubble-focus-black-holes-ebook.pdf", docType: "portable" },
    { path: "/docx/nasa-artemis-status-report.docx", docType: "wordprocessing" },
    { path: "/pptx/james-webb-space-telescope.pptx", docType: "presentation" },
];
const SHORT_PDF = "/pdf/nasa-hubble-fact-sheet-mission-operations.pdf";
const WORKBOOK = "/xlsx/nasa_asp_schedule_2026_01.xlsx";
const SCHEDULE = "/project/office-tower-construction.xml";
const IMAGE = "/image/stephans-quintet.png";

/** A sticky note, for `addPageAnnotation`, its name and appearance left for the insert to make. */
const NOTE = {
    rect: { x0: 10, y0: 10, x1: 34, y1: 34 },
    contents: "Reviewed",
    name: null,
    modified: null,
    flags: {
        invisible: false,
        hidden: false,
        print: true,
        noZoom: false,
        noRotate: false,
        noView: false,
        readOnly: false,
        locked: false,
        toggleNoView: false,
        lockedContents: false,
    },
    color: null,
    border: null,
    borderStyle: null,
    appearance: null,
    optionalContent: null,
    kind: {
        text: {
            markup: {
                author: null,
                opacity: null,
                subject: null,
                richContents: null,
                replyType: null,
                intent: null,
                created: null,
                popup: null,
                inReplyTo: null,
            },
            open: null,
            icon: "note",
            state: null,
            stateModel: null,
        },
    },
};

const TIMEOUT_MS = 60_000;

const results = [];

/** Run one check, recording whether it passed: a rejection or no answer fails it. */
async function check(name, run) {
    let timer;
    const stalled = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer in ${TIMEOUT_MS} ms`)), TIMEOUT_MS);
    });
    try {
        await Promise.race([run(), stalled]);
        results.push({ name, ok: true });
    } catch (error) {
        results.push({ name, ok: false, error: String(error?.message ?? error) });
    } finally {
        clearTimeout(timer);
    }
}

function expect(condition, what) {
    if (!condition) throw new Error(what);
}

async function rejectsWith(promise, code) {
    let error;
    try {
        await promise;
    } catch (thrown) {
        error = thrown;
    }
    expect(error, `resolved, where it should reject with ${code}`);
    expect(error.code === code, `rejected with ${error.code} (${error.message}), not ${code}`);
}

async function read(path) {
    return new Uint8Array(await (await fetch(path)).arrayBuffer());
}

const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);

/** The pixels of `bytes`, a PNG, or of its part at `x`, `y`. */
async function pixels(bytes, x = 0, y = 0, width, height) {
    const image = await createImageBitmap(new Blob([bytes]));
    const canvas = new OffscreenCanvas(width ?? image.width, height ?? image.height);
    const context = canvas.getContext("2d");
    context.drawImage(image, -x, -y);
    return context.getImageData(0, 0, canvas.width, canvas.height);
}

/** Whether `rect` of the page `ui` shows exports as the part of the whole page at `x`, `y` does. */
async function exportsPart(ui, rect, x, y) {
    const part = await pixels(await ui.exportPageToBytes(0, { png: { scale: 1 } }, { rect }));
    const whole = await ui.exportPageToBytes(0, { png: { scale: 1 } });
    const there = await pixels(whole, x, y, part.width, part.height);
    // A turned page's edges round a level apart.
    return part.data.every((level, i) => Math.abs(level - there.data[i]) <= 1);
}

const startsWith = (bytes, text) => new TextDecoder().decode(bytes.subarray(0, text.length)) === text;

/** What the same calls give a UI that is on the page, to hold the headless one to. */
async function shownPage(Class, bytes, filename) {
    const container = document.createElement("div");
    container.style.cssText = "width: 800px; height: 600px";
    document.body.append(container);
    const ui = await Class.create(container, licensed);
    try {
        await ui.open(bytes, { filename });
        return await ui.exportPageToBytes(0, { png: { scale: 1 } });
    } finally {
        ui.destroy();
        container.remove();
    }
}

async function pagedDocument(Class, label, { path, docType }) {
    const name = `${label} ${path.split("/").pop()}`;
    const filename = path.split("/").pop();
    const bytes = await read(path);
    const ui = await Class.create(null, licensed);
    await check(`${name}: open`, async () => {
        await ui.open(bytes, { filename });
        expect(ui.docType === docType, `docType is ${ui.docType}`);
        expect(ui.pageCount > 0, `pageCount is ${ui.pageCount}`);
        expect(ui.firstSlideNumber === 1, `firstSlideNumber is ${ui.firstSlideNumber}`);
    });
    await check(`${name}: a page exports as a UI on the page exports it`, async () => {
        const png = await ui.exportPageToBytes(0, { png: { scale: 1 } });
        const shown = await shownPage(Class, bytes, filename);
        expect(same(png, shown), `${png.length} bytes, where the UI on the page gave ${shown.length}`);
    });
    await check(`${name}: every page exports as a PDF, and the last renders`, async () => {
        const pdf = await ui.exportToBytes("pdf");
        expect(startsWith(pdf, "%PDF"), "not a PDF");
        expect(ui.pageCount > 1, `pageCount is ${ui.pageCount} once all are composed`);
        const last = await ui.renderPage(ui.pageCount - 1);
        expect(last.width > 0 && last.height > 0, `rendered ${last.width}x${last.height}`);
    });
    await check(`${name}: a page exports as an SVG`, async () => {
        const svg = await ui.exportPageToBytes(0, "svg");
        expect(new TextDecoder().decode(svg).includes("<svg"), "not an SVG");
    });
    await check(`${name}: search`, async () => {
        const matches = await ui.search("the");
        expect(matches.length > 0, "no matches");
    });
    if (docType !== "wordprocessing") {
        await check(`${name}: a search right after the pages shown change finds what they hold`, async () => {
            const all = await ui.search("the");
            await ui.setPageSubset([0, 1]);
            await ui.setPageSubset(null);
            const again = await ui.search("the");
            expect(again.length === all.length, `${again.length} matches, where there were ${all.length}`);
        });
    }
    await check(`${name}: goToPage moves currentPage`, async () => {
        const moved = new Promise((resolve) => ui.on("currentPage:changed", resolve));
        ui.goToPage(1);
        await moved;
        expect(ui.currentPage === 1, `currentPage is ${ui.currentPage}`);
    });
    await check(`${name}: what it saves reopens`, async () => {
        const pages = ui.pageCount;
        const saved = await ui.saveToBytes();
        await ui.open(saved, { filename });
        await ui.exportToBytes("pdf");
        expect(ui.pageCount === pages, `${ui.pageCount} pages, from ${pages}`);
    });
    ui.destroy();
}

async function workbook(Class, label) {
    const ui = await Class.create(null, licensed);
    await check(`${label} workbook: open, and move between sheets`, async () => {
        await ui.open(await read(WORKBOOK), { filename: "schedule.xlsx" });
        expect(ui.docType === "spreadsheet", `docType is ${ui.docType}`);
        expect(ui.sheetCount > 0, `sheetCount is ${ui.sheetCount}`);
        await ui.goToSheet(0);
        expect(ui.sheets[0].kind === "worksheet", `the sheet shown is a ${ui.sheets[0].kind}`);
    });
    await check(`${label} workbook: cells selected by A1 text read back naming their sheet`, async () => {
        const changes = [];
        const listen = (change) => changes.push(change);
        ui.on("selection:changed", listen);
        await ui.selectCells("bd107:$BB$103");
        const [range] = ui.selectedRanges;
        expect(
            ui.selectedRanges.length === 1 && range.endsWith("!BB103:BD107"),
            `selectedRanges are ${ui.selectedRanges}`,
        );
        expect(ui.activeCell?.endsWith("!BB103"), `activeCell is ${ui.activeCell}`);
        const change = changes.at(-1);
        expect(change?.ranges[0] === range && change.activeCell === ui.activeCell, "the event named other cells");
        expect(change.dragging === false, "the event says a drag goes on");
        expect(typeof change.selection?.spreadsheet?.cells === "object", "the event carries no cell selection");
        // Its own text back, with the corner opposite active; whole columns.
        await ui.selectCells([range], { activeCell: range.replace(/BB103:BD107$/, "BD107") });
        expect(ui.activeCell?.endsWith("!BD107"), `activeCell is ${ui.activeCell}`);
        await ui.selectCells("E:C");
        expect(ui.selectedRanges[0]?.endsWith("!C:E") && ui.activeCell?.endsWith("!C1"), `${ui.selectedRanges}`);
        ui.off("selection:changed", listen);
        await rejectsWith(ui.selectCells("Nowhere!A1"), "invalidRequest");
        await rejectsWith(ui.selectCells(["A1", "C3"]), "invalidRequest");
        await rejectsWith(ui.selectCells("BB103:BD107", { activeCell: "BC105" }), "invalidRequest");
        await rejectsWith(ui.selectCells("B0"), "invalidRequest");
        expect(ui.selectedRanges[0]?.endsWith("!C:E"), "a refusal moved the selection");
    });
    await check(`${label} workbook: cells read as their value, text and formula`, async () => {
        const rows = await ui.getCellContent("A1:Z20");
        expect(rows.length === 20 && rows.every((row) => row.length === 26), `read ${rows.length} rows`);
        for (const { value, text, formula } of rows.flat()) {
            expect(typeof text === "string", `text is ${text}`);
            expect(formula === null || /^\{?=/.test(formula), `formula is ${formula}`);
            expect(
                value === null || ["number", "string", "boolean", "object"].includes(typeof value),
                `value is ${value}`,
            );
        }
        expect(
            rows.flat().some((cell) => cell.value !== null && cell.text !== ""),
            "every cell read empty",
        );
        const far = await ui.getCellContent("XFA1:XFD2");
        expect(
            far.flat().every((cell) => cell.value === null && cell.text === "" && cell.formula === null),
            "empty cells read something",
        );
        const column = await ui.getCellContent("A:A");
        expect(column.length > 0 && column.length < 1_048_576, `column A read ${column.length} rows`);
        await rejectsWith(ui.getCellContent("Nowhere!A1"), "invalidRequest");
        await rejectsWith(ui.getCellContent("A1:Z100000"), "invalidRequest");
    });
    await check(`${label} workbook: cells stand where their rectangles are`, async () => {
        const block = await ui.getCellRects("bd107:BB103");
        expect(block.range.endsWith("!BB103:BD107"), `measured ${block.range}`);
        expect(block.rects.length === 1, `${block.rects.length} rectangles`);
        const [{ page, rect }] = block.rects;
        expect(page === 0 && rect.x1 > rect.x0 && rect.y1 > rect.y0 && rect.x0 > 0, `${JSON.stringify(rect)}`);
        // The title's merged cells: a cell in them measures as the merge.
        const anySheet = await ui.getCellRects("bd107:BB103", { anySheet: true });
        expect(JSON.stringify(anySheet) === JSON.stringify(block), `on any sheet ${JSON.stringify(anySheet)}`);
        const merged = await ui.getCellRects("B3");
        expect(!merged.range.endsWith("!B3"), `a merged cell measured as ${merged.range}`);
        await rejectsWith(ui.getCellRects("Nowhere!A1"), "invalidRequest");
    });
    await check(`${label} workbook: a sheet exports as a PNG and an SVG`, async () => {
        const png = await ui.exportPageToBytes(0, { png: { scale: 1 } });
        expect(png[0] === 0x89 && png[1] === 0x50, "not a PNG");
        const svg = await ui.exportPageToBytes(0, "svg");
        expect(new TextDecoder().decode(svg).includes("<svg"), "not an SVG");
    });
    await check(`${label} workbook: exports as a PDF`, async () => {
        expect(startsWith(await ui.exportToBytes("pdf"), "%PDF"), "not a PDF");
    });
    await check(`${label} workbook: renderPage draws the part of the sheet in use, as an export does`, async () => {
        // The export waits for the sheet's fonts, so what renders after has them.
        const png = await ui.exportPageToBytes(0, { png: { scale: 1 } });
        const exported = await createImageBitmap(new Blob([png]));
        const { width, height } = await ui.renderPage(0);
        expect(width === exported.width && height === exported.height, `rendered ${width}x${height}`);
    });
    await check(`${label} workbook: a part of a sheet exports, past the part in use too`, async () => {
        expect(await exportsPart(ui, { x0: 40, y0: 60, x1: 240, y1: 160 }, 40, 60), "not that part of the sheet");
        const { width, height } = await pixels(await ui.exportPageToBytes(0, { png: { scale: 1 } }));
        const past = { x0: 0, y0: 0, x1: width + 50, y1: height + 50 };
        const grown = await pixels(await ui.exportPageToBytes(0, { png: { scale: 1 } }, { rect: past }));
        expect(grown.width === width + 50 && grown.height === height + 50, `${grown.width}x${grown.height}`);
        const empty = { rect: { x0: 5, y0: 5, x1: 5, y1: 9 } };
        await rejectsWith(ui.exportPageToBytes(0, { png: { scale: 1 } }, empty), "invalidRequest");
        await rejectsWith(ui.exportPageToBytes(0, "svg", { rect: past }), "invalidRequest");
    });
    await check(`${label} workbook: a hidden sheet draws, and stays hidden`, async () => {
        const made = await UDocEditor.create(null, licensed);
        await made.open(await read(WORKBOOK), { filename: "schedule.xlsx" });
        const { spreadsheet: created } = await made.execute({
            spreadsheet: { editWorkbook: { command: { createWorksheet: { index: 1, name: "Added" } } } },
        });
        const { ids } = created.workbookEdited.outcome.sheetsInserted;
        // A width of its own, so that no other sheet draws alike.
        const command = { resizeColumns: { first: 0, last: 0, width: { points: 200 } } };
        await made.execute({ spreadsheet: { editWorksheet: { sheet: ids[0], command } } });
        await made.goToSheet(1);
        const shown = await made.exportPageToBytes(0, { png: { scale: 1 } });
        await made.goToSheet(0);
        await made.execute({
            spreadsheet: { editWorkbook: { command: { setSheetState: { ids, state: "hidden" } } } },
        });
        const other = await Class.create(null, licensed);
        await other.open(await made.saveToBytes(), { filename: "hidden.xlsx" });
        made.destroy();
        await rejectsWith(other.goToSheet(1), undefined);
        const hidden = await other.exportPageToBytes(0, { png: { scale: 1 } }, { sheet: 1 });
        expect(same(hidden, shown), `${hidden.length} bytes, where it gave ${shown.length} shown`);
        const { width } = await other.renderPage(0, { sheet: 1 });
        expect(width === (await pixels(shown)).width, `rendered ${width} wide`);
        expect(other.currentSheet === 0, `the sheet shown is ${other.currentSheet}`);
        await rejectsWith(other.renderPage(1, { sheet: 1 }), undefined);
        await rejectsWith(other.renderPage(0, { sheet: 2 }), "invalidRequest");
        await rejectsWith(other.exportPageToBytes(0, "svg", { sheet: -1 }), "invalidRequest");
        other.destroy();
    });
    await check(`${label} workbook: search`, async () => {
        expect((await ui.search("a")).length > 0, "no matches");
    });
    ui.destroy();
}

/** A part of a page is named in the page's own space, whatever turn it shows at. */
async function turnedPage(Class, label) {
    const ui = await Class.create(null, licensed);
    await check(`${label} PDF: a part of a page exports however the page is turned`, async () => {
        // Its page is whole points, so a turn moves it by whole pixels.
        await ui.open(await read(SHORT_PDF), { filename: "short.pdf" });
        const { width, height } = await ui.renderPage(0);
        const rect = { x0: 100, y0: 150, x1: 300, y1: 250 };
        for (const [turn, x, y] of [
            [0, rect.x0, rect.y0],
            [90, height - rect.y1, rect.x0],
            [180, width - rect.x1, height - rect.y1],
            [270, rect.y0, width - rect.x1],
        ]) {
            ui.setPageRotation(turn);
            expect(await exportsPart(ui, rect, x, y), `another part, turned ${turn}`);
        }
    });
    ui.destroy();
}

/** What goes on paper is the document's, whichever view shows it. */
async function paper(Class, label) {
    const ui = await Class.create(null, licensed);
    const print = async (options) => {
        const printed = new Promise((resolve) => ui.on("document:printed", resolve));
        await ui.print({ quality: "draft", ...options });
        return (await printed).pageCount;
    };
    const portrait = (page) => page.height > page.width;
    /** The pages of the PDF the document exports as. */
    const pdf = async (options) => {
        const opened = await Class.create(null, licensed);
        await opened.open(await ui.exportToBytes("pdf", options), { filename: "printed.pdf" });
        const exported = { pageCount: opened.pageCount, portrait: portrait(await opened.renderPage(0)) };
        opened.destroy();
        return exported;
    };
    await check(`${label} paper: a document shown pageless prints on its pages`, async () => {
        await ui.open(await read(PAGED[1].path), { filename: "report.docx" });
        await ui.setWordprocessingView("pageless");
        await rejectsWith(ui.setWordprocessingView("outline"), undefined);
        const { pageCount } = await pdf();
        const printed = await print();
        expect(ui.pageCount === 1, `shown pageless, pageCount is ${ui.pageCount}`);
        expect(pageCount > 1 && printed === pageCount, `printed ${printed} pages, of the PDF's ${pageCount}`);
        expect(ui.wordprocessingView === "pageless", `the view is ${ui.wordprocessingView}`);
    });
    await check(`${label} paper: a deck prints its slides or the view named, and renders what shows`, async () => {
        await ui.open(await read(PAGED[2].path), { filename: "deck.pptx" });
        expect(!(await pdf()).portrait, "the slides exported portrait");
        const notes = await pdf({ view: "notesPage" });
        expect(notes.portrait && notes.pageCount === ui.pageCount, `exported ${JSON.stringify(notes)}`);
        expect(!portrait(await ui.renderPage(0)), "the slide shown rendered portrait");
        expect(!(await pdf()).portrait, "one export's view was kept for the next");
        await ui.setPresentationView("notesPage");
        await rejectsWith(ui.setPresentationView("outline"), undefined);
        expect(ui.presentationView === "notesPage", `the view is ${ui.presentationView}`);
        expect(portrait(await ui.renderPage(0)), "the notes page shown rendered landscape");
        expect(!(await pdf()).portrait, "with its notes pages shown, a deck's PDF isn't its slides");
        expect(!(await pdf({ view: "normal" })).portrait, "the slides named exported portrait");
        expect((await print({ view: "notesPage" })) === ui.pageCount, "printed other pages than the notes pages");
        for (const view of ["slideMaster", "resource"]) {
            await rejectsWith(ui.exportToBytes("pdf", { view }), "invalidRequest");
            await rejectsWith(ui.print({ view }), "invalidRequest");
        }
    });
    await check(`${label} paper: a worksheet's Page Layout view shows the pages it prints on`, async () => {
        const changes = [];
        ui.on("sheetView:changed", ({ view }) => changes.push(view));
        await ui.open(await read(WORKBOOK), { filename: "schedule.xlsx" });
        await ui.goToSheet(0);
        await ui.setSheetView("normal");
        expect(ui.pageCount === 1, `the grid has ${ui.pageCount} pages`);
        const printed = await print({ sheets: [0] });
        expect(ui.sheetView === "normal" && ui.pageCount === 1, "printing the grid showed its paper");
        await ui.setSheetView("pageLayout");
        await rejectsWith(ui.setSheetView("print"), undefined);
        expect(ui.pageCount === printed, `shows ${ui.pageCount} pages, where ${printed} printed`);
        expect((await print({ sheets: [0] })) === printed, "printed other pages than the ones shown");
        const { pageCount } = await pdf({ sheets: [0] });
        expect(pageCount === printed, `the PDF has ${pageCount} pages, of the sheet's ${printed}`);
        const page = await ui.renderPage(0);
        expect(page.width < 2000 && page.height < 2000, `a page rendered ${page.width}x${page.height}`);
        const [{ rect }] = (await ui.getCellRects("B3")).rects;
        expect(rect.x1 > rect.x0 && rect.y1 > rect.y0, `${JSON.stringify(rect)}`);
        expect(ui.currentSheet === 0, `the sheet shown is ${ui.currentSheet}`);
        await ui.setSheetView("normal");
        expect(ui.pageCount === 1 && ui.currentPage === 0, `page ${ui.currentPage} of ${ui.pageCount}`);
        expect(changes.slice(-3).join() === "normal,pageLayout,normal", `changed to ${changes}`);
    });
    await check(`${label} paper: a workbook prints the sheets named, every one by default`, async () => {
        const made = await UDocEditor.create(null, licensed);
        await made.open(await read(WORKBOOK), { filename: "schedule.xlsx" });
        await made.execute({
            spreadsheet: { editWorkbook: { command: { createWorksheet: { index: 1, name: "Added" } } } },
        });
        await ui.open(await made.saveToBytes(), { filename: "two.xlsx" });
        made.destroy();
        await ui.goToSheet(1);
        const first = await print({ sheets: [0] });
        expect((await print({ sheets: [1] })) === 1, "the blank sheet printed other than its one page");
        const all = await print();
        expect(all > first && (await pdf()).pageCount === all, `printed ${all} pages, of which the first's ${first}`);
        expect((await pdf({ sheets: [1, 0] })).pageCount === first + 1, "the PDF isn't the two sheets named");
        expect((await print({ sheets: [1, 0], pages: [0, 1] })) === 2, "pages aren't counted through the sheets");
        const missing = { sheets: [ui.sheetCount] };
        for (const call of [() => ui.print(missing), () => ui.exportToBytes("pdf", missing)]) {
            const refused = await call().then(
                () => false,
                () => true,
            );
            expect(refused, "a sheet there isn't was taken");
        }
    });
    await check(`${label} paper: a schedule's Page Layout shows the pages it prints on`, async () => {
        const changes = [];
        ui.on("projectLayout:changed", ({ layout }) => changes.push(layout));
        const refused = await ui.setProjectLayout("pageLayout").then(
            () => false,
            () => true,
        );
        expect(refused, "a deck took a schedule's layout");
        expect(ui.projectView === null, `a deck shows the view ${ui.projectView}`);
        await ui.open(await read(SCHEDULE), { filename: "schedule.xml" });
        expect(ui.projectLayout === "normal" && ui.pageCount === 1, `${ui.projectLayout}, ${ui.pageCount} pages`);
        await ui.setProjectView("task");
        await rejectsWith(ui.setProjectView("rows"), undefined);
        await rejectsWith(ui.setProjectLayout("rows"), undefined);
        await ui.setProjectLayout("pageLayout");
        expect(ui.projectView === "task", `on paper the view is ${ui.projectView}`);
        const letter = { pageCount: ui.pageCount, width: (await ui.renderPage(0)).width };
        expect((await pdf()).pageCount === letter.pageCount, `shows ${letter.pageCount} pages, not the PDF's`);
        await ui.setPrintSetup({ paper: "a3" });
        const a3 = { pageCount: ui.pageCount, width: (await ui.renderPage(0)).width };
        expect(
            a3.pageCount < letter.pageCount && a3.width > letter.width,
            `on A3 ${JSON.stringify(a3)}, on US Letter ${JSON.stringify(letter)}`,
        );
        expect((await print()) === a3.pageCount, "printed other pages than the ones shown");
        ui.goToPage(1);
        expect((await print({ paper: "letter" })) === letter.pageCount, "the print didn't take its own paper");
        expect((await pdf({ paper: "letter" })).pageCount === letter.pageCount, "the PDF didn't take its own paper");
        const shown = { pageCount: ui.pageCount, width: (await ui.renderPage(0)).width };
        expect(
            shown.pageCount === a3.pageCount && shown.width === a3.width && ui.currentPage === 1,
            `then shows page ${ui.currentPage} of ${JSON.stringify(shown)}, not 1 of ${JSON.stringify(a3)}`,
        );
        const spread = await print({ timescale: "asShown" });
        expect(spread > a3.pageCount, `as shown it printed ${spread} pages, and fitted ${a3.pageCount}`);
        expect((await print()) === a3.pageCount, "one print's timescale changed the setup");
        await ui.setProjectLayout("normal");
        expect(ui.pageCount === 1 && ui.currentPage === 0, `page ${ui.currentPage} of ${ui.pageCount}`);
        expect(changes.join() === "normal,pageLayout,normal", `changed to ${changes}`);
    });
    await check(
        `${label} paper: a schedule shows and searches the view it is set to, and prints the one named`,
        async () => {
            const changes = [];
            ui.on("projectView:changed", ({ view }) => changes.push(view));
            const tasks = { pageCount: (await pdf()).pageCount, found: (await ui.search("$145.00/h")).length };
            await ui.setProjectView("resource");
            expect(ui.projectView === "resource" && ui.projectLayout === "normal", `${ui.projectView}`);
            expect(ui.pageCount === 1, `the resources are ${ui.pageCount} pages`);
            const found = (await ui.search("$145.00/h")).length;
            expect(found === 1 && tasks.found === 0, `found ${found} among resources, ${tasks.found} among tasks`);
            const resources = (await pdf({ view: "resource" })).pageCount;
            expect(resources < tasks.pageCount, `${resources} pages of resources, ${tasks.pageCount} of tasks`);
            expect((await pdf()).pageCount === tasks.pageCount, "with its resources shown, the PDF isn't of the tasks");
            await ui.setProjectLayout("pageLayout");
            expect(ui.projectView === "resource", `on paper the view is ${ui.projectView}`);
            expect(ui.pageCount === resources, `shows ${ui.pageCount} pages, where the PDF has ${resources}`);
            expect((await print()) === tasks.pageCount, "with its resources shown, the print isn't of the tasks");
            expect((await print({ view: ui.projectView })) === resources, "printed other pages than the ones shown");
            await ui.setProjectView("task");
            expect(ui.projectLayout === "pageLayout", `back on the tasks the layout is ${ui.projectLayout}`);
            expect(
                ui.pageCount === tasks.pageCount,
                `shows ${ui.pageCount} pages, where the PDF has ${tasks.pageCount}`,
            );
            // The other view prints without showing, so the reader stays put.
            ui.goToPage(1);
            expect((await pdf({ view: "resource" })).pageCount === resources, "the PDF isn't of the view named");
            // Each resource and, under it, each task it is on, where a row was one.
            const usage = (await pdf({ view: "resourceUsage" })).pageCount;
            expect(usage > resources, `the resources' usage is ${usage} pages, the resources ${resources}`);
            // Each task and, under it, each resource on it.
            const work = (await pdf({ view: "taskUsage" })).pageCount;
            expect(work > tasks.pageCount, `the tasks' usage is ${work} pages, the tasks ${tasks.pageCount}`);
            // Each resource in a row several times as tall.
            const histogram = (await pdf({ view: "resourceHistogram" })).pageCount;
            expect(histogram > resources, `the histogram is ${histogram} pages, the resources ${resources}`);
            // Each task in a box, several to a sheet across and down.
            const network = (await pdf({ view: "networkDiagram" })).pageCount;
            expect(network > 1, `the network diagram is ${network} pages`);
            // A month to a sheet.
            const calendar = (await pdf({ view: "calendar" })).pageCount;
            expect(calendar > 1, `the calendar is ${calendar} pages`);
            expect((await print({ view: "resource" })) === resources, "the print isn't of the view named");
            expect(ui.currentPage === 1, `a view printed moved the reader to page ${ui.currentPage}`);
            await rejectsWith(ui.exportToBytes("pdf", { view: "notesPage" }), "invalidRequest");
            expect(changes.join() === "resource,task", `changed to ${changes}`);
        },
    );
    ui.destroy();
}

async function image(Class, label) {
    const ui = await Class.create(null, licensed);
    await check(`${label} image: open and render`, async () => {
        await ui.open(await read(IMAGE), { filename: "image.png" });
        expect(ui.docType === "image", `docType is ${ui.docType}`);
        expect((await ui.renderPage(0)).width > 0, "rendered nothing");
    });
    ui.destroy();
}

/** What the UI asks a person: each is answered without one. */
async function nobodyToAsk(Class, label) {
    const protectedPdf = Uint8Array.from(atob(PROTECTED_PDF), (c) => c.charCodeAt(0));
    const ui = await Class.create(null, licensed);
    await check(`${label}: a protected PDF with no password rejects`, () =>
        rejectsWith(ui.open(protectedPdf, { filename: "protected.pdf" }), "passwordRequired"),
    );
    await check(`${label}: a protected PDF with the wrong password rejects`, () =>
        rejectsWith(ui.open(protectedPdf, { filename: "protected.pdf", password: "wrong" }), "passwordRequired"),
    );
    await check(`${label}: a protected PDF with its password opens`, async () => {
        await ui.open(protectedPdf, { filename: "protected.pdf", password: "secret" });
        expect(ui.pageCount === 1, `pageCount is ${ui.pageCount}`);
    });
    await check(`${label}: a CSV no delimiter splits alike opens on the likeliest`, async () => {
        await ui.open(new TextEncoder().encode(AMBIGUOUS_CSV), { filename: "ambiguous.csv" });
        expect(ui.docType === "spreadsheet", `docType is ${ui.docType}`);
    });
    await check(`${label}: an extension document rejects`, () =>
        rejectsWith(ui.open("https://www.canva.com/design/DAFexample/view"), "unsupported"),
    );
    await check(`${label}: video rejects`, () =>
        rejectsWith(ui.open(new Uint8Array([0]), { filename: "clip.mp4", format: "mp4" }), "unsupported"),
    );
    await check(`${label}: it opens another document after a rejection`, async () => {
        await ui.open(await read(SHORT_PDF), { filename: "short.pdf" });
        expect(ui.pageCount === 2, `pageCount is ${ui.pageCount}`);
    });
    await check(`${label}: print with no options prints every page`, async () => {
        const printed = new Promise((resolve) => ui.on("document:printed", resolve));
        await ui.print();
        const { pageCount } = await printed;
        expect(pageCount === 2, `printed ${pageCount} pages`);
    });
    ui.destroy();
}

/** Nothing of a headless UI reaches the page around it. */
async function nothingOnThePage(Class, label) {
    // The frames of earlier prints among them, each of which goes a while after it.
    const before = new Set(document.body.children);
    const ui = await Class.create(null, licensed);
    await check(`${label}: adds nothing to the page`, async () => {
        await ui.open(await read(SHORT_PDF), { filename: "short.pdf" });
        expect(document.querySelector(".udoc-ui-root") === null, "a root on the page");
        expect(
            [...document.body.children].every((element) => before.has(element)),
            "the body gained an element",
        );
    });
    await check(`${label}: print with no options prints a rendered document's every page`, async () => {
        const slides = await Class.create(null, licensed);
        await slides.open(await read("/pptx/james-webb-space-telescope.pptx"), { filename: "deck.pptx" });
        const printed = new Promise((resolve) => slides.on("document:printed", resolve));
        await slides.print();
        const { pageCount } = await printed;
        expect(pageCount === slides.pageCount, `printed ${pageCount} of ${slides.pageCount} pages`);
        slides.destroy();
    });
    await check(`${label}: leaves the page's shortcuts alone`, async () => {
        const key = { key: "z", ctrlKey: true, metaKey: true, bubbles: true, cancelable: true };
        expect(document.body.dispatchEvent(new KeyboardEvent("keydown", key)), "took Ctrl+Z");
    });
    ui.destroy();
}

/** The editor's edits, on a document saved and reopened. */
async function editing() {
    const ui = await UDocEditor.create(null, licensed);
    await check("editor: execute, undo and redo change the pages", async () => {
        await ui.open(await read(SHORT_PDF), { filename: "short.pdf" });
        await ui.execute({ portable: { editPage: { command: { createPage: { index: 0 } } } } });
        expect(ui.pageCount === 3, `${ui.pageCount} pages after inserting one`);
        await ui.undo();
        expect(ui.pageCount === 2, `${ui.pageCount} pages after undo`);
        await ui.redo();
        expect(ui.pageCount === 3, `${ui.pageCount} pages after redo`);
    });
    await check("editor: an edit is in what it saves", async () => {
        const saved = await ui.saveToBytes({ format: "pdf" });
        await ui.open(saved, { filename: "short.pdf" });
        expect(ui.pageCount === 3, `${ui.pageCount} pages reopened`);
    });
    await check("editor: an annotation goes on and comes off", async () => {
        const added = await ui.addPageAnnotation(0, NOTE);
        expect(
            (await ui.getPageAnnotations(0)).some((a) => a.name === added.name),
            "not on the page",
        );
        await ui.removePageAnnotation(0, added.name);
        expect(!(await ui.getPageAnnotations(0)).some((a) => a.name === added.name), "still on the page");
    });
    await check("editor: replaceMatches types over every match, and one undo puts them back", async () => {
        await ui.open(await read("/docx/nasa-artemis-status-report.docx"), { filename: "report.docx" });
        const count = async (query) => (await ui.find(query, { caseSensitive: true })).length;
        const found = await ui.find("Artemis", { caseSensitive: true });
        expect(found.length > 1, `${found.length} matches`);
        const replaced = await ui.replaceMatches(found, "Project Zephyr");
        expect(replaced === found.length, `${replaced} of ${found.length} replaced`);
        expect((await count("Artemis")) === 0, `${await count("Artemis")} matches left`);
        expect((await count("Project Zephyr")) === found.length, `${await count("Project Zephyr")} replacements`);
        await ui.undo();
        expect((await count("Artemis")) === found.length, `${await count("Artemis")} matches after one undo`);
    });
    await check("editor: replaceMatches rejects on a PDF", async () => {
        await ui.open(await read(SHORT_PDF), { filename: "short.pdf" });
        const code = await ui.replaceMatches(await ui.find("Hubble"), "x").then(
            () => "nothing: it resolved",
            (error) => error.code ?? error.message,
        );
        expect(code === "unsupported", `it rejected with ${code}`);
    });
    await check("editor: insertImage selects the picture on a slide", async () => {
        await ui.open(await read("/pptx/james-webb-space-telescope.pptx"), { filename: "deck.pptx" });
        await ui.insertImage(await read(IMAGE), "image/png");
        expect((await ui.selection())?.presentation?.shapes, "nothing selected");
    });
    await check("editor: insertImage selects the picture on a PDF's page", async () => {
        await ui.open(await read(SHORT_PDF), { filename: "short.pdf" });
        await ui.insertImage(await read(IMAGE), "image/png");
        expect((await ui.selection())?.portable?.objects?.ids.length === 1, "the picture isn't selected");
    });
    await check("editor: each sheet keeps its view as sheets come and go before it", async () => {
        await ui.open(await read(WORKBOOK), { filename: "schedule.xlsx" });
        await ui.setSheetView("pageLayout");
        const pages = ui.pageCount;
        const shows = (sheet, view) =>
            expect(
                ui.currentSheet === sheet && ui.sheetView === view && ui.pageCount === (view === "normal" ? 1 : pages),
                `sheet ${ui.currentSheet} shows in ${ui.sheetView}, ${ui.pageCount} pages of ${pages}`,
            );
        await ui.execute({
            spreadsheet: { editWorkbook: { command: { createWorksheet: { index: 0, name: "Added" } } } },
        });
        shows(1, "pageLayout");
        await ui.goToSheet(0);
        shows(0, "normal");
        await ui.goToSheet(1);
        shows(1, "pageLayout");
        await ui.undo();
        shows(0, "pageLayout");
        await ui.setSheetView("normal");
        shows(0, "normal");
    });
    ui.destroy();
}

/** A Word template's tags, the data that fills them, and the text that makes. */
const TEMPLATE_TAGS =
    'Proposal for {{customer.name}}: {{#member in team join ", "}}{{member.name}} ({{member.role}}){{/member}}';
const TEMPLATE_DATA = {
    customer: { name: "Acme" },
    team: [
        { name: "Paula Ortiz", role: "Director" },
        { name: "Ryan Brooks", role: "Analyst" },
    ],
};
const TEMPLATE_FILLED = "Proposal for Acme: Paula Ortiz (Director), Ryan Brooks (Analyst)";

/** Open the report in `ui` and make it a template, its document number the tags. */
async function makeTemplate(ui) {
    await ui.open(await read("/docx/nasa-artemis-status-report.docx"), { filename: "report.docx" });
    const found = await ui.find("ESDMD-2024-0042", { caseSensitive: true });
    expect(found.length === 1, `${found.length} matches for the document number`);
    await ui.replaceMatches(found, TEMPLATE_TAGS);
    await ui.execute({ automation: "makeTemplate" });
}

/** Whether the Word document in `bytes` reads as the template filled. */
async function filledIn(bytes) {
    const reader = await UDocEditor.create(null, licensed);
    try {
        await reader.open(bytes, { filename: "proposal.docx" });
        return new TextDecoder().decode(await reader.saveToBytes({ format: "txt" })).includes(TEMPLATE_FILLED);
    } finally {
        reader.destroy();
    }
}

/** generateToBytes, called straight after what makes the document a template:
 *  the edit, and the open. */
async function templates() {
    await check("editor: generateToBytes fills a template straight after it is made", async () => {
        const ui = await UDocEditor.create(null, licensed);
        try {
            await makeTemplate(ui);
            expect(await filledIn(await ui.generateToBytes(TEMPLATE_DATA)), "the instance isn't filled in");
        } finally {
            ui.destroy();
        }
    });
    await check("editor: generateToBytes fills a template straight after it opens", async () => {
        const author = await UDocEditor.create(null, licensed);
        let template;
        try {
            await makeTemplate(author);
            template = await author.saveToBytes();
        } finally {
            author.destroy();
        }
        const ui = await UDocEditor.create(null, licensed);
        try {
            await ui.open(template, { filename: "proposal-template.docx" });
            expect(await filledIn(await ui.generateToBytes(TEMPLATE_DATA)), "the instance isn't filled in");
        } finally {
            ui.destroy();
        }
    });
}

/** A teardown ends what's in flight: the caller hears, and nothing goes uncaught. */
async function destroyedAtOnce(Class, label) {
    const bytes = await read(SHORT_PDF);
    await check(`${label}: destroy straight after open reports nothing`, async () => {
        const ui = await Class.create(null, licensed);
        await ui.open(bytes, { filename: "short.pdf" });
        ui.destroy();
    });
    await check(`${label}: a call in flight at destroy rejects`, async () => {
        const ui = await Class.create(null, licensed);
        await ui.open(bytes, { filename: "short.pdf" });
        const exporting = ui.exportToBytes("pdf");
        ui.destroy();
        await rejectsWith(exporting, "invalidRequest");
    });
}

/** Two headless editors in one collaboration: an edit reaches the other. */
async function collaboration() {
    await check("editor: an edit reaches another headless editor", async () => {
        const id = await UDocEditor.startLocalCollaborationService(await read(SHORT_PDF), licensed);
        const [one, other] = await Promise.all([UDocEditor.create(null, licensed), UDocEditor.create(null, licensed)]);
        await one.openLocal(id);
        await other.openLocal(id);
        one.joinLocalCollaboration(id, "One");
        other.joinLocalCollaboration(id, "Other");
        const reached = new Promise((resolve) => {
            const poll = setInterval(() => {
                if (other.pageCount === 3) {
                    clearInterval(poll);
                    resolve();
                }
            }, 100);
        });
        await one.execute({ portable: { editPage: { command: { createPage: { index: 0 } } } } });
        await reached;
        expect(other.pageCount === 3, `the other has ${other.pageCount} pages`);
        one.destroy();
        other.destroy();
    });
}

window.runHeadless = async (options) => {
    licensed = options;
    for (const [label, Class] of [
        ["viewer", UDocViewer],
        ["editor", UDocEditor],
    ]) {
        for (const sample of PAGED) await pagedDocument(Class, label, sample);
        await turnedPage(Class, label);
        await workbook(Class, label);
        await paper(Class, label);
        await image(Class, label);
        await nobodyToAsk(Class, label);
        await nothingOnThePage(Class, label);
        await destroyedAtOnce(Class, label);
    }
    await editing();
    await templates();
    await collaboration();
    return results;
};
window.headlessReady = true;
