import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const testDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(testDir, "../..");
const lintPath = join(repoRoot, "skills/app-icon-template-creator/scripts/template_lint.mjs");
const validTemplatePath = join(
  repoRoot,
  "skills/app-icon-gen/examples/semantic-image-prompts/black-stage-mark-signal-vault.md",
);
const templatesDir = dirname(validTemplatePath);

async function withTempTemplate(transform, fn) {
  const root = await mkdtemp(join(tmpdir(), "app-icon-template-lint-"));
  try {
    const source = await readFile(validTemplatePath, "utf8");
    const path = join(root, "candidate.md");
    await writeFile(path, transform(source), "utf8");
    return await fn(path);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

function runLint(path) {
  return execFileSync("node", [lintPath, path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

test("template-lint accepts every shipped semantic template", async () => {
  const templates = (await readdir(templatesDir)).filter((name) => name.endsWith(".md") && name !== "README.md").sort();
  assert.ok(templates.length > 0);
  for (const template of templates) {
    assert.doesNotThrow(() => runLint(join(templatesDir, template)), template);
  }
});

test("template-lint accepts CRLF Markdown", async () => {
  await withTempTemplate((source) => source.replace(/\n/g, "\r\n"), async (path) => {
    assert.doesNotThrow(() => runLint(path));
  });
});

test("template-lint rejects a missing descriptive opening paragraph", async () => {
  await withTempTemplate(
    (source) => source.replace(/^(# [^\n]+\n)[\s\S]*?(?=Expected source-layer mapping:)/, "$1\n"),
    async (path) => {
      assert.throws(() => runLint(path), /Command failed/);
    },
  );
});

test("template-lint rejects empty Variant Axes and Template Conversion Flow sections", async () => {
  for (const transform of [
    (source) => source.replace(/(## Variant Axes\n)[\s\S]*?(?=## Template Conversion Flow)/, "$1\n"),
    (source) => source.replace(/(## Template Conversion Flow\n)[\s\S]*?(?=## Example Instantiation)/, "$1\n"),
  ]) {
    await withTempTemplate(transform, async (path) => {
      assert.throws(() => runLint(path), /Command failed/);
    });
  }
});

test("template-lint keeps Style Family Template validation inside its section", async () => {
  await withTempTemplate(
    (source) =>
      source
        .replace(/(## Style Family Template\n)[\s\S]*?(?=## Variant Axes)/, "$1\n")
        .replace(/(## Example Instantiation \(Not A Default\)\n[\s\S]*?```text\n)/, "$1{app_name}\n"),
    async (path) => {
      assert.throws(() => runLint(path), /Command failed/);
    },
  );
});

test("template-lint ignores prose that merely contains a required heading string", async () => {
  await withTempTemplate(
    (source) =>
      source
        .replace(
          /^(# [^\n]+\n)/,
          "$1\nThis descriptive preamble mentions ## Style Family Template as prose, not as a real heading.\n\n```text\n{app_name} fake style content is intentionally long enough to expose substring-based section parsing.\n```\n",
        )
        .replace(/(## Style Family Template\n)[\s\S]*?(?=## Variant Axes)/, "$1\n"),
    async (path) => {
      assert.throws(() => runLint(path), /Command failed/);
    },
  );
});

test("template-lint ignores an earlier prose mention of the conversion-contract heading", async () => {
  await withTempTemplate(
    (source) =>
      source
        .replace(
          /^(# [^\n]+\n)/,
          '$1\nThe phrase ## Example Conversion Contract (Adapt After Selection) below is prose only.\n\n```json\n{"task":"generate_app_icon_reference","style_family":"fake","identity_risk":"low","layer_plan":[{"name":"mark","role":"foreground","geometry_constraints":["keep shape clear"],"must_preserve":["identity"],"must_not_add":["noise"]}]}\n```\n',
        )
        .replace(/(## Example Conversion Contract \(Adapt After Selection\)\n)[\s\S]*$/, "$1\n"),
    async (path) => {
      assert.throws(() => runLint(path), /Command failed/);
    },
  );
});

test("template-lint does not treat headings inside a fenced example as section boundaries", async () => {
  await withTempTemplate(
    (source) => source.replace(/(```text\n)/, "$1## Variant Axes\n"),
    async (path) => {
      assert.doesNotThrow(() => runLint(path));
    },
  );
});

test("template-lint rejects required fences that are only text inside an outer fence", async () => {
  for (const heading of [
    "## Style Family Template",
    "## Example Conversion Contract (Adapt After Selection)",
  ]) {
    await withTempTemplate(
      (source) => {
        const nextHeading = heading === "## Style Family Template" ? "## Variant Axes" : null;
        const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const pattern = nextHeading
          ? new RegExp(`(${escaped}\\n)([\\s\\S]*?)(?=${nextHeading})`)
          : new RegExp(`(${escaped}\\n)([\\s\\S]*)$`);
        return source.replace(pattern, "$1~~~~\n$2~~~~\n");
      },
      async (path) => {
        assert.throws(() => runLint(path), /Command failed/);
      },
    );
  }
});

test("template-lint accepts a closing fence longer than its opening fence", async () => {
  await withTempTemplate(
    (source) =>
      source.replace(
        /(## Style Family Template\n[\s\S]*?```text[^\n]*\n[\s\S]*?\n)```(?=\n)/,
        "$1````",
      ),
    async (path) => {
      assert.doesNotThrow(() => runLint(path));
    },
  );
});

test("template-lint ignores required sections hidden inside HTML comments", async () => {
  await withTempTemplate(
    (source) =>
      source.replace(
        /(## Style Family Template\n[\s\S]*?)(?=## Variant Axes)/,
        "<!--\n$1-->\n",
      ),
    async (path) => {
      assert.throws(() => runLint(path), /Command failed/);
    },
  );
});

test("template-lint rejects an unclosed required fence", async () => {
  await withTempTemplate(
    (source) => source.replace(/\n```\s*$/, "\n"),
    async (path) => {
      assert.throws(() => runLint(path), /Command failed/);
    },
  );
});

test("template-lint rejects required sections hidden inside raw HTML blocks", async () => {
  for (const tag of ["script", "pre", "style"]) {
    await withTempTemplate(
      (source) =>
        source.replace(
          /(## Style Family Template\n[\s\S]*?)(?=## Variant Axes)/,
          `<${tag}>\n$1</${tag}>\n`,
        ),
      async (path) => {
        assert.throws(() => runLint(path), /Command failed/);
      },
    );
  }
});

test("template-lint rejects an unclosed non-required fence", async () => {
  await withTempTemplate(
    (source) => `${source}\n~~~text\nunclosed trailing diagnostic block\n`,
    async (path) => {
      assert.throws(() => runLint(path), /Command failed/);
    },
  );
});

test("template-lint rejects an empty or incomplete conversion contract", async () => {
  for (const contract of ["{}", '{"task":"generate_app_icon_reference"}']) {
    await withTempTemplate(
      (source) =>
        source.replace(
          /(## Example Conversion Contract \(Adapt After Selection\)[\s\S]*?```json\n)[\s\S]*?(\n```)/,
          `$1${contract}$2`,
        ),
      async (path) => {
        assert.throws(() => runLint(path), /Command failed/);
      },
    );
  }
});

test("template-lint rejects non-string layer constraint entries", async () => {
  for (const field of ["geometry_constraints", "must_preserve", "must_not_add"]) {
    await withTempTemplate(
      (source) => source.replace(new RegExp(`("${field}"\\s*:\\s*)\\[[\\s\\S]*?\\]`), "$1[null]"),
      async (path) => {
        assert.throws(() => runLint(path), /Command failed/);
      },
    );
  }
});
