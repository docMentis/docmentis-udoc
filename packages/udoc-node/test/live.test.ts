/**
 * The one thing a stand-in thread cannot tell you: that the real engine opens a
 * document and renders it, through a real session on a real worker.
 *
 * Off by default, because a session can't start offline: without a license the
 * engine asks docMentis for a permit, which spends one and reports the open.
 * `UDOC_LIVE_ENGINE=1 npm test -w @docmentis/udoc-node` runs it, after a build
 * — the worker is `dist/worker.js`, so this loads `dist` rather than `src`.
 * `UDOC_LICENSE` and `UDOC_DOMAIN`, when set, license it instead.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { UDocError, UDocNode } from "../dist/index.js";
import type {
    ExportOptions,
    FileFormat,
    ProjectLayout,
    ProjectView,
    SheetView,
    UDocSession,
    WordprocessingView,
} from "../dist/index.js";

/** A valid one-page PDF, 200 × 100 pt, with nothing drawn on it. */
function onePagePdf(): Uint8Array {
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] >>",
    ];
    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [];
    objects.forEach((object, i) => {
        offsets.push(pdf.length);
        pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return new TextEncoder().encode(pdf);
}

test(
    "live: a document opens, counts and exports its pages, ends at its last, and closes",
    { skip: !process.env["UDOC_LIVE_ENGINE"] && "set UDOC_LIVE_ENGINE=1 to start a real session" },
    async () => {
        const license = process.env["UDOC_LICENSE"];
        const domain = process.env["UDOC_DOMAIN"];
        const udoc = await UDocNode.create({
            ...(license ? { license } : {}),
            ...(domain ? { domain } : {}),
        });
        const session = await udoc.open(onePagePdf());
        try {
            assert.equal(session.docType, "portable");
            assert.equal(session.sourceFormat, "pdf");
            assert.equal(await session.pageCount(), 1);
            const png = await session.exportPageToBytes(0, { png: { scale: 2 } });
            assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "a PNG");
            await assert.rejects(session.exportPageToBytes(1, { png: { scale: 1 } }), (error: Error) => {
                assert.ok(error instanceof UDocError);
                assert.equal(error.code, "notFound");
                assert.equal(error.message, "the document has 1 page(s)");
                return true;
            });
        } finally {
            await session.close();
        }
        assert.equal((await session.closed).message, "the session is closed");
    },
);

test(
    "live: a document's tools list, and one runs on it, checking its input",
    { skip: !process.env["UDOC_LIVE_ENGINE"] && "set UDOC_LIVE_ENGINE=1 to start a real session" },
    async () => {
        const license = process.env["UDOC_LICENSE"];
        const domain = process.env["UDOC_DOMAIN"];
        const udoc = await UDocNode.create({
            ...(license ? { license } : {}),
            ...(domain ? { domain } : {}),
        });
        const session = await udoc.open(onePagePdf());
        try {
            const tools = await session.listTools();
            // A PDF's, and no other document's; udoc-tools' tests name them all.
            const names = new Set(tools.map(({ name }) => name));
            for (const name of ["get_structure", "read_pages", "render_pages", "find_text", "insert_objects"]) {
                assert.ok(names.has(name), name);
            }
            assert.ok(!names.has("read_slides"));
            // The page is blank, so the search finds nothing there.
            const { version, ...found } = await session.callTool("find_text", { query: "Q3 Results" });
            assert.deepEqual(found, { matches: [], more: false });
            // The token of the state of the document the answer reflects.
            assert.match(version, /^(0|[0-9a-f]+\.[0-9a-f]+(-[0-9a-f]+\.[0-9a-f]+)*)$/);
            const addChart: string = "add_chart";
            await assert.rejects(session.callTool(addChart, {}), (error: Error) => {
                assert.ok(error instanceof UDocError);
                assert.equal(error.code, "notFound");
                return true;
            });
            const findText: string = "find_text";
            await assert.rejects(session.callTool(findText, { query: 1 }), (error: Error) => {
                assert.ok(error instanceof UDocError);
                assert.equal(error.code, "invalidRequest");
                return true;
            });
        } finally {
            await session.close();
        }
    },
);

test(
    "live: the page calls are the view's shown, and an export prints the sheets named whichever it is",
    { skip: !process.env["UDOC_LIVE_ENGINE"] && "set UDOC_LIVE_ENGINE=1 to start a real session" },
    async () => {
        const license = process.env["UDOC_LICENSE"];
        const domain = process.env["UDOC_DOMAIN"];
        const udoc = await UDocNode.create({
            ...(license ? { license } : {}),
            ...(domain ? { domain } : {}),
        });
        const encode = (lines: string[]) => new TextEncoder().encode(lines.join("\n"));
        const open = (lines: string[], format: FileFormat) => udoc.open(encode(lines), { format });
        const refused = (call: Promise<unknown>) =>
            assert.rejects(call, (error: Error) => error instanceof UDocError && error.code === "invalidRequest");
        /** How many pages a PDF of `session` has. */
        const printed = async (session: UDocSession, options?: ExportOptions) => {
            const pdf = await udoc.open(await session.exportToBytes("pdf", options));
            try {
                return await pdf.pageCount();
            } finally {
                await pdf.close();
            }
        };

        const workbook = await open(
            Array.from({ length: 200 }, (_, row) => `${row},a`),
            "csv",
        );
        try {
            await workbook.execute({
                spreadsheet: { editWorkbook: { command: { createWorksheet: { index: 1, name: "Blank" } } } },
            });
            assert.equal(await workbook.pageCount(), 1, "a grid is one page");
            await workbook.setSheetView("pageLayout");
            const paper = await workbook.pageCount();
            assert.ok(paper > 1, `200 rows print on ${paper} pages`);
            await workbook.goToSheet(1);
            assert.equal(await workbook.pageCount(), 1, "the blank sheet");
            assert.equal(await printed(workbook), paper + 1, "every sheet");
            assert.equal(await printed(workbook, { sheets: [0] }), paper);
            assert.equal(await printed(workbook, { sheets: [1] }), 1);
            await workbook.goToSheet(0);
            assert.equal(await workbook.pageCount(), paper, "still on its paper");
            await refused(workbook.goToSheet(2));
            await refused(workbook.exportToBytes("pdf", { sheets: [2] }));
            await refused(workbook.setPresentationView("notesPage"));
            await refused(workbook.setSheetView("print" as SheetView));
            assert.equal(await workbook.pageCount(), paper, "no view refused shows another");
        } finally {
            await workbook.close();
        }

        const markdown = await open(
            Array.from({ length: 200 }, (_, n) => `Paragraph ${n}\n`),
            "md",
        );
        try {
            assert.equal(await markdown.pageCount(), 1, "it opens pageless");
            await markdown.setWordprocessingView("pages");
            await refused(markdown.setWordprocessingView("outline" as WordprocessingView));
            assert.ok((await markdown.pageCount()) > 1);
        } finally {
            await markdown.close();
        }

        // One task, and more resources than go on one page.
        const schedule = await open(
            [
                `<Project xmlns="http://schemas.microsoft.com/project"><Tasks><Task><UID>1</UID><ID>1</ID><Name>Dig</Name>`,
                `<OutlineLevel>1</OutlineLevel><Type>0</Type><Start>2026-03-02T08:00:00</Start><Finish>2026-03-06T17:00:00</Finish></Task></Tasks><Resources>`,
                ...Array.from(
                    { length: 100 },
                    (_, n) => `<Resource><UID>${n + 1}</UID><Name>Crew ${n}</Name><Type>1</Type></Resource>`,
                ),
                `</Resources></Project>`,
            ],
            "mspdi",
        );
        try {
            assert.equal(await schedule.pageCount(), 1, "a table is one page");
            assert.equal(await printed(schedule), 1, "the one task");
            const paper = await printed(schedule, { view: "resource" });
            assert.ok(paper > 1, `100 resources print on ${paper} pages`);
            assert.equal(await printed(schedule), 1, "the tasks still show");
            await schedule.setProjectLayout("pageLayout");
            assert.equal(await schedule.pageCount(), 1);
            await schedule.setProjectView("resource");
            assert.equal(await schedule.pageCount(), paper, "still on paper");
            assert.equal(await printed(schedule), 1, "the tasks print, whatever shows");
            assert.equal(await printed(schedule, { view: "resource" }), paper);
            await schedule.setProjectView("resourceUsage");
            assert.equal(await schedule.pageCount(), paper, "a row for each resource again");
            assert.equal(await printed(schedule, { view: "resourceUsage" }), paper);
            assert.equal(await printed(schedule, { view: "taskUsage" }), 1, "no one is on a task");
            assert.ok((await printed(schedule, { view: "resourceHistogram" })) > paper, "in taller rows");
            assert.equal(await printed(schedule, { view: "networkDiagram" }), 1, "the one task's box");
            assert.equal(await printed(schedule, { view: "calendar" }), 1, "the one task's month");
            await schedule.setProjectLayout("normal");
            assert.equal(await schedule.pageCount(), 1, "the resources' table");
            const unknown: string = "rows";
            await refused(schedule.setProjectView(unknown as ProjectView));
            await refused(schedule.setProjectLayout(unknown as ProjectLayout));
            await refused(schedule.exportToBytes("pdf", { view: unknown as ProjectView }));
            await refused(schedule.exportToBytes("pdf", { view: "notesPage" }));
        } finally {
            await schedule.close();
        }
    },
);

/** A 1 × 1 PNG. */
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test(
    "live: a tool reads a picture the agent names by its path through the host",
    { skip: !process.env["UDOC_LIVE_ENGINE"] && "set UDOC_LIVE_ENGINE=1 to start a real session" },
    async () => {
        const license = process.env["UDOC_LICENSE"];
        const domain = process.env["UDOC_DOMAIN"];
        const udoc = await UDocNode.create({
            ...(license ? { license } : {}),
            ...(domain ? { domain } : {}),
        });
        const session = await udoc.open(onePagePdf());
        try {
            const bytes = new Uint8Array(Buffer.from(PNG, "base64"));
            const readFile = async (path: string) => {
                if (path !== "logo.png") throw new Error("no such file");
                return bytes;
            };
            const insert = (path: string) =>
                session.callTool(
                    "insert_objects",
                    { page: 1, objects: [{ kind: "image", picture: { path } }] },
                    { readFile },
                );
            const { objects } = await insert("logo.png");
            assert.equal(objects.length, 1);
            assert.ok(bytes.length > 0, "the host's own bytes stay its own");
            await assert.rejects(insert("none.png"), { code: "no_file" });
        } finally {
            await session.close();
        }
    },
);

test(
    "live: a copy of a document keeps up with it, a picture put in since included",
    { skip: !process.env["UDOC_LIVE_ENGINE"] && "set UDOC_LIVE_ENGINE=1 to start a real session" },
    async () => {
        const license = process.env["UDOC_LICENSE"];
        const domain = process.env["UDOC_DOMAIN"];
        const udoc = await UDocNode.create({
            ...(license ? { license } : {}),
            ...(domain ? { domain } : {}),
        });
        const session = await udoc.open(onePagePdf());
        const copy = await udoc.open(await session.saveToPackage());
        const picture = async (of: typeof session) => Buffer.from(await of.exportPageToBytes(0, { png: { scale: 1 } }));
        try {
            const held = await copy.versionVector();
            const before = await picture(copy);
            assert.equal((await session.opaquePartsSince(held)).length, 0, "nothing to send yet");
            await session.callTool(
                "insert_objects",
                { page: 1, objects: [{ kind: "image", picture: { path: "logo.png" } }] },
                { readFile: async () => new Uint8Array(Buffer.from(PNG, "base64")) },
            );
            const parts = await session.opaquePartsSince(held);
            assert.ok(parts.length > 0);
            await copy.mergeOpaqueParts(parts);
            await copy.merge(await session.patchSince(held));
            const after = await picture(copy);
            assert.ok(!after.equals(before), "the picture shows");
            assert.ok(after.equals(await picture(session)), "both look the same");
            assert.equal(
                (await session.opaquePartsSince(await copy.versionVector())).length,
                0,
                "nothing left to send",
            );
        } finally {
            await copy.close();
            await session.close();
        }
    },
);
