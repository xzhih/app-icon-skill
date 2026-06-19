import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { scriptsDir } from "./helpers/deps.mjs";

const summarizePath = join(scriptsDir, "summarize_icon_run.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "icon-summary-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function writePackage(root, name, report) {
  const out = join(root, name, name);
  await mkdir(out, { recursive: true });
  await writeFile(
    join(out, "style-report.json"),
    `${JSON.stringify(
      {
        name,
        icon_composer_asset_format: report.outcome.asset_format,
        semantic_review: report.semantic_review,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  await writeFile(join(out, "package-verification.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return out;
}

test("summarize-icon-run aggregates verification outcome and route state", async () => {
  await withTempDir(async (root) => {
    await writePackage(root, "Alpha", {
      status: "ok",
      semantic_review: { status: "exact-enough", identity_risk: "low", route: "semantic-svg" },
      source_analysis: {
        identity_risk: "low",
        route: "semantic-svg",
        must_preserve: ["simple alpha mark"],
        must_not_add: ["extra bars"],
        acceptance_checks: ["mark keeps original letterform"],
        components: [{ id: "mark", layer: "mark", format: "svg" }],
      },
      outcome: {
        pixel_status: "ok",
        local_gate_status: "ok",
        route_status: "complete_candidate",
        completion_status: "complete_candidate",
        recommended_action: "inspect_named_outputs_and_icon_composer_assets",
        review_required: false,
        asset_format: "svg",
      },
      reference_comparison: {
        mean_absolute_rgb_delta: 0,
        max_mean_delta: 9.99,
        local_sample_gate: { status: "ok" },
      },
      warnings: [],
      failures: [],
    });
    await writePackage(root, "Beta", {
      status: "failed",
      semantic_review: { status: "visually-close", identity_risk: "high", route: "semantic-svg-approximation" },
      outcome: {
        pixel_status: "failed_mean_delta",
        local_gate_status: "failed",
        route_status: "needs_repair_or_route_escalation",
        completion_status: "needs_repair",
        recommended_action: "repair_geometry_placement_or_identity_shape_before_rechecking",
        review_required: true,
        asset_format: "svg",
      },
      reference_comparison: {
        mean_absolute_rgb_delta: 42,
        max_mean_delta: 9.99,
        local_sample_gate: { status: "failed" },
      },
      warnings: [],
      failures: ["reference mean delta 42 exceeds target 9.99"],
    });
    await writePackage(root, "Gamma", {
      status: "ok",
      semantic_review: { status: "exact-enough", identity_risk: "medium", route: "semantic-svg" },
      source_analysis: {
        identity_risk: "medium",
        route: "semantic-svg",
        must_preserve: ["distinctive gamma letterform"],
        must_not_add: ["generic substitute glyph"],
        acceptance_checks: ["glyph silhouette matches reference"],
        components: [{ id: "mark", layer: "mark", format: "svg" }],
      },
      visual_review: {
        decision: "rejected",
        reviewer: "model_visual_review",
        failures: ["wrong_letterform"],
      },
      outcome: {
        pixel_status: "ok",
        local_gate_status: "ok",
        route_status: "visual_review_rejected",
        completion_status: "needs_repair",
        recommended_action: "repair_redraw_or_request_source_vector_before_rechecking",
        review_required: true,
        asset_format: "svg",
      },
      reference_comparison: {
        mean_absolute_rgb_delta: 0,
        max_mean_delta: 9.99,
        local_sample_gate: { status: "ok" },
      },
      warnings: [],
      failures: [],
    });
    const deltaOut = await writePackage(root, "Delta", {
      status: "ok",
      semantic_review: { status: "exact-enough", identity_risk: "low", route: "semantic-svg" },
      visual_review: {
        decision: "accepted",
        reviewer: "older_verification_report",
        notes: "stale accepted review embedded before sidecar was changed",
      },
      source_analysis: {
        identity_risk: "low",
        route: "semantic-svg",
        must_preserve: ["delta symbol"],
        must_not_add: ["wrong symbol"],
        acceptance_checks: ["delta remains recognizable"],
        components: [{ id: "mark", layer: "mark", format: "svg" }],
      },
      outcome: {
        pixel_status: "ok",
        local_gate_status: "ok",
        route_status: "complete_candidate",
        completion_status: "complete_candidate",
        recommended_action: "inspect_named_outputs_and_icon_composer_assets",
        review_required: false,
        asset_format: "svg",
      },
      reference_comparison: {
        mean_absolute_rgb_delta: 0,
        max_mean_delta: 9.99,
        local_sample_gate: { status: "ok" },
      },
      warnings: [],
      failures: [],
    });
    await writeFile(
      join(deltaOut, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "redesign-needed",
          reviewer: "independent_visual_review",
          failures: ["looks like a different mark after package verification was written"],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    const output = execFileSync("node", [summarizePath, "--root", root], { encoding: "utf8" });
    const summary = JSON.parse(output);
    assert.equal(summary.total, 4);
    assert.deepEqual(summary.counts.status, { ok: 3, failed: 1 });
    assert.deepEqual(summary.counts.completion_status, { complete_candidate: 1, needs_repair: 3 });
    assert.deepEqual(summary.counts.route_status, { complete_candidate: 1, needs_repair_or_route_escalation: 1, visual_review_rejected: 2 });
    assert.deepEqual(summary.counts.visual_decision, { not_recorded: 2, rejected: 1, "redesign-needed": 1 });
    assert.deepEqual(summary.counts.source_contract, { present: 3, missing: 1 });
    assert.equal(summary.rows.find((row) => row.name === "Beta").review_required, true);
    assert.equal(summary.rows.find((row) => row.name === "Gamma").visual_decision, "rejected");
    assert.equal(summary.rows.find((row) => row.name === "Gamma").source_contract, "present");
    assert.equal(summary.rows.find((row) => row.name === "Delta").visual_decision_source, "sidecar");
    assert.equal(summary.rows.find((row) => row.name === "Delta").visual_decision, "redesign-needed");
    assert.equal(summary.rows.find((row) => row.name === "Delta").completion_status, "needs_repair");
  });
});

test("summarize-icon-run flags PNG-dominant review-required batches", async () => {
  await withTempDir(async (root) => {
    for (const name of ["Alpha", "Beta", "Gamma"]) {
      await writePackage(root, name, {
        status: "ok",
        semantic_review: { status: "png-fallback-recommended", identity_risk: "medium", route: "png-fallback" },
        source_analysis: {
          identity_risk: "medium",
          route: "png-fallback",
          must_preserve: ["reference identity"],
          must_not_add: ["dirty matte"],
          acceptance_checks: ["inspect isolated PNG"],
          components: [{ id: "mark", layer: "mark", format: "png" }],
        },
        outcome: {
          pixel_status: "ok",
          local_gate_status: "ok",
          route_status: "png_fallback_selected",
          completion_status: "review_required",
          recommended_action: "inspect_png_fallback_hygiene_and_get_human_or_independent_visual_acceptance",
          review_required: true,
          asset_format: "png",
        },
        reference_comparison: {
          mean_absolute_rgb_delta: 1,
          max_mean_delta: 9.99,
          local_sample_gate: { status: "ok" },
        },
        warnings: [],
        failures: [],
      });
    }

    const output = execFileSync("node", [summarizePath, "--root", root], { encoding: "utf8" });
    const summary = JSON.parse(output);
    assert.deepEqual(summary.counts.status, { ok: 3 });
    assert.deepEqual(summary.counts.completion_status, { review_required: 3 });
    assert.deepEqual(
      summary.run_red_flags.map((flag) => flag.code),
      ["png_fallback_dominates_run", "png_assets_dominate_run", "pixel_ok_but_review_required"],
    );
    assert.match(summary.run_red_flags[0].message, /clean authored/);
    assert.match(summary.run_red_flags[0].recommended_action, /dirty source-cut/);
    assert.match(summary.run_red_flags[1].message, /clean authored layers/);
  });
});
