import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node22",
  clean: true,
  sourcemap: true,
  noExternal: [/^@orinth\//],
  banner: {
    js: 'import { createRequire as __orinthCreateRequire } from "node:module"; const require = __orinthCreateRequire(import.meta.url);',
  },
  outExtension() {
    return { js: ".mjs" };
  },
});
