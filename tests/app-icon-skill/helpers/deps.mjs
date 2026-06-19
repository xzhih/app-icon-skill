import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const helperDir = dirname(fileURLToPath(import.meta.url));

export const scriptsDir = resolve(helperDir, "../../../skills/app-icon-skill/scripts");

const requireFromScripts = createRequire(resolve(scriptsDir, "package.json"));

export const { PNG } = requireFromScripts("pngjs");
