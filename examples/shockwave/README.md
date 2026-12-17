# Shockwave

A sales enablement app built on the docMentis udoc packages: Larchmere, an
imaginary asset manager, keeps its pitch books, fact sheets and commentaries in
it, and its sales team uses them with the institutions it pitches. It shows the packages doing a real job, and
is where we dogfood them: what their public API lacks goes in
[`GAPS.md`](GAPS.md). Its design is
[`docs/design/examples-shockwave.md`](../../docs/design/examples-shockwave.md).
So far: signing in, the app's shell, and the library, its folders and files,
each opened in the viewer from its own bytes before it's uploaded, and from
udoc-server once it is; edited in the editor; and saved as versions, which are
reviewed, approved and published; the collections a sales manager arranges
what's published in, for everyone at the tenant to read; and the deal rooms sales
prepare it in together, backstage, each put on a frontstage that its buyers read at
a link, with no account, and what they read, anonymously, for those who shared it;
and the templates of the pitch book and of the due diligence questionnaire, which
the library previews and a deal room personalizes with its deal's data, filled by
udoc-server, and refreshes as the deal moves on.

## Running it

From the repo's root:

```sh
npm install
npm run shockwave  # the backend on 5281, and the pages on http://localhost:5280
```

It runs against this checkout's packages: `npm run shockwave` installs
shockwave's own dependencies when they're missing or out of date, builds any of
those packages not built yet, and runs `npm run dev` here, which does the rest
once those are in place. The viewer's and the editor's workers carry the
engine's JavaScript from when they were built: after the engine's rebuilt
(`just build-wasm` in its checkout), restart shockwave, which builds them again.

`npm run build` then `npm start` serves the built app from the backend alone,
at http://127.0.0.1:5281.

| Setting              | Default | What it is                                                                                                                                                   |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SHOCKWAVE_PORT`     | `5281`  | The backend's port.                                                                                                                                          |
| `SHOCKWAVE_WEB_PORT` | `5280`  | Where Vite serves the pages in development.                                                                                                                  |
| `SHOCKWAVE_DATA`     | `data/` | The database, and the documents udoc-server keeps.                                                                                                           |
| `UDOC_LICENSE`       | none    | A docMentis license key for the backend's udoc-node; without one, free mode, where the engine activates online each time a document opens and reports usage. |
| `UDOC_DOMAIN`        | none    | The domain that license is issued for.                                                                                                                       |
| `SHOCKWAVE_SEED`     | all     | `users` seeds Larchmere and its users alone, with no library, collections or deal room.                                                                      |

To start over from the seed, stop shockwave and run `npm run shockwave:clear`
from the repo's root (`npm run clear` here), which deletes its data.

## Signing in

An empty database is seeded with Larchmere and its users, who all sign in with
the demo's password, `shockwave`:

| Email                            | Who                                        | Role     |
| -------------------------------- | ------------------------------------------ | -------- |
| `maya.patel@larchmere.example`   | Maya Patel, Product Marketing Manager      | admin    |
| `colin.okafor@larchmere.example` | Colin Okafor, Compliance Officer           | reviewer |
| `sam.hughes@larchmere.example`   | Sam Hughes, Head of Institutional Sales    | manager  |
| `ryan.brooks@larchmere.example`  | Ryan Brooks, Director, Institutional Sales | member   |
| `paula.ortiz@larchmere.example`  | Paula Ortiz, Client Portfolio Manager      | member   |

A database from before one of these users gets them the next time shockwave
starts.

## What it starts with

Once the backend's up, Larchmere's people fill an empty database through the
app's own routes, as they would by hand (`server/seedContent.ts`), in about 20
seconds:

- **Library.** Maya uploads ten files in five folders: the Global Equity pitch
  book, its template and the firm overview (PowerPoint), three strategies' fact
  sheets and the quarter's market commentary (PDF), the Global Equity due
  diligence questionnaire and its template (Word), and the performance and fees
  workbook (Excel). Colin approves eight, which Maya publishes; he returns the
  infrastructure fact sheet with a note, and the commentary waits for his
  review.
- **Collections.** Sam arranges what's published in two, the Global Equity Pitch
  Kit and Firm and Fixed Income, with how to use each file.
- **Deal room.** Ryan prepares one with Paula for Calderwood County ERS's global
  equity search, from the pitch kit, its pitch book and its RFP response
  personalized from their templates with the search's data, and puts the pitch
  book and the fact sheet on its frontstage. No buyer has visited: open its link
  to be one.

Larchmere, its strategies, people, indices and figures are made up, and each
file says so. The files are in `seed/larchmere/files/`, made by
`seed/generate/`: Python (python-pptx, python-docx and openpyxl) writes the
decks, the documents and the workbook from one set of figures, and Microsoft
Word saves the fact sheets and the commentary as PDF, as Larchmere's marketing
would. To change them, edit the generator and run
`node seed/generate/generate.mjs` here, on a Mac with Word, and with the
packages built. A seed stopped part way says so each time shockwave starts, until its
data's cleared.

## How it's laid out

| Path      | What                                             |
| --------- | ------------------------------------------------ |
| `server/` | The backend: Fastify, and SQLite (`node:sqlite`) |
| `web/`    | The frontend: React, and React Router            |
| `shared/` | The API's types, which both import               |
| `seed/`   | The seed's files: Larchmere's logo, and library  |

`npm run test:isolation`, here, attacks each tenant with another: the real backend,
on data of its own, with no browser. Run it after a change to the data or the routes.
It fails for a route, a foreign key or a table it doesn't attack, and says what to add.
