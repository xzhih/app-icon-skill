import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, link, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { PNG, scriptsDir } from "./helpers/deps.mjs";

const authorPath = join(scriptsDir, "author_icon.mjs");
const verifyPath = join(scriptsDir, "verify_icon_package.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "icon-verify-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function sampleSpec() {
  return {
    name: "Verify Sample",
    target_platforms: ["iOS"],
    deliverable_type: "icon-composer-package",
    source_reference: "local test fixture",
    brief: "verification fixture",
    semantic_review: {
      status: "exact-enough",
      identity_risk: "low",
      basis: "test fixture has no external brand identity",
      route: "semantic-svg",
      notes: "verification fixture",
    },
    fill: "automatic",
    layers: [
      {
        name: "background",
        svg: '<rect width="1024" height="1024" fill="#F7F7F4"/>',
        composer: { include: false },
      },
      {
        name: "mark",
        svg:
          '<path d="M270 698 C344 515 475 332 672 220 C718 194 774 238 750 286 C688 414 562 603 390 790 C346 837 241 768 270 698 Z" fill="#222222"/>',
        composer: { format: "svg", reason: "simple editable vector mark" },
      },
      {
        name: "label",
        svg: '<text x="328" y="822" fill="#333" font-family="Arial, sans-serif" font-size="128" font-weight="700">OK</text>',
        composer: { format: "png", reason: "text rendering must be preserved" },
        text_rendering: {
          font_family: "Arial",
          render_method: "@resvg/resvg-js renders SVG text to transparent PNG",
        },
      },
    ],
  };
}

function sampleSourceAnalysis() {
  return {
    fidelity_target: "identity-reproduction",
    identity_risk: "medium",
    route: "semantic-svg",
    must_preserve: ["test mark remains visually recognizable"],
    must_not_add: ["do not replace test mark with unrelated geometry"],
    components: [
      { id: "mark", layer: "mark", format: "svg", spec_constraints: ["editable vector mark"] },
      { id: "label", layer: "label", format: "png", spec_constraints: ["font rendering preserved"] },
    ],
    acceptance_checks: ["mark silhouette remains recognizable"],
  };
}

function samplePngFallbackEvidence(overrides = {}) {
  return {
    category: "dense-brand-geometry",
    svg_route: "attempted-and-failed",
    evidence: "test fixture represents a dense identity mark that must remain pixel-faithful",
    cleanliness_check: "isolated PNG fallback was inspected on transparent and neutral backgrounds",
    ...overrides,
  };
}

test("verify-icon-package accepts a generated package and writes optional same-size reference evidence", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.deepEqual(report.target_platforms, ["iOS"]);
    assert.equal(report.deliverable_type, "icon-composer-package");
    assert.deepEqual(report.semantic_review, sampleSpec().semantic_review);
    assert.equal(report.outcome.pixel_status, "ok");
    assert.equal(report.outcome.local_gate_status, "ok");
    assert.equal(report.outcome.semantic_status, "exact-enough");
    assert.equal(report.outcome.route_status, "technical_candidate");
    assert.equal(report.outcome.review_required, true);
    assert.equal("completion_status" in report.outcome, false);
    assert.equal("platform_status" in report.outcome, false);
    assert.equal("platform_review_required" in report.outcome, false);
    assert.equal(report.preview_png.width, 1024);
    assert.equal(report.preview_png.height, 1024);
    assert.equal(report.reference_comparison.mean_absolute_rgb_delta, 0);
    assert.equal(report.reference_comparison.max_mean_delta, 9.99);
    assert.equal(report.reference_comparison.diagnostics.diagnostic_only, true);
    assert.equal(report.reference_comparison.diagnostics.not_a_gate, true);
    assert.equal(report.reference_comparison.diagnostics.pixel_delta.p95_mean_rgb_delta, 0);
    assert.equal(report.reference_comparison.diagnostics.pixel_delta.pct_pixels_mean_rgb_gt_10, 0);
    assert.equal(report.reference_comparison.diagnostics.alpha_delta.max_alpha_delta, 0);
    assert.equal(report.reference_comparison.diagnostics.tile_heatmap.top_tiles_by_mean.length, 8);
    assert.equal(report.reference_comparison.local_samples.schema_version, 1);
    assert.equal(report.reference_comparison.local_samples.method, "grid_window");
    assert.equal(report.reference_comparison.local_samples.diagnostic_only, true);
    assert.equal(report.reference_comparison.local_samples.not_a_gate, true);
    assert.equal(report.reference_comparison.local_samples.summary.sample_count, 9);
    assert.equal(report.reference_comparison.local_samples.summary.max_mean_rgb_delta, 0);
    assert.equal(report.reference_comparison.local_samples.points.find((point) => point.id === "center").delta.mean_rgb, 0);
    assert.equal(report.reference_comparison.local_sample_gate.status, "ok");
    assert.equal(report.reference_comparison.local_sample_gate.severe_samples.length, 0);
    assert.equal(report.png_layer_hygiene.length, 1);
    assert.equal(report.png_layer_hygiene[0].layer, "label");
    assert.equal(report.png_layer_hygiene[0].edge_visible_pixels, 0);
    assert.equal(report.png_layer_hygiene[0].touches_canvas_edge, false);

    const diff = await readFile(join(out, "reference-diff.png"));
    assert.equal(diff.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    const overlay = await readFile(join(out, "reference-overlay.png"));
    assert.equal(overlay.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    const sideBySide = PNG.sync.read(await readFile(join(out, "reference-side-by-side.png")));
    assert.equal(sideBySide.width, 2144);
    assert.equal(sideBySide.height, 1024);
    assert.equal(report.reference_comparison.side_by_side_png, "reference-side-by-side.png");
  });
});

test("verify-icon-package accepts a non-Apple 512px generic icon without Apple completion gates", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.canvas = 512;
    spec.target_platforms = ["Android", "Windows", "Web"];
    delete spec.deliverable_type;
    spec.layers[0].svg = '<rect width="512" height="512" fill="#F7F7F4"/>';
    const specPath = join(root, "generic-spec.json");
    const out = join(root, "GenericSample");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    execFileSync("node", [verifyPath, "--out", out]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.deepEqual(report.canvas, { width: 512, height: 512 });
    assert.equal(report.apple_adapter, null);
    assert.equal("completion_status" in report.outcome, false);
    assert.equal("platform_status" in report.outcome, false);
    assert.match(await readFile(join(out, report.preview_svg), "utf8"), /rx="112"/);
  });
});

test("verify-icon-package keeps non-Apple labels while validating an Apple adapter", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.target_platforms = ["iOS", "Android"];
    const specPath = join(root, "mixed-platform-spec.json");
    const out = join(root, "MixedPlatformSample");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    execFileSync("node", [verifyPath, "--out", out]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.deepEqual(report.target_platforms, ["iOS", "Android"]);
    assert.deepEqual(report.apple_adapter.exports.platforms, ["iOS"]);
  });
});

test("verify-icon-package requires review after a rejected generic visual review", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.target_platforms = ["Android"];
    spec.deliverable_type = "source-package";
    const specPath = join(root, "generic-review-spec.json");
    const out = join(root, "GenericReviewSample");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await writeFile(join(out, "visual-review.json"), `${JSON.stringify({ decision: "rejected", reviewer: "human" })}\n`, "utf8");
    execFileSync("node", [verifyPath, "--out", out]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.outcome.route_status, "visual_review_rejected");
    assert.equal(report.outcome.review_required, true);
  });
});

test("verify-icon-package rejects a generated-files manifest that claims an unowned leaf", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reportPath = join(out, "style-report.json");
    const userFile = join(out, "user-owned.txt");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await writeFile(userFile, "keep me\n", "utf8");

    const report = await readJson(reportPath);
    report.generated_files.push("user-owned.txt");
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

    assert.throws(() => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }), /Command failed/);
    assert.equal(await readFile(userFile, "utf8"), "keep me\n");
    const verification = await readJson(join(out, "package-verification.json"));
    assert.equal(verification.status, "failed");
    assert.equal(verification.generated_files_manifest_validation.status, "invalid");
  });
});

test("verify-icon-package reads delivery layout reports and keeps evidence under tmp/reports", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "verify-delivery");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out]);
    await copyFile(join(out, "verify-delivery.preview.png"), reference);
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "tmp", "reports", "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.preview_svg, "verify-delivery.preview.svg");
    assert.equal(report.icon_composer_bundle, "VerifySample.icon");
    assert.equal(report.reference_comparison.mean_absolute_rgb_delta, 0);
    assert.equal(report.reference_comparison.diff_png, "tmp/reports/reference-diff.png");
    assert.equal(report.reference_comparison.overlay_png, "tmp/reports/reference-overlay.png");
    assert.equal(report.reference_comparison.side_by_side_png, "tmp/reports/reference-side-by-side.png");

    await assert.rejects(readFile(join(out, "package-verification.json")), /ENOENT/);
    await assert.rejects(readFile(join(out, "reference-diff.png")), /ENOENT/);

    const diff = await readFile(join(out, "tmp", "reports", "reference-diff.png"));
    assert.equal(diff.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    const sideBySide = PNG.sync.read(await readFile(join(out, "tmp", "reports", "reference-side-by-side.png")));
    assert.equal(sideBySide.width, 2144);
    assert.equal(sideBySide.height, 1024);
  });
});

test("verify-icon-package keeps an original semantic package in review until visual evidence is recorded", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    execFileSync("node", [verifyPath, "--out", out]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.reference_comparison, null);
    assert.equal(report.outcome.pixel_status, "not_required");
    assert.equal(report.outcome.local_gate_status, "not_checked");
    assert.equal(report.outcome.route_status, "technical_candidate");
    assert.equal(report.outcome.review_required, true);
  });
});

test("verify-icon-package completes a low-risk original after recorded visual review", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const visualReviewPath = join(out, "visual-review.json");
    const visualReview = {
      decision: "accepted",
      reviewer: "main-agent-visual-review",
      evidence: ["VerifySample.preview.png", "VerifySample.icon/Assets"],
    };
    await writeFile(visualReviewPath, `${JSON.stringify(visualReview, null, 2)}\n`, "utf8");

    execFileSync("node", [verifyPath, "--out", out]);
    let report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.outcome.route_status, "technical_candidate");

    visualReview.notes = "Inspected the rounded preview, unrounded app canvas, and isolated source assets at small and full size";
    await writeFile(visualReviewPath, `${JSON.stringify(visualReview, null, 2)}\n`, "utf8");

    execFileSync("node", [verifyPath, "--out", out]);
    report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.outcome.route_status, "complete_candidate");
    assert.equal(report.outcome.review_required, false);
  });
});

test("verify-icon-package treats source-package as a generic icon", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.deliverable_type = "source-package";
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    execFileSync("node", [verifyPath, "--out", out]);
    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.apple_adapter, null);
    assert.equal("completion_status" in report.outcome, false);
    assert.equal("platform_status" in report.outcome, false);
  });
});

test("verify-icon-package requires every rendered-review rendition to be inspected", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.deliverable_type = "rendered-review-assets";
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const renditionNames = ["Default", "Dark", "TintedLight", "TintedDark", "ClearLight", "ClearDark"];
    const renderedFiles = renditionNames.map((name) => `apple/iOS/${name}.png`);
    await mkdir(join(out, "apple", "iOS"), { recursive: true });
    for (const file of renderedFiles) {
      await copyFile(join(out, "VerifySample.preview.png"), join(out, file));
    }
    const stylePath = join(out, "style-report.json");
    const styleReport = await readJson(stylePath);
    styleReport.apple_exports = {
      status: "generated",
      scale: 1,
      platforms: ["iOS"],
      profiles: [{ platform: "iOS", width: 1024, height: 1024, renditions: renditionNames }],
      files: renderedFiles,
    };
    styleReport.generated_files.push(...renderedFiles);
    styleReport.generated_directories.push("apple/iOS", "apple");
    await writeFile(stylePath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");

    const visualReviewPath = join(out, "visual-review.json");
    const visualReview = {
      decision: "accepted",
      reviewer: "main-agent-visual-review",
      evidence: ["VerifySample.preview.png", "apple/iOS/Default.png"],
      notes: "Inspected source assets and only the Default platform rendition so far",
      platforms_inspected: ["iOS"],
    };

    execFileSync("node", [verifyPath, "--out", out]);
    let report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.outcome.route_status, "technical_candidate");

    await writeFile(visualReviewPath, `${JSON.stringify(visualReview, null, 2)}\n`, "utf8");

    execFileSync("node", [verifyPath, "--out", out]);
    report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.outcome.route_status, "complete_candidate");

    visualReview.renders_inspected = renderedFiles;
    visualReview.evidence = renderedFiles;
    visualReview.notes = "Inspected every iOS appearance rendition at full size and small size";
    await writeFile(visualReviewPath, `${JSON.stringify(visualReview, null, 2)}\n`, "utf8");
    execFileSync("node", [verifyPath, "--out", out]);
    report = await readJson(join(out, "package-verification.json"));
  });
});

test("verify-icon-package rejects an incomplete Apple rendition matrix", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    await mkdir(join(out, "apple", "iOS"), { recursive: true });
    await copyFile(join(out, "VerifySample.preview.png"), join(out, "apple", "iOS", "Default.png"));
    const stylePath = join(out, "style-report.json");
    const styleReport = await readJson(stylePath);
    styleReport.apple_exports = {
      status: "generated",
      scale: 1,
      platforms: ["iOS"],
      profiles: [{ platform: "iOS", width: 1024, height: 1024, renditions: ["Default"] }],
      files: ["apple/iOS/Default.png"],
    };
    await writeFile(stylePath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }),
      /Apple export validation/,
    );
    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    assert.equal(report.apple_exports_validation.status, "invalid");
  });
});

test("verify-icon-package rejects tampered platform boundaries in a skipped export report", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const stylePath = join(out, "style-report.json");
    const styleReport = await readJson(stylePath);
    styleReport.target_platforms = ["Android", "Android"];
    styleReport.deliverable_type = "store-ready-assets";
    styleReport.apple_exports.profiles = [
      {
        platform: "watchOS",
        width: 1024,
        height: 1024,
        renditions: ["Default", "Dark", "TintedLight", "TintedDark", "ClearLight", "ClearDark"],
      },
    ];
    await writeFile(stylePath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }),
      /Apple export validation/,
    );
    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    assert.equal(report.apple_exports_validation.status, "invalid");
    assert.ok(report.failures.some((failure) => failure.includes("target_platforms")));
    assert.ok(report.failures.some((failure) => failure.includes("deliverable_type")));
    assert.ok(report.failures.some((failure) => failure.includes("profiles")));
  });
});

test("verify-icon-package rejects a missing Apple export report", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const stylePath = join(out, "style-report.json");
    const styleReport = await readJson(stylePath);
    delete styleReport.apple_exports;
    await writeFile(stylePath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");
    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "accepted",
          reviewer: "main-agent-visual-review",
          evidence: ["VerifySample.preview.png", "VerifySample.icon/Assets"],
          notes: "A visual pass cannot replace a missing Apple export status report",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    assert.throws(
      () => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }),
      /Apple export validation/,
    );
    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    assert.equal(report.apple_exports_validation.status, "invalid");
  });
});

test("verify-icon-package reports numeric pass with semantic approximation as review-required", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "visually-close",
      identity_risk: "medium",
      basis: "bitmap-only brand-like fixture would need semantic review",
      route: "semantic-svg-approximation",
      notes: "test approximation",
    };
    spec.source_analysis = sampleSourceAnalysis();
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.outcome.pixel_status, "ok");
    assert.equal(report.outcome.route_status, "numeric_pass_with_identity_approximation");
    assert.equal(report.outcome.review_required, true);
    assert.equal(report.outcome.recommended_action, "inspect_semantic_fidelity_or_record_accepted_approximation");
  });
});

test("verify-icon-package treats base-named foreground SVG style material as review-required", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.layers = spec.layers.slice(0, 2);
    spec.layers[1].name = "base mark";
    spec.layers[1].svg =
      '<path d="M270 698 C344 515 475 332 672 220 C718 194 774 238 750 286 C688 414 562 603 390 790 C346 837 241 768 270 698 Z" style="fill:#222222; stroke:#ffffff; stroke-width:12; opacity:0.55"/>';
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.svg_material_warnings.length, 1);
    assert.equal(report.svg_material_warnings[0].asset, "VerifySample.icon/Assets/01-base-mark.svg");
    assert.ok(report.svg_material_warnings[0].indicators.includes("stroke_attribute"));
    assert.ok(report.svg_material_warnings[0].indicators.includes("opacity_attribute"));
    assert.equal(report.outcome.pixel_status, "ok");
    assert.equal(report.outcome.route_status, "technical_candidate");
    assert.equal(report.outcome.review_required, true);
  });
});

test("verify-icon-package routes imported SVG material effects to review", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.layers[1].svg = {
      defs:
        '<linearGradient id="edge-highlight" x1="270" y1="220" x2="750" y2="790" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#BFC0BE"/></linearGradient>',
      content:
        '<path d="M270 698 C344 515 475 332 672 220 C718 194 774 238 750 286 C688 414 562 603 390 790 C346 837 241 768 270 698 Z" fill="url(#edge-highlight)"/><path d="M330 690 C410 520 510 370 690 250" fill="none" stroke="#FFFFFF" stroke-width="12" opacity="0.55"/>',
    };
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.svg_material_warnings.length, 1);
    assert.equal(report.svg_material_warnings[0].asset, "VerifySample.icon/Assets/01-mark.svg");
    assert.ok(report.svg_material_warnings[0].indicators.includes("stroke_attribute"));
    assert.ok(report.svg_material_warnings[0].indicators.includes("fill_none_stroke"));
    assert.ok(report.svg_material_warnings[0].indicators.includes("opacity_attribute"));
    assert.ok(report.svg_material_warnings[0].indicators.includes("gradient_material_risk"));
    assert.ok(report.svg_material_warnings[0].indicators.includes("material_named_id_or_class"));
    assert.equal(report.warnings.length > 0, true);
    assert.equal(report.outcome.pixel_status, "ok");
    assert.equal(report.outcome.route_status, "technical_candidate");
    assert.equal(report.outcome.review_required, true);
  });
});

test("verify-icon-package requires source analysis for identity-sensitive existing packages", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const stylePath = join(out, "style-report.json");
    const styleReport = await readJson(stylePath);
    styleReport.semantic_review = {
      status: "visually-close",
      identity_risk: "medium",
      basis: "existing package claims identity-sensitive approximation without source analysis",
      route: "semantic-svg-approximation",
    };
    delete styleReport.source_analysis;
    await writeFile(stylePath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");
    await copyFile(join(out, "VerifySample.preview.png"), reference);

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.outcome.pixel_status, "ok");
    assert.equal(report.outcome.route_status, "source_analysis_missing");
    assert.equal(report.outcome.review_required, true);
    assert.equal(report.outcome.recommended_action, "add_source_analysis_contract_before_repair_or_acceptance");
  });
});

test("verify-icon-package rejects invalid source analysis on identity-sensitive existing packages", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const stylePath = join(out, "style-report.json");
    const styleReport = await readJson(stylePath);
    styleReport.semantic_review = {
      status: "visually-close",
      identity_risk: "medium",
      basis: "existing package contains an invalid source contract",
      route: "semantic-svg-approximation",
    };
    styleReport.source_analysis = {
      must_preserve: ["mark remains recognizable"],
      must_not_add: ["generic substitute"],
      acceptance_checks: ["mark still matches source"],
      components: [{ id: "mark", layer: "mark", format: "svg" }]
    };
    await writeFile(stylePath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");
    await copyFile(join(out, "VerifySample.preview.png"), reference);

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.source_analysis_validation.status, "invalid");
    assert.ok(report.source_analysis_validation.problems.some((problem) => problem.includes('included layer "label"')));
    assert.equal(report.outcome.route_status, "source_analysis_invalid");
    assert.equal(report.outcome.review_required, true);
  });
});

test("verify-icon-package flags unapproved public web source vectors in source analysis", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const stylePath = join(out, "style-report.json");
    const styleReport = await readJson(stylePath);
    styleReport.semantic_review = {
      status: "visually-close",
      identity_risk: "medium",
      basis: "existing package used an unapproved web vector",
      route: "semantic-svg-approximation",
    };
    styleReport.source_analysis = sampleSourceAnalysis();
    styleReport.source_analysis.components[0].source_vector = "https://example.com/public-brand.svg";
    styleReport.source_analysis.components[0].source_provenance = "public-web";
    styleReport.source_analysis.components[0].alignment_basis = "fitted to reference bbox and center";
    await writeFile(stylePath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");
    await copyFile(join(out, "VerifySample.preview.png"), reference);

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.outcome.route_status, "source_analysis_invalid");
    assert.ok(report.source_analysis_validation.problems.some((problem) => problem.includes("source_provenance")));
  });
});

test("verify-icon-package keeps accepted approximation review-required without explicit acceptance evidence", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "accepted-approximation",
      identity_risk: "medium",
      basis: "agent believes the editable semantic icon is acceptable, but no explicit acceptance evidence is present",
      route: "accepted-approximation",
      notes: "strict pixel target is intentionally deferred for this fixture",
    };
    spec.source_analysis = sampleSourceAnalysis();
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const referencePng = PNG.sync.read(await readFile(join(out, "VerifySample.preview.png")));
    for (let offset = 0; offset < referencePng.data.length; offset += 4) {
      referencePng.data[offset] = Math.max(0, referencePng.data[offset] - 18);
      referencePng.data[offset + 1] = Math.max(0, referencePng.data[offset + 1] - 18);
      referencePng.data[offset + 2] = Math.max(0, referencePng.data[offset + 2] - 18);
    }
    await writeFile(reference, PNG.sync.write(referencePng));

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.reference_comparison.mean_absolute_rgb_delta > 9.99, true);
    assert.equal(report.outcome.pixel_status, "accepted_mean_delta");
    assert.equal(report.outcome.route_status, "accepted_approximation");
    assert.equal(report.outcome.review_required, true);
    assert.equal(report.failures.length, 0);
    assert.equal(report.outcome.recommended_action, "record_explicit_acceptance_evidence_before_completion");
  });
});

test("verify-icon-package requires a recorded user visual review for an accepted approximation", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "accepted-approximation",
      identity_risk: "medium",
      basis: "visual review accepted the editable semantic icon over a lower-delta raster fallback",
      route: "accepted-approximation",
      notes: "strict pixel target is intentionally deferred for this fixture",
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.acceptance = {
      accepted_by: "user",
      evidence: "user explicitly accepted the semantic approximation for this task boundary",
      scope: "stop strict pixel repair and preserve the editable semantic candidate",
    };
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const referencePng = PNG.sync.read(await readFile(join(out, "VerifySample.preview.png")));
    for (let offset = 0; offset < referencePng.data.length; offset += 4) {
      referencePng.data[offset] = Math.max(0, referencePng.data[offset] - 18);
      referencePng.data[offset + 1] = Math.max(0, referencePng.data[offset + 1] - 18);
      referencePng.data[offset + 2] = Math.max(0, referencePng.data[offset + 2] - 18);
    }
    await writeFile(reference, PNG.sync.write(referencePng));

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    let report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.deepEqual(report.acceptance, spec.acceptance);
    assert.equal(report.reference_comparison.mean_absolute_rgb_delta > 9.99, true);
    assert.equal(report.outcome.pixel_status, "accepted_mean_delta");
    assert.equal(report.outcome.route_status, "accepted_approximation");
    assert.equal(report.outcome.review_required, true);
    assert.equal(report.outcome.recommended_action, "record_human_or_independent_visual_acceptance_before_completion");

    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "accepted-approximation",
          reviewer: "user",
          evidence: ["reference-side-by-side.png", "reference-overlay.png", "reference-diff.png"],
          notes: "User accepted the whole-icon semantic approximation and its editable source-layer tradeoff",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.outcome.review_required, false);
    assert.equal(report.failures.length, 0);
    assert.equal(report.outcome.recommended_action, "preserve_the_accepted_semantic_candidate_and_do_not_chase_pixel_delta");
  });
});

test("verify-icon-package completes an inspected PNG fallback route", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "png-fallback-recommended",
      identity_risk: "medium",
      basis: "the identity-sensitive mark should import as PNG after inspection",
      route: "png-fallback",
      notes: "test PNG fallback route",
    };
    spec.layers[1].composer = {
      format: "png",
      reason: "test mark uses PNG fallback after a documented SVG route inspection",
      png_fallback_evidence: samplePngFallbackEvidence(),
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.source_analysis.route = "png-fallback";
    spec.source_analysis.components = spec.source_analysis.components.map((component) => ({ ...component, format: "png" }));
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    let report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.outcome.route_status, "png_fallback_selected");
    assert.equal(report.outcome.review_required, true);

    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "accepted",
          reviewer: "independent_visual_review",
          evidence: ["reference-overlay.png", "reference-diff.png", "png_layer_hygiene"],
          notes: "PNG fallback layer is clean and visually matches the reference",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.outcome.route_status, "png_fallback_selected");
    assert.equal(report.outcome.review_required, false);
  });
});

test("verify-icon-package does not let a main-agent batch visual pass complete a PNG fallback", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "png-fallback-recommended",
      identity_risk: "medium",
      basis: "the identity-sensitive mark should import as PNG after inspection",
      route: "png-fallback",
      notes: "test PNG fallback route",
    };
    spec.layers[1].composer = {
      format: "png",
      reason: "test mark uses PNG fallback after a documented SVG route inspection",
      png_fallback_evidence: samplePngFallbackEvidence(),
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.source_analysis.route = "png-fallback";
    spec.source_analysis.components = spec.source_analysis.components.map((component) => ({ ...component, format: "png" }));
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "accepted",
          reviewer: "main-agent-batch-visual-pass",
          evidence: ["reference-overlay.png", "reference-diff.png", "png_layer_hygiene"],
          notes: "self-generated batch review cannot accept a PNG fallback route",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.outcome.route_status, "png_fallback_selected");
    assert.equal(report.outcome.review_required, true);
    assert.equal(report.outcome.recommended_action, "inspect_png_fallback_hygiene_and_get_human_or_independent_visual_acceptance");
  });
});

test("verify-icon-package rejects foreground PNG fallback decisions without concrete evidence", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "png-fallback-recommended",
      identity_risk: "medium",
      basis: "the identity-sensitive mark should import as PNG after inspection",
      route: "png-fallback",
      notes: "test PNG fallback route",
    };
    spec.layers[1].composer = {
      format: "png",
      reason: "main mark uses PNG fallback after a documented SVG route inspection",
      png_fallback_evidence: samplePngFallbackEvidence(),
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.source_analysis.route = "png-fallback";
    spec.source_analysis.components = spec.source_analysis.components.map((component) => ({ ...component, format: "png" }));
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const reportPath = join(out, "style-report.json");
    const styleReport = await readJson(reportPath);
    const markDecision = styleReport.icon_composer_layer_decisions.find((decision) => decision.layer === "mark");
    delete markDecision.png_fallback_evidence;
    markDecision.reason = "foreground mark is imported as PNG to preserve source antialiasing and brand geometry";
    await writeFile(reportPath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }),
      /PNG fallback layer "mark" must include png_fallback_evidence/,
    );
  });
});

test("verify-icon-package requires sidecar evidence for independent visual review acceptance", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "accepted-approximation",
      identity_risk: "medium",
      basis: "independent visual review acceptance must be recorded outside the authoring spec",
      route: "accepted-approximation",
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.acceptance = {
      accepted_by: "independent_visual_review",
      evidence: "reviewer accepted the editable semantic approximation",
      scope: "stop strict pixel repair for this approximation",
    };
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    let report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.outcome.route_status, "accepted_approximation");
    assert.equal(report.outcome.recommended_action, "record_explicit_acceptance_evidence_before_completion");

    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "accepted-approximation",
          reviewer: "independent_visual_review",
          evidence: ["reference-overlay.png", "reference-diff.png"],
          notes: "separate reviewer accepted the semantic approximation for this task boundary",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.outcome.route_status, "accepted_approximation");
    assert.equal(report.outcome.review_required, false);
  });
});

test("verify-icon-package requires whole-icon material scope for high-delta independent acceptance", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "accepted-approximation",
      identity_risk: "medium",
      basis: "independent visual review claims a high-delta semantic approximation is acceptable",
      route: "accepted-approximation",
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.acceptance = {
      accepted_by: "independent_visual_review",
      evidence: "reviewer accepted the editable semantic approximation",
      scope: "stop strict pixel repair for this approximation",
    };
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const referencePng = PNG.sync.read(await readFile(join(out, "VerifySample.preview.png")));
    for (let offset = 0; offset < referencePng.data.length; offset += 4) {
      referencePng.data[offset] = Math.max(0, referencePng.data[offset] - 20);
      referencePng.data[offset + 1] = Math.max(0, referencePng.data[offset + 1] - 20);
      referencePng.data[offset + 2] = Math.max(0, referencePng.data[offset + 2] - 20);
    }
    await writeFile(reference, PNG.sync.write(referencePng));
    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "accepted-approximation",
          reviewer: "independent_visual_review",
          evidence: ["reference-overlay.png", "reference-diff.png"],
          notes: "separate reviewer accepted the semantic approximation, but the delta is still high",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.reference_comparison.mean_absolute_rgb_delta > 15, true);
    assert.equal(report.outcome.pixel_status, "accepted_mean_delta");
    assert.equal(report.outcome.route_status, "accepted_approximation_needs_whole_icon_material_acceptance");
    assert.equal(report.outcome.review_required, true);
    assert.equal(report.outcome.recommended_action, "record_whole_icon_material_acceptance_or_repair_likeness");
  });
});

test("verify-icon-package completes high-delta semantic candidate with whole-icon material acceptance", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "accepted-approximation",
      identity_risk: "medium",
      basis: "independent visual review accepts whole-icon likeness and material delta for an editable semantic package",
      route: "accepted-approximation",
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.acceptance = {
      accepted_by: "independent_visual_review",
      evidence: "reviewer accepted the editable semantic approximation",
      scope: "whole-icon likeness accepted; remaining strict pixel delta is material, glass, highlight, and shadow difference",
    };
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const referencePng = PNG.sync.read(await readFile(join(out, "VerifySample.preview.png")));
    for (let offset = 0; offset < referencePng.data.length; offset += 4) {
      referencePng.data[offset] = Math.max(0, referencePng.data[offset] - 20);
      referencePng.data[offset + 1] = Math.max(0, referencePng.data[offset + 1] - 20);
      referencePng.data[offset + 2] = Math.max(0, referencePng.data[offset + 2] - 20);
    }
    await writeFile(reference, PNG.sync.write(referencePng));
    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "accepted-approximation",
          reviewer: "independent_visual_review",
          evidence: ["reference-overlay.png", "reference-diff.png"],
          scope: "whole-icon geometry and overall likeness accepted; visible miss is renderer material/glass/highlight/shadow delta",
          notes: "separate reviewer accepted the semantic approximation for Icon Composer editability",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.reference_comparison.mean_absolute_rgb_delta > 15, true);
    assert.equal(report.outcome.pixel_status, "accepted_mean_delta");
    assert.equal(report.outcome.route_status, "accepted_approximation");
    assert.equal(report.outcome.review_required, false);
  });
});

test("verify-icon-package lets visual rejection override a numeric pass", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "rejected",
          reviewer: "model_visual_review",
          evidence: ["reference-overlay.png", "reference-diff.png"],
          failures: ["forbidden_crossbar_present"],
          notes: "numeric pass cannot override a visual semantic rejection",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.visual_review.decision, "rejected");
    assert.equal(report.outcome.pixel_status, "ok");
    assert.equal(report.outcome.route_status, "visual_review_rejected");
    assert.equal(report.outcome.review_required, true);
    assert.equal(report.outcome.recommended_action, "repair_redraw_or_request_source_vector_before_rechecking");
  });
});

test("verify-icon-package treats hyphenated visual review route decisions as rejection", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "needs-source-vector",
          reviewer: "independent_visual_review",
          evidence: ["reference-overlay.png", "reference-diff.png"],
          failures: ["provided bitmap is insufficient for exact identity reproduction"],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    execFileSync("node", [verifyPath, "--out", out, "--reference", reference]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.visual_review.decision, "needs-source-vector");
    assert.equal(report.outcome.route_status, "visual_review_rejected");
  });
});

test("verify-icon-package fails when icon.json fill drifts from style report fill", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const iconJsonPath = join(out, "VerifySample.icon", "icon.json");
    const iconJson = await readJson(iconJsonPath);
    iconJson.fill = { solid: "extended-gray:1.00000,1.00000" };
    await writeFile(iconJsonPath, `${JSON.stringify(iconJson, null, 2)}\n`, "utf8");
    await writeFile(
      join(out, "visual-review.json"),
      `${JSON.stringify(
        {
          decision: "accepted",
          reviewer: "main-agent-visual-review",
          evidence: ["VerifySample.preview.png", "VerifySample.icon/Assets"],
          notes: "Visual inspection cannot override a structural package failure",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    assert.throws(() => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }), /icon.json fill does not match/);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    assert.equal(report.outcome.route_status, "package_validation_failed");
    assert.ok(report.failures.some((failure) => failure.includes("icon.json fill does not match")));
  });
});

test("verify-icon-package fails when explicit fill is duplicated by an imported background asset", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const stylePath = join(out, "style-report.json");
    const styleReport = await readJson(stylePath);
    const iconJsonPath = join(out, "VerifySample.icon", "icon.json");
    const iconJson = await readJson(iconJsonPath);

    const explicitFill = { solid: "extended-gray:1.00000,1.00000" };
    styleReport.icon_composer_fill = explicitFill;
    iconJson.fill = explicitFill;
    await copyFile(join(out, "VerifySample.preview.png"), join(out, "VerifySample.icon", "Assets", "03-background-canvas.png"));
    styleReport.icon_composer_assets.push("VerifySample.icon/Assets/03-background-canvas.png");
    styleReport.icon_composer_layer_decisions.push({
      layer: "Background Canvas",
      asset: "VerifySample.icon/Assets/03-background-canvas.png",
      source_layer: "layers/01-background.svg",
      format: "png",
      reason: "duplicated background",
      editability: "imported as raster; source SVG retained",
      text_handling: "not text",
    });
    iconJson.groups[0].layers.push({
      "image-name": "03-background-canvas.png",
      name: "Background Canvas",
      position: { scale: 1, "translation-in-points": [0, 0] },
    });
    await writeFile(stylePath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");
    await writeFile(iconJsonPath, `${JSON.stringify(iconJson, null, 2)}\n`, "utf8");

    assert.throws(() => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }), /explicit icon\.json fill/);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    assert.ok(report.failures.some((failure) => failure.includes("explicit icon.json fill")));
    assert.ok(report.failures.some((failure) => failure.includes("must be first in bottom-to-top layer order")));
  });
});

test("verify-icon-package fails when a preview-only background contains a localized material bar", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const backgroundPath = join(out, "layers", "01-background.svg");
    const backgroundSvg = await readFile(backgroundPath, "utf8");
    await writeFile(
      backgroundPath,
      backgroundSvg.replace(
        "</svg>",
        '<rect x="54" y="28" width="916" height="112" rx="72" fill="#FFFFFF" opacity="0.36"/></svg>',
      ),
      "utf8",
    );

    assert.throws(() => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }), /preview-only simple background/);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    assert.ok(report.failures.some((failure) => failure.includes("preview-only simple background")));
  });
});

test("verify-icon-package allows explicit fill with a marked complex imported background", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.fill = { solid: "extended-gray:0.96000,1.00000" };
    spec.layers[0].composer = {
      format: "png",
      background_role: "complex",
      reason: "complex background texture cannot be represented by icon.json fill alone",
    };
    const specPath = join(root, "complex-background.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    execFileSync("node", [verifyPath, "--out", out]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.failures.length, 0);
    assert.equal(report.icon_composer_layer_decisions[0].layer, "background");
    assert.equal(report.icon_composer_layer_decisions[0].background_role, "complex");
  });
});

test("verify-icon-package rejects single full-artwork complex background snapshots", async () => {
  await withTempDir(async (root) => {
    const spec = {
      name: "Snapshot Only",
      target_platforms: ["iOS"],
      deliverable_type: "icon-composer-package",
      source_reference: "local test fixture",
      brief: "single rendered artwork should not pass as composition",
      semantic_review: {
        status: "png-fallback-recommended",
        identity_risk: "high",
        basis: "test fixture represents a rendered screenshot",
        route: "png-fallback",
        notes: "not a layered package",
      },
      source_analysis: {
        fidelity_target: "avoid accepting rendered screenshot as Icon Composer composition",
        identity_risk: "high",
        route: "png-fallback",
        must_preserve: ["rendered baseline remains available as evidence"],
        must_not_add: ["do not hide full artwork inside one .icon asset"],
        components: [{ id: "snapshot", layer: "background", format: "png", spec_constraints: ["not a complete composition"] }],
        acceptance_checks: ["verifier rejects single full-artwork asset"],
      },
      fill: { solid: "extended-gray:1.00000,1.00000" },
      layers: [
        {
          name: "background",
          svg: '<rect width="1024" height="1024" fill="#ffffff"/><circle cx="512" cy="512" r="220" fill="#4444ff"/>',
          composer: {
            format: "png",
            background_role: "complex",
            reason: "rendered full artwork snapshot",
          },
        },
      ],
    };
    const specPath = join(root, "snapshot-only.json");
    const out = join(root, "SnapshotOnly");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    assert.throws(() => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }), /rendered snapshot/);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    assert.ok(report.failures.some((failure) => failure.includes("rendered snapshot")));
  });
});

test("verify-icon-package rejects semantic-svg routes that package only PNG foreground assets", async () => {
  await withTempDir(async (root) => {
    const spec = {
      name: "Semantic Png Only",
      target_platforms: ["iOS"],
      deliverable_type: "icon-composer-package",
      source_reference: "local test fixture",
      brief: "semantic SVG route must not silently become a PNG-only import",
      semantic_review: {
        status: "exact-enough",
        identity_risk: "low",
        basis: "test fixture claims a simple vector route",
        route: "semantic-svg",
        notes: "the route and packaged import format should agree",
      },
      source_analysis: {
        fidelity_target: "keep semantic SVG route honest",
        identity_risk: "low",
        route: "semantic-svg",
        must_preserve: ["simple editable mark"],
        must_not_add: ["do not replace semantic SVG route with PNG-only import"],
        components: [{ id: "mark", layer: "mark", format: "png", spec_constraints: ["deliberate mismatch fixture"] }],
        acceptance_checks: ["verifier rejects PNG-only semantic-svg import"],
      },
      fill: "automatic",
      layers: [
        {
          name: "background",
          svg: '<rect width="1024" height="1024" fill="#ffffff"/>',
          composer: { include: false },
        },
        {
          name: "mark",
          svg: '<path d="M260 760 L512 260 L764 760 Z" fill="#111111"/>',
          composer: {
            format: "png",
            reason: "test fixture intentionally rasterizes a simple vector mark",
            png_fallback_evidence: {
              category: "strict-fidelity",
              svg_route: "attempted-and-failed",
              evidence: "test fixture intentionally exposes route mismatch for verifier coverage",
              cleanliness_check: "generated PNG is isolated but should still fail route consistency",
            },
          },
        },
      ],
    };
    const specPath = join(root, "semantic-png-only.json");
    const out = join(root, "SemanticPngOnly");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    assert.throws(() => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }), /semantic-svg route/);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    assert.ok(report.failures.some((failure) => failure.includes("semantic-svg route")));
  });
});

test("verify-icon-package fails on severe local sample mismatch even when global mean passes", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const referencePng = PNG.sync.read(await readFile(join(out, "VerifySample.preview.png")));
    for (let y = 508; y <= 516; y += 1) {
      for (let x = 508; x <= 516; x += 1) {
        const offset = (y * referencePng.width + x) * 4;
        referencePng.data[offset] = referencePng.data[offset] > 127 ? 0 : 255;
        referencePng.data[offset + 1] = referencePng.data[offset + 1] > 127 ? 0 : 255;
        referencePng.data[offset + 2] = referencePng.data[offset + 2] > 127 ? 0 : 255;
      }
    }
    await writeFile(reference, PNG.sync.write(referencePng));

    assert.throws(
      () => execFileSync("node", [verifyPath, "--out", out, "--reference", reference], { stdio: "pipe" }),
      /local sample center mean delta .* exceeds local gate/,
    );

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    const samples = report.reference_comparison.local_samples;
    assert.equal(samples.diagnostic_only, true);
    assert.equal(samples.not_a_gate, true);
    assert.equal(samples.summary.sample_count, 9);
    assert.equal(samples.summary.worst_sample_id, "center");
    assert.equal(samples.summary.worst_p95_sample_id, "center");
    assert.ok(samples.points.find((point) => point.id === "center").delta.mean_rgb > 0);
    assert.equal(samples.points.find((point) => point.id === "top_left").delta.mean_rgb, 0);
    assert.equal(report.reference_comparison.local_sample_gate.status, "failed");
    assert.equal(report.reference_comparison.local_sample_gate.severe_samples[0].id, "center");
    assert.ok(report.reference_comparison.diagnostics.pixel_delta.pct_pixels_mean_rgb_gt_50 > 0);
    assert.ok(report.reference_comparison.diagnostics.pixel_delta.high_delta_region);
    assert.ok(report.reference_comparison.diagnostics.tile_heatmap.top_tiles_by_max[0].max_pixel_mean_rgb_delta > 0);
  });
});

test("verify-icon-package accepts reference mean delta at or below the requested target", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await copyFile(join(out, "VerifySample.preview.png"), reference);
    execFileSync("node", [verifyPath, "--out", out, "--reference", reference, "--max-mean-delta", "0"]);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "ok");
    assert.equal(report.reference_comparison.mean_absolute_rgb_delta, 0);
    assert.equal(report.reference_comparison.max_mean_delta, 0);
  });
});

test("verify-icon-package enforces strict default mean delta when a reference is provided", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const blackReference = new PNG({ width: 1024, height: 1024 });
    for (let offset = 0; offset < blackReference.data.length; offset += 4) {
      blackReference.data[offset] = 0;
      blackReference.data[offset + 1] = 0;
      blackReference.data[offset + 2] = 0;
      blackReference.data[offset + 3] = 255;
    }
    await writeFile(reference, PNG.sync.write(blackReference));

    assert.throws(() => execFileSync("node", [verifyPath, "--out", out, "--reference", reference], { stdio: "pipe" }), /reference mean delta .* exceeds target 9.99/);

    const report = await readJson(join(out, "package-verification.json"));
    assert.equal(report.status, "failed");
    assert.equal(report.reference_comparison.max_mean_delta, 9.99);
  });
});

test("verify-icon-package fails when reference mean delta exceeds the requested target", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    const reference = join(root, "reference.png");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const blackReference = new PNG({ width: 1024, height: 1024 });
    for (let offset = 0; offset < blackReference.data.length; offset += 4) {
      blackReference.data[offset] = 0;
      blackReference.data[offset + 1] = 0;
      blackReference.data[offset + 2] = 0;
      blackReference.data[offset + 3] = 255;
    }
    await writeFile(reference, PNG.sync.write(blackReference));

    assert.throws(
      () => execFileSync("node", [verifyPath, "--out", out, "--reference", reference, "--max-mean-delta", "1"], { stdio: "pipe" }),
      /reference mean delta .* exceeds target 1/,
    );
  });
});

test("verify-icon-package rejects unsafe imported SVG assets", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    await writeFile(join(out, "VerifySample.icon", "Assets", "01-mark.svg"), '<svg><text x="0" y="20">BAD</text></svg>', "utf8");
    assert.throws(() => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }), /Command failed/);
  });
});

test("verify-icon-package rejects missing text rasterization metadata", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const reportPath = join(out, "style-report.json");
    const report = await readJson(reportPath);
    const labelDecision = report.icon_composer_layer_decisions.find((decision) => decision.layer === "label");
    delete labelDecision.text_rendering;
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

    assert.throws(() => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }), /Command failed/);
  });
});

test("verify-icon-package rejects foreground PNG fallback assets with canvas-edge residue", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    const pngDecision = report.icon_composer_layer_decisions.find((decision) => decision.format === "png");
    assert.ok(pngDecision);

    const dirtyPng = new PNG({ width: 1024, height: 1024 });
    for (let offset = 0; offset < dirtyPng.data.length; offset += 4) {
      dirtyPng.data[offset] = 16;
      dirtyPng.data[offset + 1] = 16;
      dirtyPng.data[offset + 2] = 16;
      dirtyPng.data[offset + 3] = 24;
    }
    await writeFile(join(out, pngDecision.asset), PNG.sync.write(dirtyPng));

    assert.throws(
      () => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }),
      /foreground PNG fallbacks must be clean transparent layers/,
    );

    const verification = await readJson(join(out, "package-verification.json"));
    assert.equal(verification.status, "failed");
    assert.equal(verification.png_layer_hygiene[0].touches_canvas_edge, true);
    assert.ok(verification.png_layer_hygiene[0].edge_visible_pixels > 0);
  });
});

test("verify-icon-package warns on hard opaque foreground PNG fallbacks", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    const pngDecision = report.icon_composer_layer_decisions.find((decision) => decision.format === "png");
    assert.ok(pngDecision);

    const opaqueCutout = new PNG({ width: 1024, height: 1024 });
    for (let y = 256; y < 768; y += 1) {
      for (let x = 256; x < 768; x += 1) {
        const offset = (y * opaqueCutout.width + x) * 4;
        opaqueCutout.data[offset] = 255;
        opaqueCutout.data[offset + 1] = 255;
        opaqueCutout.data[offset + 2] = 255;
        opaqueCutout.data[offset + 3] = 255;
      }
    }
    await writeFile(join(out, pngDecision.asset), PNG.sync.write(opaqueCutout));

    execFileSync("node", [verifyPath, "--out", out]);

    const verification = await readJson(join(out, "package-verification.json"));
    assert.equal(verification.status, "ok");
    assert.ok(verification.warnings.some((warning) => warning.includes("has no semi-transparent edge pixels")));
  });
});

test("verify-icon-package warns on rectangular semi-transparent foreground residue", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    const pngDecision = report.icon_composer_layer_decisions.find((decision) => decision.format === "png");
    assert.ok(pngDecision);

    const matteBlock = new PNG({ width: 1024, height: 1024 });
    for (let y = 260; y < 420; y += 1) {
      for (let x = 380; x < 660; x += 1) {
        const offset = (y * matteBlock.width + x) * 4;
        matteBlock.data[offset] = 188;
        matteBlock.data[offset + 1] = 232;
        matteBlock.data[offset + 2] = 250;
        matteBlock.data[offset + 3] = 128;
      }
    }
    await writeFile(join(out, pngDecision.asset), PNG.sync.write(matteBlock));

    execFileSync("node", [verifyPath, "--out", out]);

    const verification = await readJson(join(out, "package-verification.json"));
    assert.equal(verification.status, "ok");
    assert.equal(verification.png_layer_hygiene[0].rectangular_edge_evidence.edge, "top");
    assert.ok(verification.warnings.some((warning) => warning.includes("suspicious rectangular visible edge")));
  });
});

test("verify-icon-package does not warn on a single legitimate straight foreground edge", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "VerifySample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    const pngDecision = report.icon_composer_layer_decisions.find((decision) => decision.format === "png");
    assert.ok(pngDecision);

    const wedge = new PNG({ width: 1024, height: 1024 });
    for (let y = 260; y < 420; y += 1) {
      const t = (y - 260) / 159;
      const halfWidth = Math.round(10 + 140 * t);
      for (let x = 520 - halfWidth; x <= 520 + halfWidth; x += 1) {
        const offset = (y * wedge.width + x) * 4;
        wedge.data[offset] = 248;
        wedge.data[offset + 1] = 235;
        wedge.data[offset + 2] = 218;
        wedge.data[offset + 3] = 192;
      }
    }
    await writeFile(join(out, pngDecision.asset), PNG.sync.write(wedge));

    execFileSync("node", [verifyPath, "--out", out]);

    const verification = await readJson(join(out, "package-verification.json"));
    assert.equal(verification.status, "ok");
    assert.equal(verification.png_layer_hygiene[0].rectangular_edge_evidence, null);
    assert.equal(verification.warnings.some((warning) => warning.includes("suspicious rectangular visible edge")), false);
  });
});

test("verify-icon-package rejects a symlink reports directory without writing outside output", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "spec.json");
    const out = join(root, "delivery");
    const reportsDir = join(out, "tmp", "reports");
    const victim = join(root, "victim-reports");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [authorPath, "--spec", specPath, "--out", out]);

    await mkdir(victim);
    await copyFile(join(reportsDir, "style-report.json"), join(victim, "style-report.json"));
    await rm(reportsDir, { recursive: true });
    await symlink(victim, reportsDir, "dir");

    assert.throws(() => execFileSync("node", [verifyPath, "--out", out], { stdio: "pipe" }), /Command failed/);
    await assert.rejects(readFile(join(victim, "package-verification.json")), /ENOENT/);
  });
});

test("verify-icon-package rejects dangling symlinks for every generated report file", async () => {
  await withTempDir(async (root) => {
    for (const reportName of [
      "package-verification.json",
      "reference-diff.png",
      "reference-overlay.png",
      "reference-side-by-side.png",
    ]) {
      const caseName = reportName.replaceAll(".", "-");
      const specPath = join(root, `${caseName}-spec.json`);
      const out = join(root, caseName);
      const victim = join(root, `${caseName}-victim`);
      const reference = join(root, `${caseName}-reference.png`);
      await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
      execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
      await copyFile(join(out, "VerifySample.preview.png"), reference);
      await symlink(victim, join(out, reportName), "file");

      const args = [verifyPath, "--out", out];
      if (reportName !== "package-verification.json") {
        args.push("--reference", reference);
      }
      assert.throws(() => execFileSync("node", args, { stdio: "pipe" }), /Command failed/);
      await assert.rejects(() => readFile(victim));
    }
  });
});

test("verify-icon-package replaces hardlinked report entries without modifying the linked file", async () => {
  await withTempDir(async (root) => {
    for (const reportName of [
      "package-verification.json",
      "reference-diff.png",
      "reference-overlay.png",
      "reference-side-by-side.png",
    ]) {
      const caseName = `hardlink-${reportName.replaceAll(".", "-")}`;
      const specPath = join(root, `${caseName}-spec.json`);
      const out = join(root, caseName);
      const victim = join(root, `${caseName}-victim.txt`);
      const reference = join(root, `${caseName}-reference.png`);
      const sentinel = `outside output: ${reportName}\n`;
      await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
      execFileSync("node", [authorPath, "--spec", specPath, "--out", out, "--layout", "package"]);
      await copyFile(join(out, "VerifySample.preview.png"), reference);
      await writeFile(victim, sentinel, "utf8");
      await link(victim, join(out, reportName));

      const args = [verifyPath, "--out", out];
      if (reportName !== "package-verification.json") {
        args.push("--reference", reference);
      }
      execFileSync("node", args);
      assert.equal(await readFile(victim, "utf8"), sentinel);
    }
  });
});
