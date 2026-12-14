import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import eslintConfigPrettier from "eslint-config-prettier";
import turboPlugin from "eslint-plugin-turbo";
import { baseIgnores, sharedRules } from "./base.js";

/** @type {import("eslint").Linter.Config[]} */
export const config = [
  ...nextVitals,
  ...nextTypescript,
  turboPlugin.configs["flat/recommended"],
  eslintConfigPrettier,
  {
    rules: sharedRules,
  },
  baseIgnores,
];

export default config;
