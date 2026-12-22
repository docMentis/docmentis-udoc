// udoc-mcp's link to a document, for a client that shows no MCP Apps
// (scripts/e2e.mjs): the real server, called by a real MCP client, and the
// address show_document gives opened in headless Chrome, as a person opens it,
// with nothing around the page and nothing the browser is told to allow.
//
// The browser is the machine's Chrome, as scripts/headless.mjs says, or else
// Playwright's Chromium.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { check, finish, SAMPLES, sleep, until } from "./e2e-harness.mjs";
import { environment, license } from "./e2e-identity.mjs";
import { root } from "./packages.mjs";

const { resolve } = createRequire(join(root, "packages/udoc-mcp/package.json"));
const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/client")));
const { StdioClientTransport } = await import(pathToFileURL(resolve("@modelcontextprotocol/client/stdio")));

/** One red pixel. */
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

/** Screenshots go here, for a person to look at, where it's set. */
const shots = process.env["UDOC_E2E_SHOTS"];
if (shots) await mkdir(shots, { recursive: true });

const directory = await mkdtemp(join(tmpdir(), "udoc-e2e-mcp-link-"));
const file = (name) => join(directory, name);
const sample = async (path, name) => {
    await writeFile(file(name), await readFile(join(SAMPLES, path)));
    return file(name);
};

/** An agent's client, one with a terminal and no more, and the server it starts. */
async function connect() {
    const client = new Client(
        { name: "udoc-e2e", title: "E2E Agent", version: "1.0.0" },
        { versionNegotiation: { mode: "auto" } },
    );
    await client.connect(
        new StdioClientTransport({
            command: process.execPath,
            args: [join(root, "packages/udoc-mcp/dist/server/main.js")],
            // What it keeps of the documents shown goes with the suite, not among the user's own.
            env: { PATH: process.env["PATH"] ?? "", ...environment, XDG_STATE_HOME: join(directory, "state") },
            stderr: "inherit",
        }),
    );
    /** Call tool `name`, which must work: its JSON, and the texts of its result. */
    const call = async (name, args) => {
        const { content, isError } = await client.callTool({ name, arguments: args });
        const texts = content.flatMap((part) => (part.type === "text" ? [part.text] : []));
        if (isError) throw new Error(`${name}: ${texts[0]?.slice(0, 400)}`);
        return { ...JSON.parse(texts[0]), texts };
    };
    return {
        call,
        edit: (document, tool, input) => call("edit_document", { document, tool, input }),
        read: (document, tool, input = {}) => call("read_document", { document, tool, input }),
        close: () => client.close(),
    };
}

const launch = (options) => chromium.launch({ channel: "chrome", ...options }).catch(() => chromium.launch(options));
const browser = await launch();
const { call, edit, read, close } = await connect();

/** The link at `url`, opened in a browser of its own. */
async function openLink(url) {
    const context = await browser.newContext({ viewport: { width: 1200, height: 850 } });
    const page = await context.newPage();
    const problems = [];
    const elsewhere = new Set();
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
        if (process.env["UDOC_E2E_VERBOSE"]) console.log(`    [page] ${message.type()}: ${message.text()}`);
    });
    page.on("request", (request) => {
        const { protocol, host } = new URL(request.url());
        if (protocol.startsWith("http")) elsewhere.add(host);
    });
    await page.goto(url);
    return {
        page,
        problems,
        /** The hosts it has asked for anything. */
        elsewhere,
        live: () => until(() => page.locator("#viewer[data-ready]").count(), 200),
        notes: (text) => until(async () => (await page.locator("#note").textContent()) === text),
        /** Resolves with whether it's on page `number`, in about six seconds. */
        isOn: (number) =>
            until(
                async () => (await page.getByRole("textbox", { name: "Page number" }).inputValue()) === String(number),
            ),
        modes: page.getByRole("button", { name: /^Editor Mode/ }),
        edit: async () => {
            await page.getByRole("button", { name: /^Editor Mode/ }).click();
            await page.getByRole("option", { name: /^Edit/ }).click();
        },
        shot: async (name) => {
            if (shots) await page.screenshot({ path: join(shots, `link-${name}.png`) });
        },
        close: () => context.close(),
    };
}

/** What the agent is told of the one person in `document`. */
const person = async (document) => {
    const { collaborators } = await read(document, "get_editor_state");
    return collaborators.length === 1 ? collaborators[0] : undefined;
};

const PARTS = {
    "a Word document": async () => {
        const path = await sample("docx/nasa-artemis-status-report.docx", "status.docx");
        const { document, texts } = await call("open_document", { path });
        check("the agent is told how the person can see it", /show_document gives a link/.test(texts[1]));
        const shown = await call("show_document", { document });
        check("it gives a link on this computer", /^http:\/\/127\.0\.0\.1:\d+\/[\w-]+$/.test(shown.url), shown.url);
        const tab = await openLink(shown.url);
        check("which opens the document in the browser", await tab.live());
        check("under its name", (await tab.page.title()) === "status.docx");
        check("for the person to edit", await until(() => tab.modes.count()));
        await tab.shot("word");

        const { matches } = await read(document, "find_text", { query: "Artemis" });
        // The last page is too short to scroll to the top, so the one before it.
        const { at, start, end, page } = matches.findLast((match) => match.page < matches.at(-1).page);
        await edit(document, "replace_text", { at, start, end, paragraphs: [{ text: "ARTEMIS" }] });
        check(`it goes to the page the agent edits, ${page}`, await tab.isOn(page));

        const again = await call("show_document", { document, page: 1 });
        check("the link stays the same", again.url === shown.url);
        check("and the tab goes where the agent shows", await tab.isOn(1));
        // The title, across the middle of the cover.
        const word = async () => {
            for (let y = 380; y < 460; y += 15) {
                await tab.page.mouse.move(490, y, { steps: 3 });
                await sleep(200);
                await tab.page.mouse.dblclick(490, y, { delay: 40 });
                await sleep(700);
                const { text } = (await person(document))?.selected?.bodyText?.selection?.range ?? {};
                if (text) return text;
            }
            return undefined;
        };
        check("the agent is told the word they select", (await word()) === "Artemis");
        const named = (await person(document)).name;
        check("under the name it was given for them", shown.texts[1].includes(`\`${named}\``), named);

        await tab.edit();
        await word();
        await tab.page.keyboard.type("Zebras", { delay: 40 });
        check(
            "the agent finds what they type",
            await until(async () => (await read(document, "find_text", { query: "Zebras" })).matches.length === 1),
        );
        // They're elsewhere now, and stay there for an edit, but not for what they ask to see.
        await edit(document, "find_and_replace_text", { query: "Zebras", replacement: "Zebra" }).catch(() => {});
        await call("show_document", { document, page: 4 });
        check("it goes where the agent shows as they work in it", await tab.isOn(4));

        const before = await readFile(path);
        const downloading = tab.page.waitForEvent("download");
        await tab.page.getByRole("button", { name: "Menu", exact: true }).click();
        await tab.shot("word-menu");
        await tab.page.getByRole("menuitem", { name: "Download" }).click();
        const download = await downloading;
        check("they download it, under its name", download.suggestedFilename() === "status.docx");
        await download.saveAs(file("downloaded.docx"));
        const copy = await call("open_document", { path: file("downloaded.docx"), briefing: false });
        const found = await read(copy.document, "find_text", { query: "Zebra" });
        check("with what they typed", found.matches.length === 1);
        await call("close_document", { document: copy.document });
        check("and the file is as it was", before.equals(await readFile(path)));
        await call("save_document", { document });

        const second = await openLink(shown.url);
        check("the link opens in a second tab too", (await second.live()) && (await second.isOn(4)));
        await second.close();

        await call("close_document", { document });
        check("the tab says the document is closed", await tab.notes("Closed"));
        check("and shows its file, to read", await tab.live());
        check("not to edit", (await tab.modes.count()) === 0);
        await tab.shot("word-closed");
        // What it needs of the web is the fonts the document names and, with no license, its permit.
        const hosts = [...tab.elsewhere].filter((host) => !/^(127\.0\.0\.1:\d+$|fonts\.)/.test(host));
        const permit = license ? "" : "www.docmentis.com";
        check("all of the engine came from this computer", hosts.join(", ") === permit, hosts.join(", "));
        check("nothing went wrong in the page", tab.problems.length === 0, tab.problems.slice(0, 4).join(" | "));
        const late = await tab.page.goto(shown.url);
        check("the link opens no more", late.status() === 404);
        check("and says why", /isn't open any more/.test(await tab.page.locator("body").textContent()));
        await tab.close();
    },

    "a PDF": async () => {
        const { document } = await call("open_document", {
            path: join(SAMPLES, "pdf/nasa-earth-art.pdf"),
            briefing: false,
        });
        const tab = await openLink((await call("show_document", { document })).url);
        check("the link opens it", await tab.live());
        // Along "National Aeronautics and", at the top right of the cover.
        let told;
        for (let y = 168; y < 182 && !told; y += 4) {
            await tab.page.mouse.move(790, y, { steps: 3 });
            await sleep(200);
            await tab.page.mouse.down();
            await tab.page.mouse.move(905, y, { steps: 8 });
            await tab.page.mouse.up();
            await sleep(500);
            told = (await person(document))?.selected?.documentText;
        }
        check("the agent is told the text they select", /Aeronautics/.test(told?.text), JSON.stringify(told));
        await tab.shot("pdf");
        check("nothing went wrong in the page", tab.problems.length === 0, tab.problems.slice(0, 4).join(" | "));
        await tab.close();
        // A page that's closed has no time to say so: it goes quiet, for the engine's 30 seconds.
        check(
            "with the tab closed, no one is in it",
            await until(async () => (await read(document, "get_editor_state")).collaborators.length === 0, 240),
        );
        await call("close_document", { document });
    },

    "a workbook": async () => {
        const { document } = await call("create_document", { format: "xlsx" });
        await edit(document, "create_worksheet", { name: "Plan" });
        await edit(document, "set_sheet_cell_content", { sheet: "Sheet1", at: "B200", rows: [["=2*3"]] });
        const tab = await openLink((await call("show_document", { document, sheet: "Plan" })).url);
        check("the link opens it", await tab.live());
        const sheet = async () => (await person(document))?.selected?.cells?.sheet;
        await tab.page.mouse.click(400, 400);
        check("at the sheet the agent shows", await until(async () => (await sheet()) === "Plan"), await sheet());
        await tab.page.keyboard.type("Zebras", { delay: 40 });
        check(
            "to look at, until they choose to edit",
            (await read(document, "find_text", { query: "Zebras" })).matches.length === 0,
        );
        check("nothing went wrong in the page", tab.problems.length === 0, tab.problems.slice(0, 4).join(" | "));
        await tab.close();
        await call("close_document", { document, discard: true });
    },

    "a picture": async () => {
        await writeFile(file("logo.png"), Buffer.from(PNG, "base64"));
        const { document } = await call("open_document", { path: file("logo.png"), briefing: false });
        const tab = await openLink((await call("show_document", { document })).url);
        check("the link opens it", await tab.live());
        await edit(document, "rotate_pages", { pages: [1] });
        check("which the agent edits beside them", (await tab.modes.count()) === 1);
        check("nothing went wrong in the page", tab.problems.length === 0, tab.problems.slice(0, 4).join(" | "));
        await tab.close();
        await call("close_document", { document, discard: true });
    },

    "a server that ends": async () => {
        const other = await connect();
        const { document } = await other.call("create_document", { format: "docx" });
        const tab = await openLink((await other.call("show_document", { document })).url);
        check("the link opens the document", await tab.live());
        await other.close();
        check("and says so once the server has ended", await tab.notes("No longer open"));
        const kept = await readdir(join(directory, "state", "docMentis", "udoc-mcp", "packages"));
        check("which keeps no package of a document nobody edited", kept.length === 0, kept);
        await tab.shot("ended");
        await tab.close();
    },
};

const only = process.argv[2];
try {
    for (const [name, run] of Object.entries(PARTS)) {
        if (only && !name.includes(only)) continue;
        console.log(`\n[e2e] === ${name}`);
        try {
            await run();
        } catch (error) {
            check(`${name}: the part runs`, false, String(error?.stack ?? error).slice(0, 600));
        }
    }
} finally {
    await browser.close();
    await close();
    await rm(directory, { recursive: true, force: true });
}
finish();
