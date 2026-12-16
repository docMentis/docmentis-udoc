// The notices of the other people's software a build bundles: each package,
// with its version, its license and its license text, one copy of a text the
// packages share. udoc-ui's scripts/bundle-video-js.mjs and udoc-mcp's
// scripts/build-app.mjs write them beside their bundles, in
// THIRD-PARTY-NOTICES.md.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** A package's repository as a URL: a `git+https://host/repo.git` one as its page, and npm's `owner/repo` and `github:owner/repo` shorthands as GitHub's. */
function sourceUrl(repository) {
    const shorthand = /^(?:github:)?([\w.-]+\/[\w.-]+)$/.exec(repository);
    if (shorthand) return `https://github.com/${shorthand[1]}`;
    return repository.replace(/^git\+/, "").replace(/\.git$/, "");
}

/** The directory of the package `name` as installed for the package in `from`: Node's lookup, up the `node_modules` above it. */
function installed(name, from) {
    for (let directory = from; directory !== dirname(directory); directory = dirname(directory)) {
        const candidate = join(directory, "node_modules", name);
        if (existsSync(join(candidate, "package.json"))) return candidate;
    }
    throw new Error(`[third-party-notices] ${name} isn't installed for ${from}`);
}

/**
 * The notices for a bundle of `inputs`, the files an esbuild metafile lists,
 * after `intro`, which says what bundles them; how many packages they cover,
 * and how many license texts there are.
 */
export function thirdPartyNotices(inputs, intro) {
    /** Each package the bundle took a file from, by its directory. */
    const packages = new Map();

    /** Add the package in `directory`, and with `bundled`, every package it depends on: its file holds their code too. */
    function addPackage(directory, bundled = false) {
        if (packages.has(directory)) return;
        const manifest = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
        const texts = readdirSync(directory)
            .filter((file) => /^(licen[cs]e|notice|copying)/i.test(file))
            .sort()
            .map((file) => readFileSync(join(directory, file), "utf8").trim());
        if (texts.length === 0) throw new Error(`[third-party-notices] ${manifest.name} ships no license text`);
        const repository = typeof manifest.repository === "string" ? manifest.repository : manifest.repository?.url;
        packages.set(directory, {
            name: manifest.name,
            version: manifest.version,
            license: manifest.license,
            source: sourceUrl(repository ?? manifest.homepage ?? `https://www.npmjs.com/package/${manifest.name}`),
            text: texts.join("\n\n"),
        });
        if (!bundled) return;
        for (const name of Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })) {
            addPackage(installed(name, directory), true);
        }
    }

    for (const input of inputs) {
        const match = /^(.*node_modules\/(?!@docmentis\/)(?:@[^/]+\/)?[^/]+)\//.exec(input);
        if (!match) continue;
        const directory = resolve(match[1]);
        // A file webpack built — dash.js's — holds its dependencies' code, their
        // license comments in a file beside it. Those comments go in, for they
        // name code no package here holds (webpack's `buffer`), and so does every
        // package it depends on.
        const comments = `${input}.LICENSE.txt`;
        const bundled = existsSync(comments);
        addPackage(directory, bundled);
        const pkg = packages.get(directory);
        if (bundled) pkg.text += `\n\n${readFileSync(comments, "utf8").trim()}`;
        // So does one another bundler built, the MCP client's, which keeps
        // their license comments in it.
        for (const [comment] of readFileSync(input, "utf8").matchAll(/\/\*![^]*?\*\//g)) {
            if (/copyright/i.test(comment) && !pkg.text.includes(comment)) pkg.text += `\n\n${comment}`;
        }
    }

    // The packages that share a license text, word for word, under one copy of it.
    const byText = new Map();
    for (const pkg of [...packages.values()].sort((a, b) => a.name.localeCompare(b.name))) {
        byText.set(pkg.text, [...(byText.get(pkg.text) ?? []), pkg]);
    }
    const sections = [...byText].map(([text, sharing]) => {
        const list = sharing.map((pkg) => `- ${pkg.name} ${pkg.version} (${pkg.license}) — ${pkg.source}`).join("\n");
        return `${list}\n\n\`\`\`text\n${text}\n\`\`\``;
    });
    return {
        notices: `# Third-party notices\n\n${intro.trim()}\n\n${sections.join("\n\n")}\n`,
        packages: packages.size,
        texts: byText.size,
    };
}
