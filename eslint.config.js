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
      // SAST com regras core do ESLint (Frente B): sem plugin novo p/ não
      // ampliar a superfície SCA; scripts/security/sast-check.mjs cobre o
      // que o core não cobre (innerHTML, child_process, Math.random...).
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",
      "no-proto": "error",
      "no-extend-native": "error",
      "no-caller": "error",
      "no-iterator": "error",
    },
  },
];
