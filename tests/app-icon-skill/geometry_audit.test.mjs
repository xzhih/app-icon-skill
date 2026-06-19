import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { scriptsDir } from "./helpers/deps.mjs";

const auditPath = join(scriptsDir, "geometry_audit.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "geometry-audit-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

test("geometry-audit flags line-heavy stair-step paths", async () => {
  await withTempDir(async (root) => {
    const input = join(root, "rough.svg");
    const reportPath = join(root, "report.json");
    await writeFile(
      input,
      '<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><path d="M 20 20 L 21 20 L 22 20 L 40 20 L 60 20 L 60 21 L 60 22 L 60 40 L 60 60 L 40 60 L 20 60 Z" fill="#fff"/></svg>\n',
      "utf8",
    );

    execFileSync("node", [
      auditPath,
      "--input",
      input,
      "--report",
      reportPath,
      "--micro-segment-threshold",
      "2",
      "--high-line-ratio",
      "0.7",
      "--max-command-count",
      "8",
    ]);

    const report = await readJson(reportPath);
    const warningCodes = report.warnings.map((warning) => warning.code);
    assert.equal(report.status, "review_recommended");
    assert.ok(warningCodes.includes("high_line_command_ratio"));
    assert.ok(warningCodes.includes("excessive_path_commands"));
    assert.ok(warningCodes.includes("micro_segments_present"));
    assert.ok(report.recommended_methods.includes("polish-svg-geometry"));
  });
});

test("geometry-audit accepts a simple curved path", async () => {
  await withTempDir(async (root) => {
    const input = join(root, "curved.svg");
    const reportPath = join(root, "report.json");
    await writeFile(
      input,
      '<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><path d="M 64 20 C 88 20 108 40 108 64 C 108 88 88 108 64 108 C 40 108 20 88 20 64 C 20 40 40 20 64 20 Z" fill="#fff"/></svg>\n',
      "utf8",
    );

    execFileSync("node", [auditPath, "--input", input, "--report", reportPath]);

    const report = await readJson(reportPath);
    assert.equal(report.status, "ok");
    assert.equal(report.path_count, 1);
    assert.deepEqual(report.warnings, []);
  });
});

test("geometry-audit reports possible same-fill fragmented contours", async () => {
  await withTempDir(async (root) => {
    const input = join(root, "fragments.svg");
    const reportPath = join(root, "report.json");
    await writeFile(
      input,
      '<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><path d="M 20 20 L 60 20 L 60 60 L 20 60 Z" fill="#fff"/><path d="M 60 20 L 100 20 L 100 60 L 60 60 Z" fill="#fff"/></svg>\n',
      "utf8",
    );

    execFileSync("node", [auditPath, "--input", input, "--report", reportPath]);

    const report = await readJson(reportPath);
    const warning = report.warnings.find((item) => item.code === "possible_fragmented_contour");
    assert.ok(warning);
    assert.equal(warning.pairs[0].bbox_gap_px, 0);
  });
});
