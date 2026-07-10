import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { scriptsDir } from "./helpers/deps.mjs";

const candidatesPath = join(scriptsDir, "polish_svg_candidates.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "svg-candidates-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

test("polish-svg-candidates ranks accepted geometry candidates", async () => {
  await withTempDir(async (root) => {
    const input = join(root, "rough.svg");
    const outDir = join(root, "candidates");
    const reportPath = join(root, "summary.json");
    await writeFile(
      input,
      '<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><path d="M 20 20 L 30 20 L 40 20 L 50 20 L 60 20 L 60 30 L 60 40 L 60 50 L 60 60 L 20 60 Z" fill="#fff"/></svg>\n',
      "utf8",
    );

    execFileSync("node", [
      candidatesPath,
      "--input",
      input,
      "--out-dir",
      outDir,
      "--report",
      reportPath,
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
    assert.equal(report.status, "accepted_candidates_ready_for_review");
    assert.equal(report.candidate_count, 4);
    assert.ok(report.accepted_count >= 1);
    assert.equal(report.recommended_candidate.decision, "accepted");
    assert.equal(existsSync(report.recommended_candidate.candidate_svg), true);
    assert.equal(existsSync(report.recommended_candidate.report), true);
  });
});

test("polish-svg-candidates reports no accepted candidates under strict guardrails", async () => {
  await withTempDir(async (root) => {
    const input = join(root, "rough.svg");
    const outDir = join(root, "candidates");
    const reportPath = join(root, "summary.json");
    await writeFile(
      input,
      '<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><path d="M 20 20 L 30 20 L 40 20 L 50 20 L 60 20 L 60 30 L 60 40 L 60 50 L 60 60 L 20 60 Z" fill="#fff"/></svg>\n',
      "utf8",
    );

    execFileSync("node", [
      candidatesPath,
      "--input",
      input,
      "--out-dir",
      outDir,
      "--report",
      reportPath,
      "--candidate",
      "8:geometric",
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
    assert.equal(report.status, "no_accepted_candidates");
    assert.equal(report.accepted_count, 0);
    assert.equal(report.rejected_count, 1);
    assert.equal(report.recommended_candidate, null);
  });
});
