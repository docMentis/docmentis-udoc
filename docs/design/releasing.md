# Releasing

The published packages (udoc-tools, udoc-ui, udoc-viewer, udoc-editor,
udoc-node, udoc-cli, udoc-server, udoc-mcp and udoc-demo) release together, from CI, on
the engine release they pin.

## One version

Every published package is at one version, and a release publishes them all,
changed or not. They pin each other exactly (udoc-ui and udoc-node pin
udoc-tools; the viewer and the editor, udoc-ui; the CLI, the server and the
MCP server, udoc-node) and each pins the
`@docmentis/udoc-wasm` it is built against, so a fix to udoc-ui is already a
release of the viewer and the editor, and an engine release is a release of
every package that runs it. Versions apart would be bookkeeping with nothing
behind it. One changelog, `CHANGELOG.md` at the root, lists each release once,
in a few high-level lines written when it is cut.

## On the engine's minor

A release's major and minor are the engine's: 0.8.x is built on a 0.8
`@docmentis/udoc-wasm`. The patch is the packages' own, so a fix here needs no
engine release. An engine release with nothing new in it would still move the
binary's CDN URL, and every browser would fetch its 28 MB again. A move to a
new engine minor (`npm run update-engine`) makes the next release that minor's
`.0`. A breaking change here, which before 1.0 takes a minor, waits for the
engine's next minor or comes with it. Each release's changelog entry names the
engine it is built on.

## Cutting one

`npm run release -- <patch|minor|major|version>` (`scripts/release.mjs`)
checks the repo, npm and the changelog. It then sets the version, dates
`## [Unreleased]`, builds, runs the checks, commits `chore: Release <version>`,
tags `v<version>` and pushes. The tag is the release. The Release workflow
(`.github/workflows/release.yml`) runs the checks again against the engine on
npm, publishes the packages in dependency order (`scripts/publish.mjs`),
creates the GitHub Release from the changelog and deploys the docs
(`docs.yml`). A prerelease, such as 0.9.0-beta.1, goes out under the `next`
dist-tag and leaves the docs be. When a run fails part-way, run it again: it
skips a package already on npm.

## Only from CI

Nothing is published by hand. npm takes a publish of these packages only from
the Release workflow (trusted publishing, with provenance). Only that build is
sure to run the engine the packages pin: here, `scripts/link-engine.mjs` may
have linked in an engine checkout with unreleased changes under the last
release's version. The workers would bundle that glue beside the released
binary they fetch.

## A new package

npm sets up trusted publishing only for a package it already has. So a newly
published package goes out once by hand, as a placeholder, before its first
release. Its manifest needs `repository` naming this repo, which provenance
checks, and `publishConfig.access: "public"`.

1. Publish `0.0.0-placeholder` from a directory that holds only a
   `package.json`, with the package's name, `license`, `repository` and
   `publishConfig`: `npm publish --tag latest`. npm refuses a prerelease
   without a tag, and the first release moves `latest` off it. The version
   can't be `0.0.0-stage`: npm keeps that one for itself, and adds it to a new
   package.
2. Trust the Release workflow, once everything else is ready to release. npm
   drops a new trusted publisher that nothing is published through within 2
   days.

    ```sh
    npm trust github <package> --file release.yml --repo docMentis/docmentis-udoc --allow-publish
    ```

    Without `--allow-publish` it may only stage a version, and the workflow
    runs `npm publish`. npm doesn't check any of this until then.

3. In the package's settings on npmjs.com, set its publishing access to
   require two-factor authentication and disallow tokens.

Until this is done, a release stops at the new package: `scripts/publish.mjs`
publishes neither it nor the packages after it. Set it up and run the workflow
again.
