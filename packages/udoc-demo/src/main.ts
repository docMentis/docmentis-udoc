import "./style.css";
import { h } from "./dom.js";
import { Header } from "./shell/Header.js";
import { Sidebar } from "./shell/Sidebar.js";
import { OptionsModal, type OptionGroup } from "./shell/OptionsModal.js";
import { Stage } from "./stage/Stage.js";
import { UDocEditor } from "@docmentis/udoc-editor";
import type { RibbonTabStyle, UDocEditorOptions, ViewControlsPlacement } from "@docmentis/udoc-editor";
import { FILE_ACCEPT, DEFAULT_SAMPLE, findSample, sampleFile, type SampleDoc } from "./samples.js";
import { getTheme, toggleTheme } from "./theme.js";
import { MODES, type Mode } from "./types.js";

const root = document.getElementById("app");
if (!root) throw new Error("#app not found");

// --- options spec ---------------------------------------------------------
// Each item's id is the `UDocEditorOptions` key it sets, its default the
// editor's own (the Developer item's, the demo's).
const OPTION_GROUPS: OptionGroup[] = [
    {
        title: "UI",
        items: [
            { kind: "toggle", id: "showToolbar", label: "Toolbar", default: true },
            { kind: "toggle", id: "showFullscreenButton", label: "Fullscreen Button", default: true },
            { kind: "toggle", id: "showDownloadButton", label: "Download Button", default: true },
            { kind: "toggle", id: "showPrintButton", label: "Print Button", default: true },
            { kind: "toggle", id: "showThemeButton", label: "Theme Button", default: true },
            { kind: "toggle", id: "showDeveloperButton", label: "Developer Button", default: true },
            {
                kind: "select",
                id: "viewControlsPlacement",
                label: "View Controls",
                default: "",
                options: [
                    { value: "", label: "Default" },
                    { value: "floating", label: "Floating Toolbar" },
                    { value: "top-toolbar", label: "Top Toolbar" },
                    { value: "status-bar", label: "Bottom Toolbar" },
                ],
            },
            {
                kind: "select",
                id: "ribbonTabStyle",
                label: "Ribbon Tabs",
                default: "auto",
                options: [
                    { value: "auto", label: "Auto" },
                    { value: "icon", label: "Icons" },
                    { value: "text", label: "Text" },
                ],
            },
            {
                kind: "toggle",
                id: "showRuler",
                label: "Ruler",
                hint: "paged documents; hidden in View mode",
                default: true,
            },
            {
                kind: "toggle",
                id: "showFormulaBar",
                label: "Formula Bar",
                hint: "spreadsheets",
                default: true,
            },
            {
                kind: "toggle",
                id: "showPageControls",
                label: "Page Controls",
                hint: "Edit mode",
                default: false,
            },
        ],
    },
    {
        title: "Left Panel",
        items: [
            { kind: "toggle", id: "showLeftPanel", label: "Left Panel", default: true },
            { kind: "toggle", id: "showThumbnailPanel", label: "Thumbnail Panel", default: true },
            { kind: "toggle", id: "showOutlinePanel", label: "Outline Panel", default: true },
            { kind: "toggle", id: "showLayersPanel", label: "Layers Panel", default: true },
        ],
    },
    {
        title: "Right Panel",
        items: [
            { kind: "toggle", id: "showRightPanel", label: "Right Panel", default: true },
            { kind: "toggle", id: "showSearchPanel", label: "Search Panel", default: true },
            { kind: "toggle", id: "showSearchTether", label: "Search Tether", default: true },
            { kind: "toggle", id: "showCommentsPanel", label: "Comments Panel", default: true },
            { kind: "toggle", id: "showCommentTether", label: "Comment Tether", default: true },
            { kind: "toggle", id: "showCommentMarkup", label: "Comment Markup", default: true },
            { kind: "toggle", id: "showRevisionsPanel", label: "Revisions Panel", default: true },
            { kind: "toggle", id: "showRevisionTether", label: "Revision Tether", default: true },
        ],
    },
    {
        title: "Notes",
        items: [
            {
                kind: "select",
                id: "presentationView",
                label: "View",
                hint: "presentations",
                default: "normal",
                options: [
                    { value: "normal", label: "Normal" },
                    { value: "notesPage", label: "Notes Page" },
                ],
            },
            { kind: "toggle", id: "showNotesPanel", label: "Notes Panel", hint: "presentations", default: false },
        ],
    },
    {
        title: "Features",
        items: [
            {
                kind: "toggle",
                id: "enableCopy",
                label: "Copy",
                hint: "View mode",
                default: true,
            },
            {
                kind: "toggle",
                id: "enableAnnotation",
                label: "Annotation",
                hint: "PDF",
                default: true,
            },
            {
                kind: "toggle",
                id: "enableFormFilling",
                label: "Form Filling",
                hint: "PDF",
                default: true,
            },
        ],
    },
    {
        title: "Fonts",
        items: [
            {
                kind: "toggle",
                id: "enableGoogleFonts",
                label: "Google Fonts",
                hint: "fetch a font the document names from Google Fonts",
                default: true,
            },
            {
                kind: "toggle",
                id: "enableCanvasFonts",
                label: "Canvas Fonts",
                hint: "allow viewer / editor to use font on this device",
                default: true,
            },
        ],
    },
    {
        title: "Locale",
        items: [
            {
                kind: "select",
                id: "locale",
                label: "Language",
                default: "en",
                options: [
                    { value: "en", label: "English" },
                    { value: "zh-CN", label: "中文 (简体)" },
                    { value: "zh-TW", label: "中文 (繁體)" },
                    { value: "ja", label: "日本語" },
                    { value: "ko", label: "한국어" },
                    { value: "es", label: "Español" },
                    { value: "fr", label: "Français" },
                    { value: "de", label: "Deutsch" },
                    { value: "pt-BR", label: "Português (Brasil)" },
                    { value: "ar", label: "العربية" },
                    { value: "ru", label: "Русский" },
                ],
            },
        ],
    },
];

// --- components -----------------------------------------------------------
const fileInput = h("input", { type: "file", accept: FILE_ACCEPT, style: "display:none" });

const stage = new Stage((message) => showError(message), getTheme());

const optionsModal = new OptionsModal(OPTION_GROUPS, (id, value) => void setOption(id, value));

/**
 * Apply an option from the dialog: live through the editor's setter where it
 * has one, else by rebuilding the editors with it.
 */
function setOption(id: string, value: boolean | string): Promise<void> {
    switch (id) {
        case "viewControlsPlacement": {
            // Default, "": the doc type's own placement.
            const placement = (value || null) as ViewControlsPlacement | null;
            return stage.setOptions({ viewControlsPlacement: placement }, (ed) =>
                ed.setViewControlsPlacement(placement),
            );
        }
        case "ribbonTabStyle": {
            const style = value as RibbonTabStyle;
            return stage.setOptions({ ribbonTabStyle: style }, (ed) => ed.setRibbonTabStyle(style));
        }
        case "showRuler": {
            const visible = value as boolean;
            return stage.setOptions({ showRuler: visible }, (ed) => {
                if (ed instanceof UDocEditor) ed.setShowRuler(visible);
            });
        }
        default:
            // The base color, the chrome, copy, annotating, form filling and
            // the language: read only at create.
            return stage.setOptions({ [id]: value } as UDocEditorOptions);
    }
}

const header = new Header({
    onModeChange: (mode) => {
        if (mode === shownMode) return;
        pushAddress({ mode });
        void setMode(mode);
    },
    onToggleTheme: () => {
        const theme = toggleTheme();
        header.setTheme(theme);
        stage.setTheme(theme);
    },
});

const sidebar = new Sidebar({
    onOpenFile: () => fileInput.click(),
    onOpenUrl: () => void openUrl(),
    onOpenWebPage: () => void openWebPage(),
    onSelectDoc: (doc) => {
        pushAddress({ sample: sampleFile(doc) });
        void openSample(doc);
    },
    onOpenOptions: () => optionsModal.open(),
});

root.appendChild(h("div", { class: "demo-root" }, header.el, h("div", { class: "demo-body" }, sidebar.el, stage.el)));
document.body.appendChild(fileInput);

header.setTheme(getTheme());

// --- address --------------------------------------------------------------
// The page's address names what the demo shows, so a link opens it there: the
// mode, `?mode=`, and the document, a sample by its file's name, `?sample=`.
// Each change the user makes to them is a new entry in the browser's history,
// and going back or forward shows its entry's again.

/** The mode the demo is in; `null` before the first. */
let shownMode: Mode | null = null;

/**
 * The document asked for last, by a name for it: `sample=<file>`, as the
 * address names it, or `file=<name>`, `url=<url>` or `page=<url>` for one it
 * can't name. `null` before the first.
 */
let shownDoc: string | null = null;

/** The page's address with `changes` made to its parameters: a `null` removes one. */
function addressWith(changes: Record<string, string | null>): URL {
    const url = new URL(location.href);
    for (const [name, value] of Object.entries(changes)) {
        if (value === null) url.searchParams.delete(name);
        else url.searchParams.set(name, value);
    }
    return url;
}

/** Make `changes` to the address in a new history entry, unless they change nothing. */
function pushAddress(changes: Record<string, string | null>): void {
    const url = addressWith(changes);
    if (url.href !== location.href) history.pushState(null, "", url);
}

/** The mode the address names; View when it names none. */
function addressedMode(): Mode {
    const mode = new URLSearchParams(location.search).get("mode");
    return MODES.find((m) => m.id === mode)?.id ?? "view";
}

/**
 * Show what the address names, where it isn't shown already: on load, and as
 * the user goes back or forward. An entry that names no document is a file's
 * or a URL's the user opened, which it can't open again, so what is open
 * stays.
 */
async function showAddress(): Promise<void> {
    const mode = addressedMode();
    if (mode !== shownMode) await setMode(mode);
    // Read again: the address may have moved on while the mode was set.
    const sample = findSample(new URLSearchParams(location.search).get("sample"));
    if (sample && shownDoc !== `sample=${sampleFile(sample)}`) await openSample(sample);
}

// --- actions --------------------------------------------------------------
function defaultCollapsed(mode: Mode): boolean {
    // Expanded by default in Edit and View (room to spare); folded in the split
    // modes (AI / Co-edit), where the second pane competes for width.
    return mode !== "edit" && mode !== "view";
}

async function setMode(mode: Mode): Promise<void> {
    shownMode = mode;
    header.setMode(mode);
    sidebar.setCollapsed(defaultCollapsed(mode));
    await stage.setMode(mode);
}

async function fetchBytes(path: string): Promise<Uint8Array> {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`fetch ${path} → ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
}

async function openSample(doc: SampleDoc): Promise<void> {
    // Named by its file, not its title: the name is what a download saves.
    const name = sampleFile(doc);
    const asked = `sample=${name}`;
    shownDoc = asked;
    sidebar.setActiveDoc(doc.path);
    try {
        // An online video streams from its site's address, where the viewer
        // or the editor reaches it.
        if (doc.slug !== undefined) {
            await stage.openDoc({ name, source: doc.path, viewOnly: true });
            return;
        }
        const bytes = await fetchBytes(doc.path);
        // Another document was asked for while this one downloaded.
        if (shownDoc !== asked) return;
        await stage.openDoc({ name, source: bytes, ...(doc.slideShow && { slideShow: true }) });
    } catch (err) {
        console.error("udoc: failed to open sample", err);
        showError(`Could not load "${doc.name}".`);
    }
}

/**
 * Ask for a document the address can't name, `asked` (see `shownDoc`): a file
 * or a URL. Its entry names none, so the one open before is an entry back.
 */
function askUnnamed(asked: string): string {
    shownDoc = asked;
    sidebar.setActiveDoc(null);
    pushAddress({ sample: null });
    return asked;
}

async function openUrl(): Promise<void> {
    const url = prompt("Enter document URL:");
    if (!url) return;
    askUnnamed(`url=${url}`);
    try {
        // The URL itself: the viewer fetches it, or streams it — a video
        // site's or an HLS stream's, which a fetch here couldn't.
        await stage.openDoc({ name: url.split("/").pop() || url, source: url });
    } catch (err) {
        console.error("udoc: failed to open URL", err);
        showError("Could not load that URL.");
    }
}

async function openWebPage(): Promise<void> {
    const url = prompt("Enter web page URL:");
    if (!url) return;
    askUnnamed(`page=${url}`);
    try {
        // Framed as a web page, which no URL says it is: given no format, the
        // viewer would fetch it as a document.
        await stage.openDoc({ name: url.split("/").pop() || url, source: url, format: "url", viewOnly: true });
    } catch (err) {
        console.error("udoc: failed to open web page", err);
        showError("Could not open that web page.");
    }
}

fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    askUnnamed(`file=${file.name}`);
    // The file as picked: the viewer reads it, or a video plays from it.
    void stage.openDoc({ name: file.name, source: file });
    fileInput.value = "";
});

let errorEl: HTMLElement | null = null;
function showError(message: string): void {
    if (!errorEl) {
        errorEl = h("div", { class: "demo-error" });
        document.body.appendChild(errorEl);
    }
    errorEl.textContent = message;
    errorEl.classList.add("show");
    setTimeout(() => errorEl?.classList.remove("show"), 5000);
}

// --- boot -----------------------------------------------------------------
async function main(): Promise<void> {
    document.body.appendChild(optionsModal.el);
    // The first entry names a mode and a document as every other does: View,
    // and the default sample, where the link named none.
    const named = findSample(new URLSearchParams(location.search).get("sample")) !== undefined;
    history.replaceState(
        history.state,
        "",
        addressWith({ mode: addressedMode(), ...(named ? {} : { sample: sampleFile(DEFAULT_SAMPLE) }) }),
    );
    window.addEventListener("popstate", () => void showAddress());
    await showAddress();
}

void main();

// HMR: editors own workers; reload to get a clean slate.
if (import.meta.hot) {
    import.meta.hot.accept(() => window.location.reload());
}
