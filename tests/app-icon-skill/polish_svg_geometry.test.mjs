import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { scriptsDir } from "./helpers/deps.mjs";

const polishPath = join(scriptsDir, "polish_svg_geometry.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "svg-polish-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function fixtureSvg() {
  return '<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><path d="M 20 20 L 30 20 L 40 20 L 50 20 L 60 20 L 60 30 L 60 40 L 60 50 L 60 60 L 20 60 Z" fill="#fff" fill-rule="evenodd"/></svg>\n';
}

test("polish-svg-geometry accepts a candidate only when drift limits allow it", async () => {
  await withTempDir(async (root) => {
    const input = join(root, "input.svg");
    const out = join(root, "out.svg");
    const reportPath = join(root, "report.json");
    await writeFile(input, fixtureSvg(), "utf8");

    execFileSync("node", [
      polishPath,
      "--input",
      input,
      "--out",
      out,
      "--report",
      reportPath,
      "--tolerance",
      "0.1",
      "--smooth",
      "none",
      "--max-mean-delta",
      "10",
      "--max-alpha-mean-delta",
      "10",
      "--max-bbox-drift",
      "8",
      "--max-centroid-drift",
      "4",
      "--max-visible-pct-delta",
      "0.25",
    ]);

    const report = await readJson(reportPath);
    const output = await readFile(out, "utf8");
    assert.equal(report.decision, "accepted");
    assert.equal(report.path_count, 1);
    assert.equal(report.reasons.length, 0);
    assert.notEqual(output, fixtureSvg());
    assert.equal(report.comparison_to_original.mean_rgb_delta > 0, true);
  });
});

test("polish-svg-geometry rejects destructive candidates and keeps the original SVG", async () => {
  await withTempDir(async (root) => {
    const input = join(root, "input.svg");
    const out = join(root, "out.svg");
    const reportPath = join(root, "report.json");
    const candidateOut = join(root, "candidate.svg");
    await writeFile(input, fixtureSvg(), "utf8");

    execFileSync("node", [
      polishPath,
      "--input",
      input,
      "--out",
      out,
      "--candidate-out",
      candidateOut,
      "--report",
      reportPath,
      "--tolerance",
      "8",
      "--smooth",
      "geometric",
      "--max-mean-delta",
      "0.01",
      "--max-alpha-mean-delta",
      "0.01",
      "--max-bbox-drift",
      "0",
      "--max-centroid-drift",
      "0",
      "--max-visible-pct-delta",
      "0",
    ]);

    const report = await readJson(reportPath);
    const output = await readFile(out, "utf8");
    const candidate = await readFile(candidateOut, "utf8");
    assert.equal(report.decision, "rejected_kept_original");
    assert.ok(report.reasons.includes("candidate_mean_delta_exceeds_limit"));
    assert.equal(output, fixtureSvg());
    assert.notEqual(candidate, fixtureSvg());
  });
});
