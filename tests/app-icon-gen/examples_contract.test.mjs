import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import test from "node:test";
import { scriptsDir } from "./helpers/deps.mjs";

const skillDir = resolve(scriptsDir, "..");
const examplesDir = join(skillDir, "examples");
const authorPath = join(scriptsDir, "author_icon.mjs");
const verifyPath = join(scriptsDir, "verify_icon_package.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "icon-examples-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

test("golden examples keep the stable Icon Composer route executable", async (t) => {
  const specFiles = (await readdir(examplesDir)).filter((file) => file.endsWith("-spec.json")).sort();
  assert.ok(specFiles.length > 0, "expected at least one golden example spec");

  for (const specFile of specFiles) {
    await t.test(specFile, async () => {
      await withTempDir(async (root) => {
        const specPath = join(examplesDir, specFile);
        const out = join(root, basename(specFile, "-spec.json"));
        const spec = await readJson(specPath);

        assert.equal(spec.semantic_review?.route, "semantic-svg");
        assert.equal(spec.source_analysis?.route, "semantic-svg");
        assert.ok(spec.layers.some((layer) => layer.composer?.include === false), "expected preview background outside .icon assets");
        assert.equal(
          spec.layers.some((layer) => layer.composer?.format === "png"),
          false,
          "golden examples should not teach PNG fallback as the default",
        );

        execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
        execFileSync("node", [verifyPath, "--out", out]);

        let report = await readJson(join(out, "package-verification.json"));
        assert.equal(report.status, "ok");
        assert.equal(report.source_analysis_validation.status, "valid");
        assert.equal(report.outcome.pixel_status, "not_required");
        assert.equal(report.outcome.route_status, "technical_candidate");
        assert.equal(report.outcome.review_required, true);
        assert.deepEqual(report.svg_material_warnings, []);
        assert.deepEqual(report.png_layer_hygiene, []);
        assert.equal(report.checked_assets.length, 1);
        assert.ok(report.checked_assets[0].endsWith(".svg"), "Icon Composer example asset should be SVG");
        assert.equal(report.checked_assets.some((asset) => asset.includes("background")), false);
        assert.deepEqual(
          report.icon_composer_layer_decisions.map((decision) => decision.format),
          ["svg"],
        );

        await writeFile(
          join(out, "visual-review.json"),
          `${JSON.stringify(
            {
              decision: "accepted",
              reviewer: "main-agent-visual-review",
              evidence: [report.preview_png, report.checked_assets[0]],
              notes: "Golden example preview, app canvas, and isolated SVG asset inspected",
            },
            null,
            2,
          )}\n`,
          "utf8",
        );
        execFileSync("node", [verifyPath, "--out", out]);
        report = await readJson(join(out, "package-verification.json"));
        assert.equal(report.outcome.review_required, false);

        const generatedPng = join(out, report.preview_svg.replace(/\.svg$/, ".png"));
        execFileSync("node", [verifyPath, "--out", out, "--reference", generatedPng]);
        report = await readJson(join(out, "package-verification.json"));
        assert.equal(report.outcome.local_gate_status, "ok");
        assert.equal(report.reference_comparison.mean_absolute_rgb_delta, 0);
      });
    });
  }
});
