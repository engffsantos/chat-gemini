export default [
  {
    ignores: ["node_modules/**", "docs/**"],
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: {
        console: "readonly",
        process: "readonly",
        Buffer: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        fetch: "readonly",
        AbortController: "readonly",
        structuredClone: "readonly",
        Blob: "readonly",
        TextDecoder: "readonly",
        URL: "readonly",
        document: "readonly",
        window: "readonly",
        DOMPurify: "readonly",
        marked: "readonly",
      },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "no-undef": "error",
      eqeqeq: "error",
    },
  },
];
