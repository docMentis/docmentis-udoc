// udoc-mcp's app as a client that shows MCP Apps shows it (scripts/e2e.mjs): the
// page the real server serves, in a sandboxed iframe under the policy a client
// gives it, in headless Chrome, its calls going through a real MCP client to the
// server, and back, as the agent works on the document.
//
// The app loads the engine from jsDelivr, at the version the packages pin. Here
// that's answered with the engine the packages link, so the suite runs on the
// same one at both ends.
//
// The browser is the machine's Chrome, as scripts/headless.mjs says, or else
// Playwright's Chromium.
/* global window, document */
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { build } from "esbuild";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";
import { chromium } from "playwright";
import { check, finish, SAMPLES, sleep, until } from "./e2e-harness.mjs";
import { environment, license } from "./e2e-identity.mjs";
import { root } from "./packages.mjs";

const { resolve } = createRequire(join(root, "packages/udoc-mcp/package.json"));
const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/client")));
const { StdioClientTransport } = await import(pathToFileURL(resolve("@modelcontextprotocol/client/stdio")));

const MIME_TYPE = "text/html;profile=mcp-app";
/**
 * Where the app is served from. Under a license, it's a domain the license
 * doesn't name, as a client's is. In free mode, it's the suites' own, so its
 * opens count as no one's usage.
 */
const APP_ORIGIN = license ? "https://app.docmentis.test" : "https://e2e.docmentis.test";
const HOST_ORIGIN = "https://host.docmentis.test";
/** A client's page of another site than its apps, as Claude's is: the browser gives the two a process each. */
const OTHER_SITE = "https://client.example";

/** The directory `@docmentis/udoc-wasm` serves its files from. */
const ENGINE = fileURLToPath(new URL("../", bundledWasmUrl));
const TYPES = { ".wasm": "application/wasm", ".json": "application/json" };

/** Screenshots go here, for a person to look at, where it's set. */
const shots = process.env["UDOC_E2E_SHOTS"];
if (shots) await mkdir(shots, { recursive: true });

/** The policy Claude gives an app's page that declares `csp`, as measured (docs/design/tools-mcp-app.md). */
const asClaude = ({ connectDomains, resourceDomains }) => {
    const resources = resourceDomains.join(" ");
    return [
        "default-src 'none'",
        `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data: ${resources}`,
        "worker-src 'self' blob:",
        `style-src 'self' 'unsafe-inline' ${resources}`,
        `img-src 'self' data: blob: ${resources}`,
        `font-src 'self' data: ${resources}`,
        `connect-src 'self' blob: data: ${connectDomains.join(" ")}`,
    ].join("; ");
};

/** The policy the MCP Apps spec has for a page that declares nothing: no engine, no worker, no network. */
const asSpec = () =>
    "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data:; connect-src 'none'";

const directory = await mkdtemp(join(tmpdir(), "udoc-e2e-mcp-app-"));
const file = (name) => join(directory, name);
/** A client that shows MCP Apps, and the server it starts. */
async function connect() {
    const client = new Client(
        { name: "udoc-e2e", title: "E2E Agent", version: "1.0.0" },
        {
            versionNegotiation: { mode: "auto" },
            capabilities: { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [MIME_TYPE] } } },
        },
    );
    await client.connect(
        new StdioClientTransport({
            command: process.execPath,
            args: [join(root, "packages/udoc-mcp/dist/server/main.js")],
            // What it keeps of the documents shown goes with the suite, not among the user's own.
            env: { PATH: process.env["PATH"] ?? "", ...environment, XDG_STATE_HOME: file("state") },
            stderr: "inherit",
        }),
    );
    return client;
}
const client = await connect();
/** Calls through `client` of a tool by name, which must work: its whole result, and its JSON. */
const calling = (client) => async (name, args) => {
    const result = await client.callTool({ name, arguments: args });
    const text = result.content.find(({ type }) => type === "text")?.text ?? "";
    if (result.isError) throw new Error(`${name}: ${text.slice(0, 400)}`);
    return { result, args, ...JSON.parse(text) };
};
const call = calling(client);
const edit = (document, tool, input) => call("edit_document", { document, tool, input });

/** The app's page, and what it declares, as `client` reads it. */
const readApp = async (client) => (await client.readResource({ uri: "ui://docmentis/document.html" })).contents[0];
const { text: html, mimeType, _meta: meta } = await readApp(client);
check("the server serves the app as an MCP App", mimeType === MIME_TYPE && html.startsWith("<!doctype html>"));

const bundled = await build({
    entryPoints: [join(root, "scripts/e2e-mcp-app-host.mjs")],
    bundle: true,
    format: "esm",
    write: false,
    logLevel: "warning",
});
const hostScript = bundled.outputFiles[0].text;

const launch = (options) => chromium.launch({ channel: "chrome", ...options }).catch(() => chromium.launch(options));
/** A browser that lets no page reach the computer it's on without asking, as a person's own does. */
const browser = await launch();
/** One that lets any, as Claude Desktop does. */
const desktop = await launch({ args: ["--disable-features=LocalNetworkAccessChecks"] });

/** The characters of the longest answer an app was given. */
let longest = 0;

/** How often an app asked docMentis for a permit, or told it of a document opened. */
let contacts = 0;

/**
 * A client's window, `width` wide, which gives the apps in it the policy
 * `policy` makes. Its page is at `origin`: at another site, the keyboard goes
 * from one to the other as it does in Claude, and the screen is of the plain
 * density, as Playwright draws such an app at half its size on a denser one.
 * Its apps reach the server on this computer, unless it's one that `reaches`
 * none, or one that `prompts`: the person is asked first, as in ChatGPT, which
 * here is until `answer` is called, where the page declares that it needs to. It
 * may have them ask another copy of the server than the agent's, `asks`, and say
 * what the page `declares` as another read it.
 */
async function openClient(
    policy,
    {
        width = 720,
        theme = "light",
        origin = HOST_ORIGIN,
        prompts = false,
        reaches = !prompts,
        asks = client,
        declares = meta,
    } = {},
) {
    const deviceScaleFactor = origin === HOST_ORIGIN ? 2 : 1;
    const context = await (reaches ? desktop : browser).newContext({
        viewport: { width, height: 900 },
        deviceScaleFactor,
    });
    context.on("request", (request) => {
        if (new URL(request.url()).host === "www.docmentis.com") contacts++;
    });
    const problems = [];
    const asked = new Set();
    await context.route(`${origin}/**`, (route) =>
        route.fulfill(
            new URL(route.request().url()).pathname === "/host.js"
                ? { contentType: "text/javascript", body: hostScript }
                : {
                      contentType: "text/html",
                      body: `<!doctype html><style>body{margin:0}</style><script type="module" src="/host.js"></script>`,
                  },
        ),
    );
    await context.route(`${APP_ORIGIN}/**`, (route) =>
        route.fulfill({
            contentType: "text/html",
            headers: { "Content-Security-Policy": policy(declares.ui.csp) },
            body: html,
        }),
    );
    await context.route("https://cdn.jsdelivr.net/npm/@docmentis/**", async (route) => {
        const path = /\/udoc-wasm@[^/]+\/dist\/(.+)$/.exec(new URL(route.request().url()).pathname)?.[1];
        asked.add(path);
        await route.fulfill({
            contentType: TYPES[extname(path)] ?? "application/octet-stream",
            headers: { "Access-Control-Allow-Origin": "*" },
            body: await readFile(join(ENGINE, path)),
        });
    });
    let answer;
    if (prompts) {
        const answered = new Promise((resolve) => (answer = resolve));
        let held = 0;
        // With no window to ask in, Chrome refuses at once, so it's here that what the app asks for is held.
        await context.route("http://127.0.0.1:*/**", async (route) => {
            const first = held++ === 0;
            const allowed = await answered;
            // The first has been held for so long that the server has hung up on it.
            await (allowed && !first ? route.continue() : route.abort("connectionclosed"));
        });
    }
    const page = await context.newPage();
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
        if (process.env["UDOC_E2E_VERBOSE"] && !/^(Parsed|Sending) message/.test(message.text()))
            console.log(`    [page] ${message.type()}: ${message.text()}`);
    });
    await page.exposeFunction("callTool", async (params) => {
        const result = await asks.callTool(params);
        longest = Math.max(longest, JSON.stringify(result).length);
        return result;
    });
    await page.goto(`${origin}/`);
    await page.waitForFunction("window.hostReady === true");
    let count = 0;
    /** Show the app with what `call` gave, as the client does beside a call's result. */
    const show = async ({ result, args }, mode = "inline", { lets = false, adds = {}, refuses = false } = {}) => {
        const index = await page.evaluate(
            ([src, shown]) => window.mount(src, shown),
            [
                `${APP_ORIGIN}/app-${count++}.html`,
                {
                    input: args,
                    result,
                    lets,
                    adds,
                    refuses,
                    allow: prompts && declares["openai/ui"]?.permissions.loopbackNetwork ? "loopback-network" : "",
                    context: {
                        theme,
                        displayMode: mode,
                        availableDisplayModes: ["inline", "fullscreen"],
                        containerDimensions: mode === "inline" ? { width, maxHeight: 2000 } : { width, height: 900 },
                        locale: "en-US",
                    },
                },
            ],
        );
        if (mode !== "inline") await page.evaluate(([i, to]) => window.display(i, to), [index, mode]);
        const frame = page.frames().find((candidate) => candidate.url().endsWith(`/app-${index}.html`));
        const ready = () => frame.locator("#viewer[data-ready]").count();
        const app = {
            index,
            frame,
            /** Resolves with whether the viewer has the document, in half a minute. */
            live: () => until(ready, 200),
            /** Resolves with whether the app has told the model something `pattern` finds, in about six seconds. */
            tells: (pattern) => until(async () => pattern.test((await app.said()).context ?? "")),
            notes: (text) => until(async () => (await frame.locator("#note").textContent()) === text),
            /** Switch the editor to `Edit`, or another of its modes, as the person does. */
            mode: async (name) => {
                await frame.getByRole("button", { name: /^Editor Mode/ }).click();
                await frame.getByRole("option", { name: new RegExp(`^${name}`) }).click();
            },
            save: frame.locator("#save"),
            downloads: frame.locator("#download"),
            /** Resolves with whether the person can edit the document. */
            edits: () => until(() => frame.getByRole("button", { name: /^Editor Mode/ }).count()),
            /** How many switches there are to the mode that edits: none for one to watch. */
            modes: () => frame.getByRole("button", { name: /^Editor Mode/ }).count(),
            /** Choose Download in the editor's menu, as the person does. */
            download: async () => {
                await frame.getByRole("button", { name: "Menu", exact: true }).click();
                await frame.getByRole("menuitem", { name: "Download" }).click();
            },
            /** The files the client has been given for the person, by name. */
            files: async () =>
                (await app.said()).files.map(({ uri, mimeType, blob }) => ({
                    name: uri.replace("file:///", ""),
                    mimeType,
                    bytes: Buffer.from(blob, "base64"),
                })),
            said: () => page.evaluate((i) => window.said(i), index),
            /** How much of what shows is of color `[r, g, b]`, give or take the edges, from 0 to 1. */
            colored: async (color) => {
                const shot = await frame.locator("#stage").screenshot();
                return page.evaluate(([png, of]) => window.share(png, of), [shot.toString("base64"), color]);
            },
            shot: async (name) => {
                if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
            },
        };
        return app;
    };
    /**
     * Open the file at `path` with the app, as ChatGPT does from the file's card
     * in the chat: the call that shows the app doesn't say where the file is, and
     * each the app makes does.
     */
    const openCard = async (path) => {
        const args = { file: { name: basename(path), resourceUri: "codex-resource://file" } };
        const result = await asks.callTool({ name: "view_file", arguments: args });
        return show({ result, args }, "fullscreen", { adds: { "openai/resource": { path } } });
    };
    /**
     * Double-click in `app`, `across` of the way across it and further down
     * from the first of `down` to the last, until a word is selected that the
     * model is told: resolves with it.
     */
    const selectWord = async (app, across, [from, to]) => {
        const box = await app.frame.locator("#stage").boundingBox();
        const x = box.x + box.width * across;
        for (let down = from; down < to; down += 0.02) {
            const y = box.y + box.height * down;
            // It rests there first, as a person's does, for the viewer to see what's under it.
            await page.mouse.move(x, y, { steps: 3 });
            await sleep(200);
            await page.mouse.dblclick(x, y, { delay: 40 });
            await sleep(900);
            const word = /"selected":.*"text":"(\w+)"/.exec((await app.said()).context)?.[1];
            if (word) return word;
        }
        return undefined;
    };
    /** Put the client's own text box over the corner of the window, as a chat has one beside its apps. */
    const chat = async () => {
        await page.evaluate(() => {
            const box = document.createElement("input");
            box.id = "chat";
            box.style.cssText = "position: fixed; right: 0; bottom: 0; width: 160px; height: 24px";
            document.body.append(box);
        });
        const box = page.locator("#chat");
        return {
            click: () => box.click(),
            /** Type `text` as a person does, and resolve with whether all of it is in the box. */
            takes: async (text) => {
                await box.evaluate((input) => (input.value = ""));
                await page.keyboard.type(text, { delay: 60 });
                return (await box.inputValue()) === text;
            },
        };
    };
    /** Answer for the person whether the apps may reach this computer. */
    const allow = async (allowed) => {
        // Left open, as what it sets goes when it does.
        const session = await browser.newBrowserCDPSession();
        const { targetInfos } = await session.send("Target.getTargets");
        const { browserContextId } = targetInfos.find(({ url }) => url === `${origin}/`);
        const setting = allowed ? "granted" : "denied";
        for (const of of [origin, APP_ORIGIN]) {
            const permission = { name: "loopback-network" };
            await session.send("Browser.setPermission", { permission, setting, origin: of, browserContextId });
        }
        answer(allowed);
    };
    return { page, show, openCard, selectWord, chat, problems, asked, allow, close: () => context.close() };
}

/** A PNG of `side` pixels square, all `[r, g, b]`. */
function square(side, [r, g, b]) {
    const chunk = (type, data) => {
        const body = Buffer.concat([Buffer.from(type), data]);
        const length = Buffer.alloc(4);
        length.writeUInt32BE(data.length);
        const sum = Buffer.alloc(4);
        sum.writeUInt32BE(crc32(body));
        return Buffer.concat([length, body, sum]);
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(side, 0);
    header.writeUInt32BE(side, 4);
    header.set([8, 2, 0, 0, 0], 8);
    const row = Buffer.from([0, ...Array.from({ length: side }, () => [r, g, b]).flat()]);
    const rows = deflateSync(Buffer.concat(Array.from({ length: side }, () => row)));
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return Buffer.concat([signature, chunk("IHDR", header), chunk("IDAT", rows), chunk("IEND", Buffer.alloc(0))]);
}

const RED = [220, 20, 60];
await writeFile(file("red.png"), square(40, RED));

const CHANGED = "Its file has been changed by something else since it was opened.";
const NO_FILE = "It has no file yet. Ask in the chat to save it, and say where.";
const ALLOW = "To edit here, allow access to this device.";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** The suite's parts, each in a window of its own. */
const PARTS = {
    "a client that runs several copies": async () => {
        // As ChatGPT's desktop app: its page is read from one that ends at once, before there's a document, and kept;
        // the agent's calls go to another, and the app's to a third, which has no document.
        const reader = await connect();
        const { _meta: declares } = await readApp(reader);
        await reader.close();
        const [asks, agent] = [await connect(), await connect()];
        const call = calling(agent);
        const edit = (document, tool, input) => call("edit_document", { document, tool, input });
        const deck = await call("create_document", { format: "pptx" });
        const first = await edit(deck.document, "create_slide", { layout: "Title and Content" });
        check("the page asks to reach this computer", Boolean(declares["openai/ui"]?.permissions.loopbackNetwork));

        const ui = await openClient(asClaude, { asks, declares });
        const app = await ui.show(deck);
        check("the view opens the document, which its own copy hasn't", await app.live());
        check("for the person to edit", await app.edits());
        check("with the server's engine", ui.asked.size === 0, [...ui.asked].join(", "));
        const last = await edit(deck.document, "create_slide", { layout: "Blank" });
        check("it goes to the agent's edit", await app.tells(new RegExp(`"id":"${last.id}","number":2`)));
        await call("save_document", { document: deck.document, path: file("copies.pptx") });
        await edit(deck.document, "delete_slides", { slides: [first.id] });
        check("and follows the next", await app.tells(new RegExp(`"id":"${last.id}","number":1`)));
        check("there's an edit to save", await until(() => app.save.isEnabled()));
        await app.save.click();
        check("the person saves it", await app.notes("Saved"));
        const { documents } = await call("list_documents", {});
        check(
            "which the agent knows",
            documents.find(({ document }) => document === deck.document)?.unsavedChanges === false,
        );
        await app.shot("copies");

        // Where the client lets no page reach this computer, it follows through the tools all the same.
        const apart = await openClient(asClaude, { asks, declares, reaches: false });
        const watched = await apart.show(await call("show_document", { document: deck.document }));
        check("one that can't reach it opens the document too", await watched.live());
        check("to watch", (await watched.modes()) === 0 && !(await watched.save.isVisible()));
        const added = await edit(deck.document, "create_slide", { layout: "Blank" });
        check("and goes to the next edit", await watched.tells(new RegExp(`"id":"${added.id}","number":2`)));

        await call("close_document", { document: deck.document, discard: true });
        check("it's told the document is closed", await watched.notes("Closed"));
        const problems = [...ui.problems, ...apart.problems];
        check("nothing went wrong in the page", problems.length === 0, problems.join(" | "));
        await Promise.all([ui.close(), apart.close(), asks.close(), agent.close()]);
    },

    "a file's card": async () => {
        // As in ChatGPT's desktop app again: the app asks a copy of the server that isn't the agent's.
        const [asks, agent] = [await connect(), await connect()];
        const { tools } = await asks.listTools();
        const { entrypoints } = tools.find(({ name }) => name === "view_file")._meta["openai/ui"];
        check("the client is told which files the app opens", entrypoints[0].extensions.includes(".pptx"));
        const call = calling(agent);
        const edit = (document, tool, input) => call("edit_document", { document, tool, input });
        const deck = await call("create_document", { format: "pptx" });
        const first = await edit(deck.document, "create_slide", { layout: "Title and Content" });
        await call("save_document", { document: deck.document, path: file("card.pptx") });

        const { _meta: declares } = await readApp(asks);
        const ui = await openClient(asClaude, { asks, declares });
        const app = await ui.openCard(file("card.pptx"));
        check("it opens the document the agent has open from the file", await app.live());
        check("for the person to edit", await app.edits());
        const second = await edit(deck.document, "create_slide", { layout: "Blank" });
        check("which shows the agent's edits", await app.tells(new RegExp(`"id":"${second.id}","number":2`)));
        await call("show_document", { document: deck.document });
        await edit(deck.document, "delete_slides", { slides: [first.id] });
        check("and still does once the agent shows it in the chat too", await app.tells(/"number":1\}/));
        await app.shot("card");
        await call("save_document", { document: deck.document });
        await call("close_document", { document: deck.document });
        check("until it's closed", await app.notes("Closed"));

        const report = file("card.docx");
        await writeFile(report, await readFile(join(SAMPLES, "docx/nasa-artemis-status-report.docx")));
        const alone = await ui.openCard(report);
        check("it opens a file the agent doesn't have open", await alone.live());
        await alone.mode("Edit");
        check("the person has a word selected", (await ui.selectWord(alone, 0.4, [0.15, 0.8])) !== undefined);
        await ui.page.keyboard.type("Zebras", { delay: 40 });
        await alone.shot("card-alone");
        await alone.download();
        check("they download it", await until(async () => (await alone.files()).length === 1));
        await writeFile(file("card-copy.docx"), (await alone.files())[0].bytes);
        const { document } = await call("open_document", { path: file("card-copy.docx"), briefing: false });
        const input = { query: "Zebras" };
        const { matches } = await call("read_document", { document, tool: "find_text", input });
        check("with what they typed", matches.length === 1);

        const none = await ui.openCard(file("none.pptx"));
        const why = async () => /There is no file at /.test(await none.frame.locator("body").innerText());
        check("a file that isn't there says so", await until(why));
        await none.shot("card-none");
        check("with the server's engine", ui.asked.size === 0, [...ui.asked].join(", "));
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await Promise.all([ui.close(), asks.close(), agent.close()]);
    },

    "an older chat": async () => {
        // The client has started the server afresh since, and the chat's views are still there to come back to.
        const before = await connect();
        const past = calling(before);
        const report = file("older.docx");
        const original = await readFile(join(SAMPLES, "docx/nasa-artemis-status-report.docx"));
        await writeFile(report, original);
        const first = await past("open_document", { path: report, briefing: false });
        const later = await past("show_document", { document: first.document });
        const deck = await past("create_document", { format: "pptx" });
        const slide = { tool: "create_slide", input: { layout: "Title and Content" } };
        await past("edit_document", { document: deck.document, ...slide });
        await past("save_document", { document: deck.document, path: file("older.pptx") });
        const empty = await past("create_document", { format: "pptx" });
        const draft = await past("create_document", { format: "pptx" });
        await past("edit_document", { document: draft.document, ...slide });
        await before.close();

        const now = await connect();
        const call = calling(now);
        const { _meta: declares } = await readApp(now);
        const ui = await openClient(asClaude, { asks: now, declares });
        const app = await ui.show(later);
        check("the view opens the file again", await app.live());
        check("for the person to edit", await app.edits());
        check("with nothing to save", await app.save.isDisabled());
        await app.mode("Edit");
        check("they have a word selected", (await ui.selectWord(app, 0.4, [0.15, 0.8])) !== undefined);
        await ui.page.keyboard.type("Zebras", { delay: 40 });
        check("they can save what they type", await until(() => app.save.isEnabled()));
        const newest = await call("open_document", { path: report, briefing: false });
        const finds = async (call, query = "Zebras") => {
            const asked = { document: first.document, tool: "find_text", input: { query } };
            return (await call("read_document", asked)).matches.length;
        };
        check("the agent has the same document", newest.document === first.document && (await finds(call)) === 1);
        check("an earlier view leaves it to that one", await (await ui.show(first)).notes("Shown again below."));

        const saved = await ui.show(deck);
        check("a deck opens from where it was saved to", await saved.live());
        check("by its name", (await saved.frame.locator("#name").textContent()) === "older.pptx");
        const drafted = await ui.show(draft);
        check("one that was never saved opens as it was left", await drafted.tells(/"page":1|"number":1/));
        check("to save", await until(() => drafted.save.isEnabled()));
        const none = await ui.show(empty);
        const why = "This document was never saved to a file, so it can't be opened again.";
        check("one with nothing in it says so", await none.notes(why));
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await Promise.all([ui.close(), now.close()]);
        check("the file is as it was", original.equals(await readFile(report)));

        // And again, with edits that were never saved.
        const again = await connect();
        const next = await openClient(asClaude, { asks: again, declares });
        const left = await next.show(newest);
        check("their edits are there once the server has started again", await left.live());
        check("to save", await until(() => left.save.isEnabled()));
        check("as the agent finds them, by the handle it had", (await finds(calling(again))) === 1);
        await left.shot("older-chat");
        await left.save.click();
        check("they save them", await left.notes("Saved"));
        check("to the file", !original.equals(await readFile(report)));
        check(
            "nothing uncaught in this page either",
            next.problems.length === 0,
            next.problems.slice(0, 4).join(" | "),
        );
        await Promise.all([next.close(), again.close()]);
    },

    "a server that goes": async () => {
        // As in ChatGPT's desktop app, where the copy that has the document may end before the one its view asks.
        const [asks, agent] = [await connect(), await connect()];
        const { _meta: declares } = await readApp(asks);
        const report = file("goes.docx");
        await writeFile(report, await readFile(join(SAMPLES, "docx/nasa-artemis-status-report.docx")));
        const shown = await calling(agent)("open_document", { path: report, briefing: false });
        const ui = await openClient(asClaude, { asks, declares });
        const app = await ui.show(shown);
        check("the view opens the document", (await app.live()) && (await app.edits()));
        await app.mode("Edit");
        check("the person has a word selected", (await ui.selectWord(app, 0.4, [0.15, 0.8])) !== undefined);
        await ui.page.keyboard.type("Zebras", { delay: 40 });
        check("and types", await until(() => app.save.isEnabled()));
        await sleep(500);
        await agent.close();
        // With no one to take it, for now.
        await ui.page.keyboard.type(" graze", { delay: 40 });

        const next = await connect();
        const call = calling(next);
        const finds = async (query) => {
            const asked = { document: shown.document, tool: "find_text", input: { query } };
            return (await call("read_document", asked)).matches.length;
        };
        check("another has the document", (await finds("Zebras")) === 1);
        check("with what they typed as it went", await until(async () => (await finds("Zebras graze")) === 1));
        check("in the view that was there", await until(() => app.save.isEnabled()));
        await app.save.click();
        check("which saves it", await app.notes("Saved"));
        const { documents } = await call("list_documents", {});
        check("in one copy, the view's or the agent's", documents.length <= 1);
        const { unsavedChanges } = await call("open_document", { path: report, briefing: false });
        check("as the agent knows", unsavedChanges === false);
        await app.shot("server-goes");
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await Promise.all([ui.close(), asks.close(), next.close()]);
    },

    "a deck": async () => {
        const ui = await openClient(asClaude);
        const deck = await call("create_document", { format: "pptx" });
        const app = await ui.show(deck);
        check("the viewer opens a new deck, with no slide yet", await app.live());
        const first = await edit(deck.document, "create_slide", { layout: "Title and Content" });
        check("it shows the slide the agent makes", await app.tells(new RegExp(`"id":"${first.id}","number":1`)));
        const picture = { path: file("red.png") };
        const at = [{ slide: first.id }];
        check("there's no picture on it yet", (await app.colored(RED)) === 0);
        await edit(deck.document, "insert_picture", { at, picture, x: 100, y: 100, width: 300 });
        check("a picture the agent puts in shows", await until(async () => (await app.colored(RED)) > 0.02));
        await app.shot("deck-picture");

        let last;
        for (let i = 0; i < 4; i++) last = await edit(deck.document, "create_slide", { layout: "Blank" });
        check("it goes to each edit", await app.tells(new RegExp(`"id":"${last.id}","number":5`)));
        // The person goes back a slide, which is as far as one turn of the wheel takes them.
        await app.frame.locator("#stage").hover();
        await ui.page.mouse.wheel(0, -600);
        check("the person goes elsewhere", await app.tells(/"number":4\}/), (await app.said()).context.slice(-60));
        const text = { text: "Only here" };
        await edit(deck.document, "insert_text_box", { at: [{ slide: last.id }], ...text });
        const offer = app.frame.locator("#edit");
        check("it stays with them, and offers the edit", await until(() => offer.isVisible()));
        check("they're on the slide they chose", /"number":4\}/.test((await app.said()).context));
        await app.shot("deck-offer");
        await offer.click();
        check("it goes to the edit when asked", await app.tells(/"number":5\}/));
        check("the offer is gone", !(await offer.isVisible()));

        await call("save_document", { document: deck.document, path: file("deck.pptx") });
        const named = async () => (await app.frame.locator("#name").textContent()) === "deck.pptx";
        check("it takes the name the deck is saved under", await until(named));

        const again = await call("show_document", { document: deck.document, page: 2 });
        const newer = await ui.show(again, "inline", { lets: true });
        check(
            "show_document shows it again, at the slide asked for",
            (await newer.live()) && (await newer.tells(/"number":2\}/)),
        );
        check("the view before it steps aside", await app.notes("Shown again below."));
        const { asked, there, context } = await app.said();
        check("and asks the client to take it away, which this one doesn't", asked && there);
        check("and tells the model nothing", context === "");
        await newer.shot("deck-again");
        const reopened = await call("open_document", { path: file("deck.pptx"), briefing: false });
        check(
            "the agent is told that opening it again shows it",
            /shows the document/.test(reopened.result.content[1].text),
        );
        const newest = await ui.show(reopened);
        check("and it does", await newest.live());
        check("in place of the view before it", await until(async () => !(await newer.said()).there));
        const added = await edit(deck.document, "create_slide", { layout: "Blank" });
        check(
            "an edit after it opened shows once, with those before it as they were",
            await newest.tells(new RegExp(`"id":"${added.id}","number":6\\}`)),
            (await newest.said()).context.slice(-120),
        );
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await ui.close();
    },

    "the chat's own text box": async () => {
        const ui = await openClient(asClaude, { origin: OTHER_SITE });
        const path = file("notes.docx");
        await writeFile(path, await readFile(join(SAMPLES, "docx/nasa-artemis-status-report.docx")));
        const notes = await call("open_document", { path });
        const app = await ui.show(notes);
        check("the viewer opens the document", await app.live());
        const chat = await ui.chat();

        const word = await ui.selectWord(app, 0.4, [0.15, 0.8]);
        check("the person selects a word in it", word !== undefined, (await app.said()).context.slice(-160));
        await chat.click();
        check("and types in the chat of it", await chat.takes("make this shorter"));
        check("with the word still selected", (await app.said()).context.includes(`"text":"${word}"`));
        // Each edit has the viewer say its selection afresh.
        const typed = chat.takes("and the next one, and the one after that");
        const input = { query: "Artemis", replacement: "ARTEMIS" };
        await edit(notes.document, "find_and_replace_text", input);
        check("and goes on typing as the agent edits", await typed);

        const keyboard = ({ frame }) =>
            frame.evaluate(
                () => document.hasFocus() && document.activeElement.classList.contains("udoc-ui__text-input"),
            );
        check("the view is without the keyboard meanwhile", !(await keyboard(app)));
        await app.frame.locator("#stage").click();
        check("a click in it drops the word", await app.tells(/"text":""/));
        await chat.click();
        check("and they select one again", (await ui.selectWord(app, 0.4, [0.15, 0.8])) !== undefined);
        check("which gives the view the keyboard, to copy it", await until(() => keyboard(app)));

        // A workbook opens with a cell selected, which a key would go to.
        const path2 = file("figures.csv");
        await writeFile(path2, "Month,Sales\nMay,12\nJune,15\n");
        await chat.click();
        const book = await call("open_document", { path: path2 });
        const second = await ui.show(book);
        check("a workbook opens as they type", await second.live());
        check("and leaves them typing", await chat.takes("what is in this one?"));
        await ui.page.evaluate(() => document.querySelector("iframe:last-of-type").focus());
        check("until the client gives it the keyboard", await until(() => keyboard(second)));
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await ui.close();
        for (const { document } of [notes, book]) await call("close_document", { document, discard: true });
    },

    "a Word document": async () => {
        const ui = await openClient(asClaude, { theme: "dark" });
        const path = file("report.docx");
        await writeFile(path, await readFile(join(SAMPLES, "docx/nasa-artemis-status-report.docx")));
        const report = await call("open_document", { path });
        check("the agent is told the person sees it", /The person sees it/.test(report.result.content[1].text));
        const app = await ui.show(report, "fullscreen");
        check("the viewer opens a person's file", await app.live());
        check(
            "the model is told where they are",
            await app.tells(/^In docMentis's view of report\.docx \(`doc_.*"page":1/),
        );
        await app.shot("word-dark");

        const find = (query) =>
            call("read_document", { document: report.document, tool: "find_text", input: { query } });
        const { matches } = await find("Artemis");
        const { at, start, end, page } = matches.at(-1);
        await edit(report.document, "replace_text", { at, start, end, paragraphs: [{ text: "ARTEMIS" }] });
        check(`it goes to the page edited, ${page}`, await app.tells(new RegExp(`"page":${page}\\b`)));
        // A double click selects a word, which is then what "this" means.
        const word = await ui.selectWord(app, 0.4, [0.15, 0.8]);
        check("what they select is told to the model", word !== undefined, (await app.said()).context.slice(-160));
        await app.shot("word-selected");

        // Edited, saved and closed at once, faster than the view follows.
        const { matches: more } = await find("ARTEMIS");
        const [{ start: from, end: to, at: there }] = more.slice(-1);
        await edit(report.document, "replace_text", {
            at: there,
            start: from,
            end: to,
            paragraphs: [{ text: "ORION-X" }],
        });
        await call("save_document", { document: report.document });
        await call("close_document", { document: report.document });
        check("it says the document is closed", await app.notes("Closed"));
        await app.frame.locator("#stage").click();
        check("and shows it as it was saved", await app.live());
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));

        const lost = await ui.show({ result: { content: report.result.content }, args: {} });
        check(
            "a view with no document says so, or shows its file",
            await until(
                async () =>
                    (await lost.live()) ||
                    (await lost.notes("This document isn't open any more. Ask to see it, and it opens again.")),
            ),
        );
        await ui.close();
    },

    "the person and the agent": async () => {
        const ui = await openClient(asClaude, { width: 900 });
        const path = file("status.docx");
        await writeFile(path, await readFile(join(SAMPLES, "docx/nasa-artemis-status-report.docx")));
        const original = await readFile(path);
        const { document, ...opened } = await call("open_document", { path, briefing: false });
        const app = await ui.show({ ...opened });
        const read = (tool, input = {}) => call("read_document", { document, tool, input });
        const listed = async () =>
            (await call("list_documents", {})).documents.find((one) => one.document === document);
        /** The number of places in the open document that say `query`, and whether the agent is told of the person's edits. */
        const finds = async (query) => {
            const { matches, result } = await read("find_text", { query });
            return { count: matches.length, told: /The person has edited/.test(result.content.at(-1).text) };
        };
        /** How many say it in the file, or another, as another opening of it has it. */
        const inFile = async (query, of = path) => {
            const copy = file(`copy-${crc32(await readFile(of))}.docx`);
            await writeFile(copy, await readFile(of));
            const other = await call("open_document", { path: copy, briefing: false });
            const input = { query };
            const { matches } = await call("read_document", { document: other.document, tool: "find_text", input });
            await call("close_document", { document: other.document });
            return matches.length;
        };
        check("the editor opens it", (await app.live()) && (await app.save.isVisible()));
        check("with nothing to save", await app.save.isDisabled());
        await app.downloads.click();
        check("the person can download it", await until(async () => (await app.files()).length === 1));
        const [same] = await app.files();
        check(
            "under its name",
            same.name === "status.docx" && same.mimeType === DOCX,
            `${same.name}, ${same.mimeType}`,
        );
        // Looked at, gone to and clicked in, it's as it was.
        await app.frame.locator("#stage").click();
        await sleep(500);
        const { unsavedChanges, personEdited } = await listed();
        const { told } = await finds("Artemis");
        check(
            "looking at it is no edit",
            !unsavedChanges && !personEdited && !told,
            JSON.stringify({ unsavedChanges, personEdited, told }),
        );

        check("and leaves nothing to save", await app.save.isDisabled());

        await app.mode("Edit");
        check("the person has a word selected", (await ui.selectWord(app, 0.4, [0.15, 0.8])) !== undefined);
        await ui.page.keyboard.type("Zebras", { delay: 40 });
        check("they can save what they type", await until(() => app.save.isEnabled()));
        await app.shot("editing");
        const edited = await listed();
        check("the agent sees that they've edited it", edited.personEdited === true && edited.unsavedChanges);
        const typed = await finds("Zebras");
        check("and finds what they typed", typed.count === 1, JSON.stringify(typed));

        await ui.page.keyboard.type(" graze", { delay: 40 });
        await sleep(500);
        const query = "Artemis";
        await edit(document, "find_and_replace_text", { query, replacement: "Apollo" });
        const second = await finds("Zebras graze");
        check("it's told of the next they type, once", second.count === 1 && second.told && !(await finds("x")).told);
        check("its own edit is made", (await finds(query)).count === 0);
        await ui.page.keyboard.type(" here", { delay: 40 });
        check(
            "and left the person typing where they were",
            await until(async () => (await finds("graze here")).count === 1),
        );
        check("the file is as it was", original.equals(await readFile(path)));

        await app.download();
        check("they download it as it is now", await until(async () => (await app.files()).length === 2));
        const copy = file("downloaded.docx");
        await writeFile(copy, (await app.files())[1].bytes);
        check("with their edits", (await inFile("Zebras graze here", copy)) === 1);
        check("and the agent's", (await inFile("Apollo", copy)) > 0 && (await inFile(query, copy)) === 0);
        check("which leaves the file as it was", original.equals(await readFile(path)));
        await app.save.click();
        check("they save it", await app.notes("Saved"));
        check("with nothing more to save", await until(() => app.save.isDisabled()));
        check("their edits are in the file", (await inFile("Zebras graze here")) === 1);
        check("and the agent's", (await inFile("Apollo")) > 0 && (await inFile(query)) === 0);
        check("the agent knows it's saved", !(await listed()).unsavedChanges);

        // The last keys are on their way to the server as they save.
        await ui.page.keyboard.type(" now");
        await ui.page.keyboard.press("ControlOrMeta+s");
        check("a key saves it too", await until(async () => (await inFile("graze here now")) === 1));
        await until(() => app.save.isDisabled());

        // Each undoes what they did.
        await read("get_structure");
        await edit(document, "undo", {});
        const undone = await finds(query);
        check("the agent undoes its own edit", undone.count > 0 && (await finds("graze here now")).count === 1);
        await ui.page.keyboard.press("ControlOrMeta+z");
        check(
            "and the person theirs",
            await until(async () => (await finds("here now")).count === 0 && (await finds(query)).count > 0),
        );

        const refused = await client.callTool({ name: "close_document", arguments: { document } });
        check(
            "the agent can't close it over their edits",
            refused.isError && /aren't saved/.test(refused.content[0].text),
        );
        await writeFile(path, original);
        await app.save.click();
        check("a file changed elsewhere isn't written over", await app.notes(CHANGED));
        check("and it isn't", original.equals(await readFile(path)));
        await app.shot("file-changed");
        check("unless they choose to", (await app.save.textContent()) === "Replace the file");
        await app.save.click();
        check("as they do", (await app.notes("Saved")) && (await inFile("Zebras")) === 1);

        await call("close_document", { document });
        check("the document closed says so", await app.notes("Closed"));
        check("with nothing to save it to", !(await app.save.isVisible()));
        check("and is there to read, from its file, not to edit", (await app.live()) && (await app.modes()) === 0);
        await app.downloads.click();
        check("and to download", await until(async () => (await app.files()).length === 3));
        check("as the file has it", (await app.files())[2].bytes.equals(await readFile(path)));
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));

        const draft = await call("create_document", { format: "docx" });
        const blank = await ui.show(draft, "inline", { refuses: true });
        check("a new document opens in it", await blank.live());
        await blank.mode("Edit");
        await blank.frame.locator("#stage").click({ position: { x: 200, y: 180 } });
        await sleep(300);
        await ui.page.keyboard.type("A first line", { delay: 30 });
        await until(() => blank.save.isEnabled());
        await blank.save.click();
        check("with no file, it says what to do", await blank.notes(NO_FILE));
        await blank.downloads.click();
        check("one they say no to isn't downloaded", await blank.notes("Not downloaded"));
        await blank.shot("not-downloaded");
        await call("close_document", { document: draft.document, discard: true });
        await ui.close();
    },

    "a person who's asked first": async () => {
        // As ChatGPT's desktop app asks, in a browser that holds the app to the answer.
        const ui = await openClient(asClaude, { prompts: true });
        const path = file("asked.docx");
        await writeFile(path, await readFile(join(SAMPLES, "docx/nasa-artemis-status-report.docx")));
        const { document, ...report } = await call("open_document", { path, briefing: false });
        const app = await ui.show({ ...report, document });
        const pictures = app.frame.locator("figure img[src]");
        check("it says what to allow", await app.notes(ALLOW));
        check("over pictures of the pages", (await pictures.count()) > 0);
        const before = await pictures.first().getAttribute("src");
        const input = { query: "Artemis", replacement: "Apollo" };
        await edit(document, "find_and_replace_text", input);
        check(
            "which follow the agent",
            await until(async () => (await pictures.first().getAttribute("src")) !== before),
        );
        // Longer than the app once waited for, before it settled for the pictures.
        await sleep(8000);
        check("it waits for the answer", await app.notes(ALLOW));
        check("and takes no other engine meanwhile", ui.asked.size === 0, [...ui.asked].join(", "));
        await app.shot("asked");
        await ui.allow(true);
        check("allowed, it opens the document", await app.live());
        check("for the person to edit", await until(() => app.save.isVisible()));
        check("with the server's engine", ui.asked.size === 0, [...ui.asked].join(", "));
        check("and says no more of it", await app.notes(""));
        await app.mode("Edit");
        const heading = app.frame.locator("#stage");
        await heading.click({ position: { x: 200, y: 180 } });
        await sleep(300);
        await ui.page.keyboard.type("Zebras", { delay: 40 });
        const finds = async (query) =>
            (await call("read_document", { document, tool: "find_text", input: { query } })).matches.length;
        check("the agent reads what they type", await until(async () => (await finds("Zebras")) === 1));
        await app.shot("asked-allowed");
        const again = await ui.show(await call("show_document", { document }));
        check("shown again, it opens at once", (await again.live()) && (await again.save.isVisible()));
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await ui.close();

        const other = await openClient(asClaude, { prompts: true });
        const refused = await other.show(await call("show_document", { document }));
        check("another is asked too", await refused.notes(ALLOW));
        await other.allow(false);
        check("refused, it shows the document to watch", (await refused.live()) && !(await refused.save.isVisible()));
        check("and says no more of it either", await refused.notes(""));
        check("nothing uncaught in that page", other.problems.length === 0, other.problems.slice(0, 4).join(" | "));
        await other.close();
        await call("close_document", { document, discard: true });
    },

    "a page that can't reach this computer": async () => {
        const ui = await openClient(asClaude, { reaches: false });
        const path = file("watched.docx");
        await writeFile(path, await readFile(join(SAMPLES, "docx/nasa-artemis-status-report.docx")));
        const report = await call("open_document", { path, briefing: false });
        const app = await ui.show(report);
        check("it shows the document to watch", await app.live());
        check("with no way to edit it", (await app.modes()) === 0);
        check("on an engine from jsDelivr", ui.asked.has("wasm/udoc_bg.wasm"));
        const { document } = report;
        const input = { query: "National Aeronautics" };
        const { matches } = await call("read_document", { document, tool: "find_text", input });
        const { at, end, page } = matches.at(-1);
        await edit(document, "insert_text", { at: { ...at, offset: end }, text: " Zebras" }).catch(() =>
            edit(document, "find_and_replace_text", { query: input.query, replacement: "Zebras" }),
        );
        check(`and follows the agent's edits, to page ${page}`, await app.tells(new RegExp(`"page":${page}\\b`)));
        await app.download();
        check("the person can download it", await until(async () => (await app.files()).length === 1));
        const [{ name, bytes }] = await app.files();
        await writeFile(file("watched-copy.docx"), bytes);
        const copy = await call("open_document", { path: file("watched-copy.docx"), briefing: false });
        const found = await call("read_document", {
            document: copy.document,
            tool: "find_text",
            input: { query: "Zebras" },
        });
        check("with the agent's edits", name === "watched.docx" && found.matches.length > 0);
        await call("close_document", { document: copy.document });
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await ui.close();
        await call("close_document", { document, discard: true });
    },

    "a workbook": async () => {
        const ui = await openClient(asClaude);
        const book = await call("create_document", { format: "xlsx" });
        const app = await ui.show(book);
        check("the viewer opens a new workbook", await app.live());
        await edit(book.document, "create_worksheet", { name: "Plan" });
        check("it goes to the sheet the agent makes", await app.tells(/"Plan"/));
        await edit(book.document, "set_sheet_cell_content", { sheet: "Sheet1", at: "B200", rows: [["=2*3"]] });
        check("and to the sheet it writes on", await app.tells(/"Sheet1"/));
        await sleep(500);
        await app.shot("workbook");
        await call("save_document", { document: book.document, path: file("book.xlsx") });
        await app.mode("Edit");
        await app.frame.locator("#stage").click({ position: { x: 200, y: 250 } });
        await sleep(300);
        await ui.page.keyboard.type("Zebras", { delay: 40 });
        await app.download();
        check("the person downloads it", await until(async () => (await app.files()).length === 1));
        const [{ name, bytes }] = await app.files();
        await writeFile(file("book-copy.xlsx"), bytes);
        const copy = await call("open_document", { path: file("book-copy.xlsx"), briefing: false });
        const input = { query: "Zebras" };
        const { matches } = await call("read_document", { document: copy.document, tool: "find_text", input });
        await app.shot("workbook-typed");
        check("with what was still being typed in a cell", matches.length === 1, JSON.stringify(matches));
        check("under its name", name === "book.xlsx", name);
        await call("close_document", { document: copy.document });
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await ui.close();
    },

    "a long PDF": async () => {
        const ui = await openClient(asClaude);
        const book = await call("open_document", { path: join(SAMPLES, "pdf/nasa-earth-art.pdf"), briefing: false });
        const started = Date.now();
        const app = await ui.show(book);
        check("the viewer opens it", await app.live(), `${((Date.now() - started) / 1000).toFixed(1)} s`);
        const expand = app.frame.locator("#expand");
        check("it offers more room", await expand.isVisible());
        await expand.click();
        check("and takes it", await until(async () => !(await expand.isVisible())));
        // Along the first line of the cover, "National Aeronautics and".
        const box = await app.frame.locator("#stage").boundingBox();
        const [y, from, to] = [box.y + box.height * 0.13, box.x + box.width * 0.69, box.x + box.width * 0.79];
        await ui.page.mouse.move(from, y, { steps: 3 });
        await sleep(200);
        await ui.page.mouse.down();
        await ui.page.mouse.move(to, y, { steps: 8 });
        await ui.page.mouse.up();
        const told = await app.tells(/"documentText":\{"from":1,"to":1,"text":"[^"]*Aeronautics/);
        check("the text they select is told to the model", told, (await app.said()).context.slice(-90));
        await app.shot("pdf");
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await ui.close();
    },

    "a sandbox with no engine": async () => {
        const ui = await openClient(asSpec);
        const path = join(SAMPLES, "pptx/james-webb-space-telescope.pptx");
        const deck = await call("open_document", { path, briefing: false });
        const app = await ui.show(deck);
        const pictures = app.frame.locator("figure img[src]");
        check("it shows the slides as pictures", await until(async () => (await pictures.count()) > 0, 200));
        check("every slide has its place", await until(async () => (await app.frame.locator("figure").count()) === 10));
        await sleep(8000);
        check("and keeps them once the engine has failed", (await pictures.count()) > 0 && !ui.asked.size);
        await app.shot("pictures");
        const structure = await call("read_document", { document: deck.document, tool: "get_structure", input: {} });
        const slide = structure.slides[5].id;
        const picture = { path: file("red.png") };
        await edit(deck.document, "insert_picture", { at: [{ slide }], picture, x: 0, y: 0, width: 900 });
        check("an edit is gone to, and shows", await until(async () => (await app.colored(RED)) > 0.1));
        await app.shot("pictures-edited");
        check("nothing uncaught in the page", ui.problems.length === 0, ui.problems.slice(0, 4).join(" | "));
        await ui.close();
        await call("close_document", { document: deck.document, discard: true });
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
    check("no answer is longer than Claude gives an app", longest < 100_000, `${longest} characters`);
    if (license) check("under a license, no app asks docMentis for anything", contacts === 0, `${contacts} requests`);
} finally {
    await Promise.all([browser.close(), desktop.close()]);
    await client.close();
    await rm(directory, { recursive: true, force: true });
}
finish();
