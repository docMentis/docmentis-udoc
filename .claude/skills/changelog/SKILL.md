---
name: changelog
description: Write CHANGELOG.md's [Unreleased] section for a release — a short, high-level summary of what changed since the last one, from this repo's commits and the engine's across the releases the udoc-wasm pin moved over. Use before a release, or when asked to update the changelog.
---

# Update the changelog

Sum up what changed since the last release in the `## [Unreleased]` section of
`CHANGELOG.md`, for a developer deciding whether to upgrade. It is a summary,
not a list of commits: the 0.9.10 section is the model. `$ARGUMENTS`, when
given, is a git ref to collect from in place of the last release tag.

## Confidentiality: read first, it applies to every entry

This repo and its changelog are public. The engine is not: it is developed in
the private `../docmentis-udoc-engine` with private dependency repos of its
own. For a change that comes from any of them:

- Describe what a user of the packages sees: the problem fixed, the format or
  feature gained. "A PDF whose fonts are embedded twice renders its text once",
  never the code that changed.
- Never name a private repo, crate, module, file or function, or quote an
  engine commit message, even rephrased closely.
- When in doubt, describe the symptom, not the fix.

This repo's own commits are public, and an entry for one may name the public
API it changes: an option, a method, an event.

## 1. The range

- The last release is the newest `v*` tag: `git describe --tags --match 'v*' --abbrev=0`.
  Collect from it (or `$ARGUMENTS`) to `HEAD`. With no commits since, say so and stop.
- The engine pin is `@docmentis/udoc-wasm` in `packages/udoc-ui/package.json`.
  Read it at the tag (`git show <tag>:packages/udoc-ui/package.json`) and at
  `HEAD`. When they differ, the engine moved from release `<old>` to `<new>`.

## 2. This repo's commits

`git log <tag>..HEAD`, reading each commit's body as well as its subject.

- `feat` and `fix` are the candidates, and a `refactor` or `perf` whose effect
  a user sees. Skip `chore`, `docs`, `test`, and the `demo`, `docs` and
  `examples` scopes, but for an engine update (`chore: Build on udoc-wasm …`),
  which step 3 covers.
- The scope names the package: `viewer`, `editor`, `node`, `cli`, `server`,
  `mcp`, `tools`. A `ui` change reaches users through the viewer and the editor,
  so it is theirs, as they show it.

## 3. The engine's commits

Only when the pin moved, and only from the engine checkout beside this one;
without it, say the engine's changes weren't collected, and write this repo's.

- `git -C ../docmentis-udoc-engine log udoc-wasm-v<old>..udoc-wasm-v<new>`.
- Each engine release commit (`git log -1 udoc-wasm-v<version>`) lists the
  dependency repos it was built with and their commits. For each one listed in
  both releases, `git -C ../<repo> log <old-commit>..<new-commit>`.
- `feat` and `fix` are the candidates, and a `perf` a user feels. They reach
  users through every package that runs the engine.

## 4. The entries

Group the candidates by topic first (tables in Word documents, slide shows,
export), then write a line for a topic, not for a commit. Aim for 20 entries or
fewer however many commits there are, most of them one line.

Under `## [Unreleased]`, these headings in this order, leaving out the empty
ones. There are no package headings.

- `### Changed`: only what breaks a customer's app, which most releases have none
  of. A setup the docs or examples show, or a public call, worked in the last
  release and stops working after the upgrade. Check each against the last tag
  (`git grep <what> <tag> -- '*.md' packages/udoc-docs examples`), and say what
  to do: "add … to your import map". A renamed file no one is told to name, a
  string no longer shown or a new default look is not one.
- `### Added`: features, one line each, however many options one has.
- `### Improved`: rendering quality and speed, by area: "Rendering of tables and
  footnotes in Word documents."
- `### Fixed`: the bugs someone would look for: a file that won't open, a crash,
  content lost on save, a control that doesn't work. Say what went wrong. A
  small rendering fix belongs in a line under Improved, or nowhere.

The wording:

- Never compare with Office or another product: no "as in Word", "matches
  PowerPoint" or "closer to Excel". "Word document" and "presentation", as the
  names of formats, are fine.
- Outside Fixed, leave out how it behaved before.
- Start a line with the package only when the change is limited to it:
  "Editor: …", "Viewer and editor: …", "Tools: …".
- No commit prefixes or hashes, and an API name only where the reader has to
  type it.
- Don't write the "Built on `@docmentis/udoc-wasm` …" line: `npm run release`
  adds it when it dates the section.

## 5. Write it

- `[Unreleased]` runs from its heading to the next `## [`. Keep what the lines
  already under `### Changed` say, as they were added when the change landed.
  Fold any others into the summary. Leave released sections alone.
- Edit `CHANGELOG.md` in place, run `npx prettier --write CHANGELOG.md`, and
  don't commit: show the section for review, and name the notable changes you
  folded or left out, so the user can ask for one back.
