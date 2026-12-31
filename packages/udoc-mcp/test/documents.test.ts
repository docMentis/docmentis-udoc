/**
 * What the server does with a person's files: what it opens twice, what it
 * refuses to write over, and what it won't lose without being told to.
 */

import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, readdir, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { ToolError } from "@docmentis/udoc-node";

import { Documents } from "../src/server/documents.ts";
import { PASSWORD, standInServer } from "./stand-in.ts";
import type { StandInServer } from "./stand-in.ts";

/** A folder of the test's own, with `report.docx` in it. */
async function folder(t: TestContext): Promise<{ directory: string; report: string }> {
    const directory = await realpath(await mkdtemp(join(tmpdir(), "udoc-mcp-")));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const report = join(directory, "report.docx");
    await writeFile(report, "Report.");
    return { directory, report };
}

/** The documents kept in `standIn`. */
const documentsIn = ({ server, engine }: StandInServer = standInServer()) => new Documents(server, engine);

const refused = (code: string) => (error: unknown) => error instanceof ToolError && error.code === code;
const editing = { reading: false };
const contents = (path: string) => readFile(path, "utf8");

test("an edit stays in the open document until it's saved", async (t) => {
    const { report } = await folder(t);
    const documents = documentsIn();
    const { document, unsavedChanges } = await documents.open(report);
    assert.equal(unsavedChanges, false);
    await documents.call(document, "insert_text", { text: " More." }, editing);
    assert.equal(await contents(report), "Report.");
    assert.deepEqual(await documents.save(document), {
        document,
        path: report,
        docType: "wordprocessing",
        unsavedChanges: false,
    });
    assert.equal(await contents(report), "Report. More.");
});

test("a file open already gives the same document, and by a link to it too", async (t) => {
    const { directory, report } = await folder(t);
    const documents = documentsIn();
    const first = await documents.open(report);
    await documents.call(first.document, "insert_text", { text: " More." }, editing);
    const link = join(directory, "link.docx");
    await symlink(report, link);
    for (const path of [report, link]) {
        const again = await documents.open(path);
        assert.equal(again.document, first.document);
        assert.equal(again.alreadyOpen, true);
        assert.equal(again.unsavedChanges, true);
        assert.equal(again.fileChangedSince, undefined);
    }
});

test("a file changed since opens afresh, unless the open document has edits to lose", async (t) => {
    const { report } = await folder(t);
    const documents = documentsIn();
    const first = await documents.open(report);
    await writeFile(report, "Someone else's report.");
    const second = await documents.open(report);
    assert.notEqual(second.document, first.document);
    await assert.rejects(documents.call(first.document, "read_text", {}, editing), refused("no_document"));

    await documents.call(second.document, "insert_text", { text: " Mine." }, editing);
    await writeFile(report, "Someone else's again.");
    const third = await documents.open(report);
    assert.equal(third.document, second.document);
    assert.equal(third.fileChangedSince, true);
});

test("a save back refuses a file changed since, and replaces it when told to", async (t) => {
    const { report } = await folder(t);
    const documents = documentsIn();
    const { document } = await documents.open(report);
    await documents.call(document, "insert_text", { text: " Mine." }, editing);
    await writeFile(report, "Someone else's report.");
    await assert.rejects(documents.save(document), refused("file_changed"));
    assert.equal(await contents(report), "Someone else's report.");
    await documents.save(document, undefined, true);
    assert.equal(await contents(report), "Report. Mine.");
    // Its own write isn't someone else's change.
    await documents.save(document);
});

test("a save to another path refuses a file there, and is the document's file after", async (t) => {
    const { directory, report } = await folder(t);
    const standIn = standInServer();
    const documents = documentsIn(standIn);
    const { document } = await documents.open(report);
    await documents.call(document, "insert_text", { text: " More." }, editing);
    const taken = join(directory, "taken.docx");
    await writeFile(taken, "Taken.");
    await assert.rejects(documents.save(document, taken), refused("file_exists"));
    assert.equal(await contents(taken), "Taken.");

    const template = join(directory, "report.dotx");
    assert.equal((await documents.save(document, template)).path, template);
    assert.equal(await contents(report), "Report.");
    await documents.call(document, "insert_text", { text: " Again." }, editing);
    await documents.save(document);
    assert.equal(await contents(template), "Report. More. Again.");
    // Another format than it came from is written afresh, not over the original.
    assert.deepEqual(standIn.sessions[0]!.saves[0], { format: "dotx", strategy: "rewrite" });
});

test("a save says which formats a document doesn't save as", async (t) => {
    const { directory, report } = await folder(t);
    const documents = documentsIn();
    const { document } = await documents.open(report);
    for (const name of ["report.doc", "report", "report.udoc", "report.pdf", ".zshrc"]) {
        await assert.rejects(documents.save(document, join(directory, name)), refused("unsaveable_format"), name);
    }
    assert.deepEqual(await readdir(directory), ["report.docx"]);
});

test("a file replaced keeps its permissions and the link to it, and no partial file is left", async (t) => {
    const { directory, report } = await folder(t);
    await chmod(report, 0o640);
    const link = join(directory, "link.docx");
    await symlink(report, link);
    const documents = documentsIn();
    const { document } = await documents.open(link);
    await documents.call(document, "insert_text", { text: " More." }, editing);
    await documents.save(document);
    assert.equal(await contents(report), "Report. More.");
    assert.equal((await stat(report)).mode & 0o777, 0o640);
    assert.equal(await realpath(link), report);
    assert.deepEqual((await readdir(directory)).sort(), ["link.docx", "report.docx"]);
});

test("a new document has no file until it's saved to one", async (t) => {
    const { directory } = await folder(t);
    const documents = documentsIn();
    const created = await documents.create("docx");
    assert.equal(created.path, undefined);
    await assert.rejects(documents.save(created.document), refused("no_path"));
    const path = join(directory, "new.docx");
    assert.equal((await documents.save(created.document, path)).path, path);
    await documents.close(created.document);
});

test("a close refuses to lose edits, unless told to", async (t) => {
    const { report } = await folder(t);
    const documents = documentsIn();
    const { document } = await documents.open(report);
    // Copying changes nothing, though it isn't a tool that only reads.
    await documents.call(document, "copy_of", {}, editing);
    await documents.call(document, "insert_text", { text: " More." }, editing);
    await assert.rejects(documents.close(document), refused("unsaved_changes"));
    await documents.close(document, true);
    await assert.rejects(documents.close(document), refused("no_document"));
    const unedited = await documents.open(report);
    await documents.call(unedited.document, "copy_of", {}, editing);
    await documents.close(unedited.document);
});

test("an export is of all of it, or a page of it, and never over its own file", async (t) => {
    const { directory, report } = await folder(t);
    const documents = documentsIn(standInServer("image"));
    const { document } = await documents.open(report);
    const pdf = join(directory, "report.pdf");
    await documents.export(document, pdf);
    assert.equal(await contents(pdf), "pdf of Report.");
    await assert.rejects(documents.export(document, pdf), refused("file_exists"));
    await documents.export(document, pdf, { overwrite: true });
    await assert.rejects(documents.export(document, pdf, { page: 1, overwrite: true }), refused("page"));
    await assert.rejects(documents.export(document, join(directory, "1.png")), refused("page"));
    await documents.export(document, join(directory, "1.png"), { page: 1 });
    await assert.rejects(documents.export(document, join(directory, "2.png"), { page: 2 }), refused("no_page"));
    await assert.rejects(documents.export(document, join(directory, "r.html")), refused("unexportable_format"));

    const picture = join(directory, "picture.png");
    await writeFile(picture, "Picture.");
    const opened = await documents.open(picture);
    const over = documents.export(opened.document, picture, { page: 1, overwrite: true });
    await assert.rejects(over, refused("own_file"));
});

test("a PDF is of the sheets, the view and the paper named, which a page takes none of", async (t) => {
    const { directory, report } = await folder(t);
    const standIn = standInServer();
    const documents = documentsIn(standIn);
    const { document } = await documents.open(report);
    const pdf = join(directory, "report.pdf");
    await documents.export(document, pdf, { sheets: [3, 1] });
    await documents.export(document, pdf, { view: "resource", paper: "a3", overwrite: true });
    assert.deepEqual(standIn.sessions[0]!.exports, [
        { sheets: [2, 0], view: undefined, paper: undefined },
        { sheets: undefined, view: "resource", paper: "a3" },
    ]);
    const page = documents.export(document, join(directory, "1.png"), { page: 1, view: "notesPage" });
    await assert.rejects(page, refused("print_options"));
});

test("a locked file asks for its password, then for another", async (t) => {
    const { directory } = await folder(t);
    const path = join(directory, "locked.docx");
    await writeFile(path, "locked away");
    const standIn = standInServer();
    const documents = documentsIn(standIn);
    await assert.rejects(documents.open(path), refused("password"));
    await assert.rejects(documents.open(path, { password: "wrong" }), refused("password"));
    const { document } = await documents.open(path, { password: PASSWORD });

    // What's kept has no password, so a save is of the file, which has, with the edits since.
    await documents.call(document, "insert_text", { text: " More." }, editing);
    const saved = await documents.save(document);
    assert.equal(saved.unsavedChanges, false);
    assert.equal(await contents(path), "locked away More.");
    assert.deepEqual(standIn.sessions[0]!.saves, []);
    assert.deepEqual(standIn.files[0]!.saves, [{ format: "docx" }]);
    assert.equal((await standIn.files[0]!.session.closed).code, "invalidRequest", "and no session stays open on it");
});

test("a document is opened from the package of it, which is kept as long as it's open", async (t) => {
    const { directory, report } = await folder(t);
    const standIn = standInServer();
    const documents = documentsIn(standIn);
    const csv = join(directory, "data.csv");
    await writeFile(csv, "a;b");
    const { document } = await documents.open(csv, { delimiter: ";" });
    assert.deepEqual(standIn.imports, [{ format: "csv", delimiter: ";" }]);
    assert.equal(standIn.files.length, 0, "no session is opened on the file itself");
    await documents.call(document, "insert_text", { text: "!" }, editing);
    assert.deepEqual(standIn.asked, [], "nobody is there to send an edit to");
    await documents.close(document, true);
    assert.deepEqual(standIn.asked, ["delete"]);

    await documents.open(report);
    standIn.sessions[1]!.crash("unreachable");
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(standIn.asked, ["delete", "delete"]);
});

test("a udoc package opens as the document in it", async (t) => {
    const { directory } = await folder(t);
    const standIn = standInServer();
    const documents = documentsIn(standIn);
    const path = join(directory, "report.udoc");
    await writeFile(path, "Packaged.");
    const opened = await documents.open(path);
    assert.equal(opened.path, path);
    // The document is made anew from the package, which stays as it is.
    assert.deepEqual(standIn.files[0]!.saves, [{ format: "docx", strategy: "rewrite", breakSignatures: true }]);
    assert.deepEqual(standIn.imports, [{ format: "docx" }]);
});

test("a document whose engine crashed says so, and one there never was doesn't", async (t) => {
    const { report } = await folder(t);
    const standIn = standInServer();
    const documents = documentsIn(standIn);
    const { document } = await documents.open(report);
    standIn.sessions[0]!.crash("unreachable");
    await new Promise((resolve) => setImmediate(resolve));
    await assert.rejects(documents.save(document), /engine crashed.*unreachable/u);
    await assert.rejects(documents.save("doc_0"), /No document `doc_0` is open/u);
    assert.notEqual((await documents.open(report)).document, document);
    await assert.rejects(documents.open(join(report, "..", "none.docx")), refused("no_file"));
});

/** A document open from `report.docx`, where the person edits it too. */
async function shared(t: TestContext) {
    const { report } = await folder(t);
    const person = standInServer();
    const documents = documentsIn(person);
    const { document } = await documents.open(report);
    await documents.share(document);
    person.asked.length = 0;
    const insert = (text: string) => documents.call(document, "insert_text", { text }, editing);
    const read = () => documents.call(document, "read_text", {}, { reading: true });
    return {
        report,
        documents,
        document,
        person,
        insert,
        read,
        edit: (text: string) => person.edit(person.sessions[0]!, text),
    };
}

test("a document shown is as its file has it, and nobody has edited it", async (t) => {
    const { documents, document, read } = await shared(t);
    assert.equal((await read()).personEdited, false);
    assert.equal((await documents.info(document)).unsavedChanges, false);
    await documents.close(document);
});

test("the person's edits come in before what the agent reads, which it's told once", async (t) => {
    const { documents, document, read, edit } = await shared(t);
    assert.equal((await read()).personEdited, false);
    edit(" Theirs.");
    const { output, personEdited } = await read();
    assert.equal((output as { text: string }).text, "Report. Theirs.");
    assert.equal(personEdited, true);
    assert.equal((await read()).personEdited, false);
    assert.equal((await documents.info(document)).unsavedChanges, true);
});

test("a file opened twice at once is one document, and the person's opening it tells the agent nothing", async (t) => {
    const { documents, document, report, read, edit } = await shared(t);
    edit(" Theirs.");
    assert.equal(await documents.openShown(report), document);
    assert.equal((await read()).personEdited, true);
    assert.equal(await documents.hasFile(report), true);
    const notes = `${report}.notes.docx`;
    await writeFile(notes, "Notes.");
    assert.equal(await documents.hasFile(notes), false);
    const [opened, shown] = await Promise.all([documents.open(notes), documents.openShown(notes)]);
    assert.equal(opened.document, shown);
    assert.equal((await documents.list()).length, 2);
});

test("an edit is made on the document as the agent last read it", async (t) => {
    const { person, insert, read, edit } = await shared(t);
    await read();
    edit(" Theirs.");
    await insert(" Mine.");
    assert.deepEqual(person.asked, ["sync", "send"], "it's sent on, and nothing is taken in");
    const { output, personEdited } = await read();
    assert.equal((output as { text: string }).text, "Report. Mine. Theirs.");
    assert.equal(personEdited, true);
});

test("an edit is refused once where the person's came in as they opened the file, which no read told of", async (t) => {
    const { documents, document, report, insert, edit } = await shared(t);
    edit(" Theirs.");
    assert.equal(await documents.openShown(report), document);
    await assert.rejects(insert(" Mine."), refused("person_edited"));
    await insert(" Mine.");
    await documents.save(document);
    assert.equal(await contents(report), "Report. Theirs. Mine.");
});

test("a save of the agent's, a list and a close each count the person's edits", async (t) => {
    const { documents, document, report, edit } = await shared(t);
    edit(" One.");
    const saved = await documents.save(document);
    assert.equal(saved.personEdited, true);
    assert.equal(await contents(report), "Report. One.");
    edit(" Two.");
    const [listed] = await documents.list();
    assert.ok(listed!.unsavedChanges && listed!.personEdited);
    edit(" Three.");
    await assert.rejects(
        documents.close(document),
        (error) => refused("unsaved_changes")(error) && /the person's among them/u.test((error as Error).message),
    );
});

test("an edit stands where it can't be sent on, and what's closed is shared no more", async (t) => {
    const { documents, document, person, insert } = await shared(t);
    person.failing = true;
    t.mock.method(console, "error", () => {});
    await insert(" Mine.");
    await documents.save(document);
    await documents.close(document);
    assert.deepEqual(person.asked, ["send", "sync", "sync", "delete"]);
    assert.equal(await documents.share(document), undefined);
});
