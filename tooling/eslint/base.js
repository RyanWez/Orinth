import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import turboPlugin from "eslint-plugin-turbo";
import tseslint from "typescript-eslint";

export const sharedRules = {
  "@typescript-eslint/no-explicit-any": "error",
  "@typescript-eslint/no-unused-vars": [
    "error",
    {
      argsIgnorePattern: "^_",
      varsIgnorePattern: "^_",
      caughtErrorsIgnorePattern: "^_",
    },
  ],
};

export const baseIgnores = {
  ignores: ["dist/**", ".next/**", "node_modules/**", ".turbo/**", "drizzle/**"],
};

/** @type {import("eslint").Linter.Config[]} */
export const config = [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  turboPlugin.configs["flat/recommended"],
  eslintConfigPrettier,
  {
    rules: sharedRules,
  },
  baseIgnores,
];

export default config;
