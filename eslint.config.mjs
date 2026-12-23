import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { settings: { next: { rootDir: "apps/*/" } } },
  {
    // The direction of dependence: apps use the packages, never the reverse,
    // and one app never reaches into another.
    files: ["packages/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: ["@/*", "**/apps/*"], message: "Packages must not import from an app. Pass it in instead." }] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    "**/.next/**",
    "out/**",
    "build/**",
    "**/next-env.d.ts",
    // Plain CommonJS run by migrate-mongo, not part of the app bundle.
    "migrations/**",
    "migrate-mongo-config.cjs",
  ]),
]);

export default eslintConfig;
