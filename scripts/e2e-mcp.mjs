// udoc-mcp as an MCP client runs it (scripts/e2e.mjs): the real server, started
// on stdio by a real client, on the real engine, making a document of each
// Office type and editing one, in each protocol a client may speak: 2025-11-25,
// which connects with `initialize`, and 2026-07-28, which doesn't.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { check, finish, SAMPLES } from "./e2e-harness.mjs";
import { environment } from "./e2e-identity.mjs";
import { root } from "./packages.mjs";

/** The client's modules, resolved from udoc-mcp, whose dependency it is. */
const { resolve } = createRequire(join(root, "packages/udoc-mcp/package.json"));
const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/client")));
const { StdioClientTransport } = await import(pathToFileURL(resolve("@modelcontextprotocol/client/stdio")));

/** What the server keeps of the documents goes with the suite, not among the user's own. */
const state = await mkdtemp(join(tmpdir(), "udoc-e2e-mcp-state-"));

/** A client with a server of its own, whose process ends as it closes. */
async function start(mode) {
    const client = new Client(
        { name: "udoc-e2e", title: "E2E Agent", version: "1.0.0" },
        { versionNegotiation: { mode } },
    );
    await client.connect(
        new StdioClientTransport({
            command: process.execPath,
            args: [join(root, "packages/udoc-mcp/dist/server/main.js")],
            env: {
                PATH: process.env["PATH"] ?? "",
                ...environment,
                XDG_STATE_HOME: state,
            },
            stderr: "inherit",
        }),
    );
    /** Call tool `name`: its JSON, what it said, and its pictures. */
    const call = async (name, args) => {
        const { content, isError } = await client.callTool({ name, arguments: args });
        const texts = content.filter(({ type }) => type === "text").map(({ text }) => text);
        const images = content.filter(({ type }) => type === "image").map(({ data }) => Buffer.from(data, "base64"));
        if (isError) return { error: texts.join("\n"), images };
        return { ...JSON.parse(texts[0]), briefing: texts[1], images };
    };
    /** Call tool `tool` of `document`, which must work. */
    const on =
        (document) =>
        async (tool, input, run = "edit_document") => {
            const answer = await call(run, { document, tool, input });
            if (answer.error) check(`${tool} runs`, false, answer.error.slice(0, 300));
            return answer;
        };
    return { client, call, on };
}

const isPng = (bytes) => bytes?.subarray(1, 4).toString() === "PNG";
const isZip = (bytes) => bytes.subarray(0, 2).toString() === "PK";

for (const [version, mode] of [
    ["2025-11-25", "legacy"],
    ["2026-07-28", "auto"],
]) {
    const directory = await mkdtemp(join(tmpdir(), "udoc-e2e-mcp-"));
    const file = (name) => join(directory, name);
    const { client, call, on } = await start(mode);
    try {
        check(`${version}: the client and the server speak it`, client.getNegotiatedProtocolVersion() === version);
        const { tools } = await client.listTools();

        // A deck: a slide built on a layout, filled in, seen, saved, opened again.
        const deck = await call("create_document", { format: "pptx" });
        check(
            `${version}: a new deck opens, briefed`,
            deck.docType === "presentation" && deck.briefing?.includes("## The presentation"),
        );
        const deckTool = on(deck.document);
        const slide = await deckTool("create_slide", { layout: "Title and Content" });
        for (const [i, texts] of [["Revenue grew 18%"], ["Subscriptions led", "Churn fell"]].entries()) {
            await deckTool("replace_text", {
                at: [{ slide: slide.id }, { shape: slide.shapes[i].id }],
                paragraphs: texts.map((text) => ({ text })),
            });
        }
        const seen = await deckTool("render_slides", {}, "read_document");
        check(`${version}: the agent sees the slide as a picture`, seen.images.length === 1 && isPng(seen.images[0]));
        await writeFile(file("picture.png"), seen.images[0]);
        const pictured = await deckTool("insert_picture", {
            at: [{ slide: slide.id }],
            picture: { path: file("picture.png") },
            width: 96,
        });
        check(
            `${version}: a picture goes in by its file's path`,
            pictured.shape?.kind === "picture" && pictured.shape.width === 96,
            JSON.stringify(pictured.shape),
        );
        // How a slide show plays it: its transition, and its points in one by one.
        const push = { effect: "push", option: "fromRight", duration: 1.5 };
        await deckTool("patch_slide_transition", { slides: [slide.id], ...push });
        let points = await deckTool("create_animations", {
            slide: slide.id,
            shapes: [slide.shapes[1].id],
            preset: { class: "entrance", name: "wipe", option: "fromLeft" },
            duration: 0.75,
            textBuild: "byParagraph",
            textBackwards: true,
        });
        const from = points.animations?.map(({ paragraphs, click }) => [paragraphs?.from, click]);
        check(
            `${version}: its points come in from the last`,
            JSON.stringify(from) === "[[2,1],[1,2]]" && points.animations.every(({ textBackwards }) => textBackwards),
            JSON.stringify(points),
        );
        const build = { slide: slide.id, animations: [points.animations?.[0]?.id], textBuild: "byParagraph" };
        const itself = await deckTool("set_animation_text_build", { ...build, textAdvanceAfter: 0.5 });
        check(
            `${version}: and by themselves, half a second apart`,
            JSON.stringify(itself.animations?.map(({ click, start, delay }) => [click, start, delay])) ===
                '[[1,"onClick",null],[1,"afterPrevious",0.5]]' && itself.animations[1].textAdvanceAfter === 0.5,
            JSON.stringify(itself),
        );
        points = await deckTool("set_animation_text_build", { ...build, textBackwards: true });
        // A panel its points come in over, then with.
        const panel = await deckTool("insert_shape", {
            at: [{ slide: slide.id }],
            geometry: "rect",
            ...{ x: 40, y: 40, width: 200, height: 120 },
            text: "One\nTwo",
        });
        const over = await deckTool("create_animations", {
            slide: slide.id,
            shapes: [panel.shape?.id],
            preset: { class: "entrance", name: "fade" },
            textBuild: "byParagraph",
            textWithShape: false,
        });
        const panelPlays = ({ animations }) =>
            JSON.stringify(animations?.map(({ paragraphs, textWithShape }) => [paragraphs?.from ?? 0, textWithShape]));
        const along = await deckTool("set_animation_text_build", {
            slide: slide.id,
            animations: [over.animations?.[1]?.id],
            textBuild: "byParagraph",
            textWithShape: true,
        });
        check(
            `${version}: a panel stands as its points come in, or comes in ahead of them`,
            panelPlays(over) === "[[1,false],[2,false]]" && panelPlays(along) === "[[0,true],[1,true],[2,true]]",
            panelPlays(over) + panelPlays(along),
        );
        await deckTool("delete_shapes", { at: [{ slide: slide.id }], shapes: [panel.shape?.id] });
        await deckTool("create_animations", {
            slide: slide.id,
            shapes: [pictured.shape.id],
            preset: { class: "exit", name: "sinkDown" },
            start: "afterPrevious",
        });
        // Its title in another color, the theme's.
        await deckTool("create_animations", {
            slide: slide.id,
            shapes: [slide.shapes[0].id],
            preset: { class: "emphasis", name: "fontColor" },
            start: "withPrevious",
            color: "accent5",
        });
        // And larger, by an amount of its own, then wider alone.
        const grown = await deckTool("create_animations", {
            slide: slide.id,
            shapes: [slide.shapes[0].id],
            preset: { class: "emphasis", name: "growShrink" },
            start: "withPrevious",
            setting: { scale: { width: 130, height: 130 } },
        });
        const wider = { scale: { width: 130, height: 100 } };
        const pace = {
            easing: { start: 20, bounce: 30 },
            autoReverse: true,
            repeats: { seconds: 7.5 },
            rewind: true,
            textUnit: { by: "word", percent: 20, backwards: true },
            afterEffect: { dim: "accent3" },
        };
        const set = await deckTool("patch_animations", {
            slide: slide.id,
            animations: [grown.animations?.[0]?.id],
            setting: wider,
            ...pace,
        });
        const paced = ({ easing, autoReverse, repeats, rewind, textUnit, afterEffect } = {}) =>
            JSON.stringify({ easing, autoReverse, repeats, rewind, textUnit, afterEffect });
        check(
            `${version}: an effect takes a setting, and another, sped up and bouncing, played back, repeated for a time, rewound, by word from the last and dimmed after`,
            grown.animations?.[0]?.setting?.scale.height === 130 &&
                JSON.stringify(set.animations?.[0]?.setting) === JSON.stringify(wider) &&
                paced(set.animations[0]) === JSON.stringify(pace),
            JSON.stringify([grown, set]),
        );
        // And then its picture down and along by a path of its own.
        const way = {
            points: [
                { x: 0, y: 60 },
                { x: 120, y: 90 },
                { x: 200, y: 30 },
            ],
            curved: true,
        };
        const moved = await deckTool("create_animations", {
            slide: slide.id,
            shapes: [pictured.shape.id],
            preset: { class: "path", name: "custom" },
            path: way,
            duration: 3,
        });
        check(
            `${version}: a picture goes along a path drawn for it`,
            JSON.stringify(moved.animations?.[0]?.path) === JSON.stringify(way) &&
                moved.animations[0].duration === 3 &&
                JSON.stringify(moved.animations[0].moves) === '{"x":200,"y":30}',
            JSON.stringify(moved),
        );
        // And at the next click on from there.
        const onward = { points: [{ x: 0, y: -40 }], from: { x: 200, y: 30 } };
        const further = await deckTool("create_animations", {
            slide: slide.id,
            shapes: [pictured.shape.id],
            preset: { class: "path", name: "custom" },
            path: onward,
        });
        check(
            `${version}: and goes on from where it left it`,
            JSON.stringify(further.animations?.[0]?.path) === JSON.stringify(onward) &&
                further.animations[0].click === 4,
            JSON.stringify(further),
        );
        await deckTool("reorder_animations", { slide: slide.id, animations: [points.animations?.[1]?.id], to: 1 });
        const looped = await deckTool("patch_slide_show", { loop: true });
        check(`${version}: its slide show loops`, looped.loop === true, looped.error);
        /** What the first slide plays, but for its ids, which each open gives anew, and whether the show loops. */
        const played = async (tool) => {
            const [{ transition, animations }] = (await tool("read_slides", {}, "read_document")).slides;
            const [slide] = (await tool("read_animations", {}, "read_document")).slides;
            const plays = slide.animations.map((animation) => ({ ...animation, id: undefined, shape: undefined }));
            const { loops } = await tool("get_structure", {}, "read_document");
            return JSON.stringify({ transition, animations, plays, loops });
        };
        const plays = await played(deckTool);
        check(
            `${version}: a slide takes a transition and animations, its points at a click each and its title in a color`,
            plays.includes(JSON.stringify({ ...push, advanceOnClick: true })) &&
                plays.includes(JSON.stringify(wider)) &&
                JSON.parse(plays).plays.some((animation) => paced(animation) === JSON.stringify(pace)) &&
                JSON.stringify(
                    JSON.parse(plays).plays.map(({ paragraphs, click, color }) => [paragraphs?.from, click, color]),
                ) ===
                    '[[1,1,null],[2,2,null],[null,2,null],[null,2,"accent5"],[null,2,null],[null,3,null],[null,4,null]]',
            plays,
        );
        check(
            `${version}: a close refuses to lose the deck`,
            (await call("close_document", { document: deck.document })).error?.includes("aren't saved"),
        );
        const saved = await call("save_document", { document: deck.document, path: file("deck.pptx") });
        check(
            `${version}: the deck is saved`,
            saved.unsavedChanges === false && isZip(await readFile(file("deck.pptx"))),
            saved.error,
        );
        await call("export_document", { document: deck.document, path: file("deck.pdf") });
        await call("export_document", { document: deck.document, path: file("slide.png"), page: 1 });
        check(
            `${version}: it exports as a PDF and a picture`,
            (await readFile(file("deck.pdf"))).subarray(0, 5).toString() === "%PDF-" &&
                isPng(await readFile(file("slide.png"))),
        );
        await call("export_document", { document: deck.document, path: file("notes.pdf"), view: "notesPage" });
        const wrong = await call("export_document", { document: deck.document, path: file("no.pdf"), view: "task" });
        check(
            `${version}: a PDF of it holds its notes pages, and no view it hasn't`,
            !(await readFile(file("notes.pdf"))).equals(await readFile(file("deck.pdf"))) && wrong.error !== undefined,
            wrong.error,
        );
        await call("close_document", { document: deck.document });
        const reopened = await call("open_document", { path: file("deck.pptx"), briefing: false });
        const found = await on(reopened.document)("find_text", { query: "Churn fell" }, "read_document");
        check(
            `${version}: the deck opens again with its text`,
            reopened.document !== deck.document && found.matches?.length === 1,
        );
        const again = await played(on(reopened.document));
        check(`${version}: and plays as it did`, again === plays, again);

        // A Word document in its blank file's own styles.
        const report = await call("create_document", { format: "docx" });
        const reportTool = on(report.document);
        const written = await reportTool("insert_text", {
            at: [{ body: true }],
            paragraphs: [
                { text: "Status", style: "Title" },
                { text: "Risks", style: "heading 1" },
                { text: "Supplier delay", style: "List Bullet" },
                { text: "Call them", style: "List Number" },
            ],
        });
        const labels = written.text?.blocks.map(({ style, label }) => `${style}${label ? ` ${label}` : ""}`).join(", ");
        check(
            `${version}: a new Word document has the usual styles`,
            labels?.startsWith("Title, heading 1, List Bullet •, List Number 1."),
            labels,
        );

        // A workbook that calculates.
        const book = await call("create_document", { format: "xlsx" });
        const cells = await on(book.document)("set_sheet_cell_content", {
            sheet: "Sheet1",
            at: "A1",
            rows: [["1200"], ["1350"], ["=SUM(A1:A2)"]],
        });
        check(`${version}: a new workbook calculates`, cells.rows?.at(-1).cells[0] === "2550");

        // A person's file: a comment signed with the client's name, saved to another, the first as it was.
        const original = join(SAMPLES, "docx/nasa-artemis-status-report.docx");
        const before = await readFile(original);
        const artemis = await call("open_document", { path: original, briefing: false });
        const artemisTool = on(artemis.document);
        const { matches } = await artemisTool("find_text", { query: "Artemis" }, "read_document");
        const { at, start, end } = matches[0];
        await artemisTool("insert_comment", { at, start, end, text: "Which one?" });
        const { threads } = await artemisTool("list_comments", {}, "read_document");
        check(
            `${version}: a comment is signed with the client's name`,
            threads?.at(-1)?.author === "E2E Agent",
            threads?.at(-1)?.author,
        );
        const copy = await call("save_document", { document: artemis.document, path: file("copy.docx") });
        check(
            `${version}: a person's file is saved to another, and stays as it was`,
            copy.path === file("copy.docx") && before.equals(await readFile(original)),
            copy.error,
        );

        const { documents } = await call("list_documents", {});
        check(
            `${version}: the open documents are listed, the new ones as unsaved`,
            documents.length === 4 &&
                documents
                    .filter(({ unsavedChanges }) => unsavedChanges)
                    .map(({ document }) => document)
                    .join() === [report.document, book.document].join(),
            JSON.stringify(documents.map(({ docType, unsavedChanges }) => [docType, unsavedChanges])),
        );

        check(
            `${version}: the list of tools never changed`,
            JSON.stringify((await client.listTools()).tools) === JSON.stringify(tools),
        );
    } catch (error) {
        check(`${version}: the suite runs`, false, String(error?.stack ?? error).slice(0, 600));
    } finally {
        await client.close();
        await rm(directory, { recursive: true, force: true });
    }
}

await rm(state, { recursive: true, force: true });
finish();
