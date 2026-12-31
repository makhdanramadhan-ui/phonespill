import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["public/", ".wrangler/"] },
  js.configs.recommended,
  { files: ["src/**/*.js"], languageOptions: { globals: globals.browser } },
  { files: ["worker/**/*.js"], languageOptions: { globals: globals.serviceworker } },
  { files: ["test/**/*.js"], languageOptions: { globals: globals.node } },
];
