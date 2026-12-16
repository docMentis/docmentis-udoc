import js from "@eslint/js";
import tseslint from "typescript-eslint";
import eslintConfigPrettier from "eslint-config-prettier";
import globals from "globals";

export default tseslint.config(
    {
        ignores: ["**/dist/", "**/node_modules/", "target/", "**/*.js", "examples/"],
    },

    js.configs.recommended,
    ...tseslint.configs.recommended,

    {
        files: ["**/*.ts"],
        languageOptions: {
            globals: {
                ...globals.browser,
            },
        },
        rules: {
            "@typescript-eslint/no-unused-vars": [
                "error",
                {
                    argsIgnorePattern: "^_",
                    varsIgnorePattern: "^_",
                },
            ],
            "@typescript-eslint/consistent-type-imports": [
                "error",
                { prefer: "type-imports", fixStyle: "separate-type-imports" },
            ],
            "@typescript-eslint/no-empty-function": "off",
            "@typescript-eslint/no-non-null-assertion": "off",
            "@typescript-eslint/no-empty-object-type": "off",
        },
    },

    // udoc-ui is what the viewer and the editor are built on, so it reaches
    // neither, and the viewer never reaches the editor, whose edit mode is its
    // own. Their package.json files don't list them, but workspace hoisting
    // would resolve the import anyway.
    {
        files: ["packages/udoc-ui/**/*.ts"],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    patterns: [
                        {
                            group: [
                                "@docmentis/udoc-editor",
                                "@docmentis/udoc-editor/*",
                                "@docmentis/udoc-viewer",
                                "@docmentis/udoc-viewer/*",
                            ],
                            message: "udoc-ui is the base of the viewer and the editor; it imports neither.",
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ["packages/udoc-viewer/**/*.ts"],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    patterns: [
                        {
                            group: ["@docmentis/udoc-editor", "@docmentis/udoc-editor/*"],
                            message: "The viewer never imports the editor.",
                        },
                    ],
                },
            ],
        },
    },

    // udoc-tools runs inside the hosts' workers, so it reaches none of the
    // hosts: only the engine.
    {
        files: ["packages/udoc-tools/**/*.ts"],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    patterns: [
                        {
                            group: [
                                "@docmentis/udoc-*",
                                "!@docmentis/udoc-wasm",
                                "!@docmentis/udoc-wasm/*",
                                "!@docmentis/udoc-tools",
                                "!@docmentis/udoc-tools/*",
                            ],
                            message: "udoc-tools runs inside the hosts; it imports none of them, only the engine.",
                        },
                    ],
                },
            ],
        },
    },

    // udoc-mcp's server runs in Node and its app in a browser's sandbox, so
    // neither reaches into the other, nor into the other's packages: what they
    // share is src/protocol.ts.
    {
        files: ["packages/udoc-mcp/src/server/**/*.ts"],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    patterns: [
                        {
                            group: ["**/app/*", "@docmentis/udoc-editor", "@modelcontextprotocol/ext-apps"],
                            message: "The app is built into a page of its own, which the server only reads.",
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ["packages/udoc-mcp/src/app/**/*.ts"],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    patterns: [
                        {
                            group: [
                                "**/server/*",
                                "@docmentis/udoc-node",
                                "@docmentis/udoc-node/*",
                                "@docmentis/udoc-server",
                                "node:*",
                            ],
                            message: "The app runs in a browser; it asks the server through its tools.",
                        },
                    ],
                },
            ],
        },
    },

    // Worker/Node config files, the tests, and the Node packages run outside
    // the browser.
    {
        files: [
            "**/vite.config.ts",
            "**/.vitepress/config.ts",
            "**/*.config.mjs",
            "**/scripts/*.mjs",
            "**/test/**/*.ts",
            "packages/udoc-node/src/**/*.ts",
            "packages/udoc-cli/src/**/*.ts",
            "packages/udoc-server/src/**/*.ts",
            "packages/udoc-mcp/src/server/**/*.ts",
        ],
        languageOptions: {
            globals: {
                ...globals.node,
            },
        },
    },

    eslintConfigPrettier,
);
