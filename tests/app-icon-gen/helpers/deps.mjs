import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const helperDir = dirname(fileURLToPath(import.meta.url));

export const scriptsDir = resolve(helperDir, "../../../skills/app-icon-gen/scripts");

process.env.APP_ICON_GEN_SKIP_APPLE_EXPORTS ??= "1";

const requireFromScripts = createRequire(resolve(scriptsDir, "package.json"));

export const { PNG } = requireFromScripts("pngjs");
