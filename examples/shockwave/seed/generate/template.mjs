// The pitch book's and the DDQ's templates, which a deal room fills with its
// deal's data: main.py writes the deck with its binding places as `{{…}}`
// tags, the badge's binding in its shape's tag, and its slides' bindings in
// theirs — the mandate's vehicle's slide, one for each of the team, and the
// finals' transition plan — and the DDQ as an RFP response, its client, its
// mandate, its team, the custodian's answer by the mandate's vehicle and the
// finals' transition plan as tags in its text. udoc makes each a template
// here — its tags binding places — and gives it the sample data an author
// previews it with, as Maya would in the editor's Automation tab and Data
// panel.
//
// generate.mjs runs this with the rest; `node seed/generate/template.mjs`, from
// shockwave's folder, makes the templates alone, with no Word.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { UDocNode } from "@docmentis/udoc-node";

const here = import.meta.dirname;
const larchmere = join(here, "..", "larchmere");

/** The file the pitch book's template is kept as, in `files/`. */
export const TEMPLATE = "global-equity-pitch-book-template.pptx";

/** The file the DDQ's template is kept as, in `files/`. */
export const DDQ_TEMPLATE = "global-equity-ddq-template.docx";

/** What an author previews the template with: a made-up search, a separate account, its team Larchmere's two contacts. */
export const SAMPLE_DATA = {
    client: { name: "Ashby Teachers' Retirement Fund" },
    meeting: { date: "November 2026", isFinals: false },
    mandate: { size: "$250 million", vehicle: "separate account" },
    team: [
        {
            name: "Ryan Brooks",
            role: "Director, Institutional Sales",
            email: "ryan.brooks@larchmere.example",
            bio: "Ryan has looked after Larchmere's public pension clients in North America since 2017, after twelve years advising pension boards at a consultant. He is your first call for anything about your account.",
        },
        {
            name: "Paula Ortiz",
            role: "Client Portfolio Manager",
            email: "paula.ortiz@larchmere.example",
            bio: "Paula speaks for the Global Equity team: the portfolio, its holdings and its results. She joined Larchmere's research team in 2015, covering health care, before she became the strategy's client portfolio manager.",
        },
    ],
};

/** What an author previews the DDQ's template with: the pitch book's, but for the bios, which it doesn't bind. */
export const DDQ_SAMPLE_DATA = {
    ...SAMPLE_DATA,
    team: SAMPLE_DATA.team.map(({ name, role, email }) => ({ name, role, email })),
};

/** Each template main.py writes to `staged`: its file, the format it's saved as, and its sample data. */
export const TEMPLATES = [
    { file: TEMPLATE, format: "pptx", sampleData: SAMPLE_DATA },
    { file: DDQ_TEMPLATE, format: "docx", sampleData: DDQ_SAMPLE_DATA },
];

/**
 * Make each document main.py wrote to `staged` a template, its sample data
 * given, and save it into `out`, in `udoc`'s sessions.
 */
export async function finishTemplates(udoc, staged, out) {
    for (const { file, format, sampleData } of TEMPLATES) {
        const session = await udoc.open(readFileSync(join(staged, file)));
        try {
            await session.execute({ automation: "makeTemplate" });
            await session.execute({ automation: { setSampleData: { data: sampleData } } });
            writeFileSync(join(out, file), await session.saveToBytes({ format }));
        } finally {
            await session.close();
        }
        console.log(`  ${file}, made a template by udoc`);
    }
}

/** The logo's PNG the decks carry, rendered by udoc into `work`. */
export async function renderLogo(udoc, work) {
    const logo = join(work, "logo.png");
    const svg = await udoc.open(readFileSync(join(larchmere, "logo.svg")));
    try {
        writeFileSync(logo, await svg.exportPageToBytes(0, { png: { scale: 8 } }));
    } finally {
        await svg.close();
    }
    return logo;
}

if (process.argv[1] === import.meta.filename) {
    const work = mkdtempSync(join(tmpdir(), "larchmere-template-"));
    const license = process.env.UDOC_LICENSE;
    const domain = process.env.UDOC_DOMAIN;
    const udoc = await UDocNode.create({ ...(license ? { license } : {}), ...(domain ? { domain } : {}) });
    try {
        const logo = await renderLogo(udoc, work);
        const python = process.env.PYTHON ?? "python3";
        const run = spawnSync(python, [join(here, "main.py"), logo, join(larchmere, "files"), work, "--template"], {
            stdio: "inherit",
            env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
        });
        if (run.status !== 0) throw new Error(`${python} main.py failed${run.error ? `: ${run.error.message}` : ""}`);
        await finishTemplates(udoc, work, join(larchmere, "files"));
    } finally {
        rmSync(work, { recursive: true, force: true });
    }
    process.exit(0);
}
