import tseslint from "typescript-eslint";
export default [
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    languageOptions: { parser: tseslint.parser },
    rules: {
      "no-debugger": "error",
      "no-constant-condition": "error",
      "no-dupe-keys": "error",
    },
  },
];
