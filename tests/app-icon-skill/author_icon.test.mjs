import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { PNG, scriptsDir } from "./helpers/deps.mjs";

const scriptPath = join(scriptsDir, "author_icon.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "icon-spec-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function countVisiblePixels(png) {
  let count = 0;
  for (let offset = 0; offset < png.data.length; offset += 4) {
    if (png.data[offset + 3] > 0) {
      count += 1;
    }
  }
  return count;
}

function sampleSpec() {
  return {
    name: "Sample Mark",
    source_reference: "local test fixture",
    brief: "generic layered icon package",
    semantic_review: {
      status: "exact-enough",
      identity_risk: "low",
      basis: "simple generated test mark with no external brand semantics",
      route: "semantic-svg",
      notes: "fixture verifies report propagation",
    },
    fill: {
      "linear-gradient": ["extended-gray:1.00000,1.00000", "extended-gray:0.88000,1.00000"],
      orientation: {
        start: { x: 0.5, y: 1 },
        stop: { x: 0.5, y: 0 },
      },
    },
    layers: [
      {
        name: "background",
        svg: {
          content: '<rect width="1024" height="1024" fill="url(#bg)"/>',
          defs:
            '<linearGradient id="bg" x1="0" y1="0" x2="1024" y2="1024" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#DDE2E7"/></linearGradient>',
        },
        composer: { include: false },
      },
      {
        name: "main mark",
        svg: {
          content:
            '<path d="M250 620 C335 420 455 285 633 214 C705 185 776 257 740 326 C682 438 578 577 408 766 C358 821 220 692 250 620 Z" fill="url(#mark)"/>',
          defs:
            '<linearGradient id="mark" x1="246" y1="742" x2="746" y2="222" gradientUnits="userSpaceOnUse"><stop stop-color="#3F46D9"/><stop offset="1" stop-color="#B089FF"/></linearGradient>',
        },
        composer: { format: "svg", glass: true, reason: "simple editable vector layer" },
      },
      {
        name: "word layer",
        svg:
          '<text x="266" y="794" fill="#2E3440" font-family="Arial, sans-serif" font-size="132" font-weight="700" letter-spacing="4">DEMO</text>',
        composer: { format: "png", reason: "text layer uses font rendering and imports as PNG" },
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
    must_preserve: ["main mark keeps the source silhouette", "foreground remains a single readable symbol"],
    must_not_add: ["do not replace the mark with a generic symbol"],
    components: [
      {
        id: "main_mark",
        layer: "main mark",
        format: "svg",
        spec_constraints: ["one editable foreground vector layer"],
      },
      {
        id: "word_layer",
        layer: "word layer",
        format: "png",
        spec_constraints: ["font rendering preserved as PNG"],
      },
    ],
    acceptance_checks: ["main mark still matches the source silhouette", "no generic replacement symbol was introduced"],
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

test("author-icon writes a reusable spec-driven Icon Composer package", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "generated-icon");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    for (const file of [
      "SampleMark.preview.svg",
      "SampleMark.preview.png",
      "SampleMark.app.svg",
      "SampleMark.app.png",
      "layers/01-background.svg",
      "layers/02-main-mark.svg",
      "layers/03-word-layer.svg",
      "SampleMark.icon/Assets/01-main-mark.svg",
      "SampleMark.icon/Assets/02-word-layer.png",
      "SampleMark.icon/icon.json",
      "style-report.json",
      "README.md",
    ]) {
      const bytes = await readFile(join(out, file));
      assert.ok(bytes.length > 0, `${file} should not be empty`);
    }
    const rootFiles = await readdir(out);
    assert.equal(rootFiles.includes("SampleMark.svg"), false);
    assert.equal(rootFiles.includes("SampleMark.png"), false);

    const report = await readJson(join(out, "style-report.json"));
    assert.equal(report.mode, "icon-spec-authoring");
    assert.equal(report.name, "SampleMark");
    assert.equal("icon_svg" in report, false);
    assert.equal("icon_png" in report, false);
    assert.equal(report.preview_svg, "SampleMark.preview.svg");
    assert.equal(report.preview_png, "SampleMark.preview.png");
    assert.equal(report.app_svg, "SampleMark.app.svg");
    assert.equal(report.app_png, "SampleMark.app.png");
    assert.equal(Object.keys(report).some((key) => key.includes("alias")), false);
    assert.equal(report.icon_composer_asset_format, "mixed");
    assert.deepEqual(report.semantic_review, sampleSpec().semantic_review);
    assert.ok(report.claims.includes("spec-driven reusable icon package"));
    assert.ok(report.claims.includes("semantic source layers retained"));
    assert.deepEqual(report.icon_composer_assets, [
      "SampleMark.icon/Assets/01-main-mark.svg",
      "SampleMark.icon/Assets/02-word-layer.png",
    ]);
    assert.equal(report.icon_composer_json_layer_order, "front-to-back");
    assert.deepEqual(report.icon_composer_json_assets, [
      "SampleMark.icon/Assets/02-word-layer.png",
      "SampleMark.icon/Assets/01-main-mark.svg",
    ]);

    const textDecision = report.icon_composer_layer_decisions.find((decision) => decision.layer === "word layer");
    assert.equal(textDecision.format, "png");
    assert.equal(textDecision.text_rendering.font_family, "Arial");

    const sourceTextLayer = await readFile(join(out, textDecision.source_layer), "utf8");
    assert.match(sourceTextLayer, /<text\b/);
    assert.match(sourceTextLayer, />DEMO</);

    const importedSvg = await readFile(join(out, "SampleMark.icon/Assets/01-main-mark.svg"), "utf8");
    assert.doesNotMatch(importedSvg, /<text\b/);
    assert.doesNotMatch(importedSvg, /<filter\b/);
    assert.doesNotMatch(importedSvg, /<clipPath\b/);

    const previewSvg = await readFile(join(out, "SampleMark.preview.svg"), "utf8");
    assert.match(previewSvg, /<clipPath\b/);
    const appSvg = await readFile(join(out, "SampleMark.app.svg"), "utf8");
    assert.doesNotMatch(appSvg, /<clipPath\b/);
    assert.doesNotMatch(appSvg, /clip-path=/);

    const icon = await readJson(join(out, "SampleMark.icon/icon.json"));
    assert.deepEqual(
      icon.groups[0].layers.map((layer) => layer["image-name"]),
      ["02-word-layer.png", "01-main-mark.svg"],
    );
    assert.deepEqual(icon.fill, sampleSpec().fill);
    assert.equal(Object.hasOwn(icon.groups[0], "shadow"), false);

    const namedPng = PNG.sync.read(await readFile(join(out, "SampleMark.preview.png")));
    assert.equal(namedPng.width, 1024);
    assert.equal(namedPng.height, 1024);
    assert.ok(countVisiblePixels(namedPng) > 500000);

    const appPng = PNG.sync.read(await readFile(join(out, "SampleMark.app.png")));
    assert.equal(appPng.width, 1024);
    assert.equal(appPng.height, 1024);
    assert.equal(appPng.data[3], 255, "unrounded app canvas should keep the square background corner visible");

    const textPng = PNG.sync.read(await readFile(join(out, "SampleMark.icon/Assets/02-word-layer.png")));
    assert.equal(textPng.width, 1024);
    assert.equal(textPng.height, 1024);
    assert.ok(countVisiblePixels(textPng) > 1000);
  });
});

test("author-icon can write directly into the planned delivery layout", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "delivery-sample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

    const rootFiles = (await readdir(out)).sort();
    assert.deepEqual(rootFiles, [
      "SampleMark.icon",
      "delivery-sample.png",
      "delivery-sample.preview.png",
      "delivery-sample.preview.svg",
      "delivery-sample.svg",
      "layers",
      "tmp",
    ]);
    for (const file of [
      "delivery-sample.svg",
      "delivery-sample.png",
      "delivery-sample.preview.svg",
      "delivery-sample.preview.png",
      "layers/01-background.svg",
      "layers/02-main-mark.svg",
      "layers/03-word-layer.svg",
      "SampleMark.icon/Assets/01-main-mark.svg",
      "SampleMark.icon/Assets/02-word-layer.png",
      "SampleMark.icon/icon.json",
      "tmp/.app-icon-skill-delivery",
      "tmp/README.md",
      "tmp/reports/style-report.json",
      "tmp/work/spec.json",
    ]) {
      const bytes = await readFile(join(out, file));
      assert.ok(bytes.length > 0, `${file} should not be empty`);
    }
    await assert.rejects(readFile(join(out, "SampleMark.app.png")), /ENOENT/);
    await assert.rejects(readFile(join(out, "style-report.json")), /ENOENT/);
    await assert.rejects(readFile(join(out, "README.md")), /ENOENT/);

    const tmpFiles = (await readdir(join(out, "tmp"))).sort();
    assert.deepEqual(tmpFiles, [".app-icon-skill-delivery", "README.md", "reports", "work"]);

    const report = await readJson(join(out, "tmp", "reports", "style-report.json"));
    assert.equal(report.layout, "delivery");
    assert.equal(report.preview_svg, "delivery-sample.preview.svg");
    assert.equal(report.preview_png, "delivery-sample.preview.png");
    assert.equal(report.app_svg, "delivery-sample.svg");
    assert.equal(report.app_png, "delivery-sample.png");
    assert.equal(report.icon_composer_bundle, "SampleMark.icon");
    assert.equal(report.work_spec, "tmp/work/spec.json");
    assert.deepEqual(report.layers, ["layers/01-background.svg", "layers/02-main-mark.svg", "layers/03-word-layer.svg"]);

    const copiedSpec = await readJson(join(out, "tmp", "work", "spec.json"));
    assert.equal(copiedSpec.name, "Sample Mark");
  });
});

test("author-icon can bootstrap delivery layout from tmp/work/spec.json", async () => {
  await withTempDir(async (root) => {
    const out = join(root, "delivery-sample");
    const specPath = join(out, "tmp", "work", "spec.json");
    await mkdir(dirname(specPath), { recursive: true });
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

    const copiedSpec = await readJson(join(out, "tmp", "work", "spec.json"));
    assert.equal(copiedSpec.name, "Sample Mark");
    const report = await readJson(join(out, "tmp", "reports", "style-report.json"));
    assert.equal(report.layout, "delivery");
    assert.equal(report.work_spec, "tmp/work/spec.json");
  });
});

test("author-icon preserves delivery work artifacts when refreshing output", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "delivery-sample");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

    const scratchPath = join(out, "tmp", "work", "scratch", "mask.pbm");
    await mkdir(dirname(scratchPath), { recursive: true });
    await writeFile(scratchPath, "scratch mask from repair pass\n", "utf8");
    await writeFile(join(out, "stale-root.txt"), "old generated root artifact\n", "utf8");
    await writeFile(join(out, "tmp", "reports", "old-report.json"), "{}\n", "utf8");

    const refreshedSpec = sampleSpec();
    refreshedSpec.brief = "refreshed layered icon package";
    await writeFile(specPath, `${JSON.stringify(refreshedSpec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

    assert.equal(await readFile(scratchPath, "utf8"), "scratch mask from repair pass\n");
    await assert.rejects(readFile(join(out, "stale-root.txt"), "utf8"), /ENOENT/);
    await assert.rejects(readFile(join(out, "tmp", "reports", "old-report.json"), "utf8"), /ENOENT/);
    const copiedSpec = await readJson(join(out, "tmp", "work", "spec.json"));
    assert.equal(copiedSpec.brief, "refreshed layered icon package");
  });
});

test("author-icon resolves relative font files from the spec directory", async () => {
  await withTempDir(async (root) => {
    const specDir = join(root, "specs");
    await mkdir(join(specDir, "fonts"), { recursive: true });
    await writeFile(join(specDir, "fonts", "fixture.ttf"), "not a real font but stable path fixture\n", "utf8");
    const specPath = join(specDir, "icon-spec.json");
    const out = join(root, "generated-icon");
    const spec = sampleSpec();
    spec.font_files = ["fonts/fixture.ttf"];
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"], { cwd: root });

    const report = await readJson(join(out, "style-report.json"));
    assert.deepEqual(report.font_files, [join(specDir, "fonts", "fixture.ttf")]);
  });
});

test("author-icon requires source analysis for identity-sensitive approximations", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "visually-close",
      identity_risk: "medium",
      basis: "brand-like source needs a semantic contract before approximation",
      route: "semantic-svg-approximation",
    };
    const specPath = join(root, "missing-source-analysis.json");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "missing-source-analysis-out")], { stdio: "pipe" }),
      /source_analysis/,
    );
  });
});

test("author-icon writes source analysis into the style report", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "visually-close",
      identity_risk: "medium",
      basis: "source contract records the identity-sensitive approximation boundary",
      route: "semantic-svg-approximation",
    };
    spec.source_analysis = sampleSourceAnalysis();
    const specPath = join(root, "source-analysis.json");
    const out = join(root, "source-analysis-out");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    assert.deepEqual(report.source_analysis, sampleSourceAnalysis());
  });
});

test("author-icon rejects duplicated explicit fill and imported background assets", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.layers[0].composer = { format: "png", reason: "bad duplicated background" };
    const specPath = join(root, "duplicated-background.json");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "duplicated-background-out")], { stdio: "pipe" }),
      /background-like layers/,
    );
  });
});

test("author-icon rejects multi-stop Icon Composer linear gradients", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.fill = {
      "linear-gradient": [
        "extended-srgb:0.28000,0.32000,0.31000,1.00000",
        "extended-srgb:0.07000,0.07000,0.07000,1.00000",
        "extended-srgb:0.02000,0.02000,0.02000,1.00000",
      ],
      orientation: {
        start: { x: 0.1, y: 0 },
        stop: { x: 0.8, y: 1 },
      },
    };
    const specPath = join(root, "multi-stop-gradient.json");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "multi-stop-gradient-out")], { stdio: "pipe" }),
      /linear-gradient must use exactly 2 color stops/,
    );
  });
});

test("author-icon allows Icon Composer automatic-gradient fill", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.fill = {
      "automatic-gradient": "extended-srgb:0.00000,0.53333,1.00000,1.00000",
    };
    const specPath = join(root, "automatic-gradient.json");
    const out = join(root, "automatic-gradient-out");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const icon = await readJson(join(out, "SampleMark.icon", "icon.json"));
    assert.deepEqual(icon.fill, spec.fill);
  });
});

test("author-icon rejects preview-only simple backgrounds with localized material bars", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.layers[0].svg.content =
      '<rect width="1024" height="1024" fill="url(#bg)"/><rect x="54" y="28" width="916" height="112" rx="72" fill="#FFFFFF" opacity="0.36"/>';
    const specPath = join(root, "preview-background-bar.json");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "preview-background-bar-out")], { stdio: "pipe" }),
      /preview-only background layer/,
    );
  });
});

test("author-icon rejects preview-only backgrounds that bake the app mask into the layer", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.layers[0].svg.content = '<rect width="1024" height="1024" rx="224" fill="url(#bg)"/>';
    const specPath = join(root, "preview-background-rounded.json");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "preview-background-rounded-out")], { stdio: "pipe" }),
      /platform rounded masks/,
    );
  });
});

test("author-icon rejects generic foreground PNG fallback without concrete evidence", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.layers[1].composer = {
      format: "png",
      reason: "foreground mark is imported as PNG to preserve source antialiasing and brand geometry",
    };
    const specPath = join(root, "generic-png-fallback.json");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "generic-png-fallback-out")], { stdio: "pipe" }),
      /png_fallback_evidence/,
    );
  });
});

test("author-icon accepts a foreground PNG fallback only with specific per-layer evidence", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.layers[1].composer = {
      format: "png",
      reason: "main mark uses a raster fallback because the source geometry is intentionally dense and renderer-sensitive",
      png_fallback_evidence: samplePngFallbackEvidence(),
    };
    const specPath = join(root, "specific-png-fallback.json");
    const out = join(root, "specific-png-fallback-out");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    const decision = report.icon_composer_layer_decisions.find((item) => item.layer === "main mark");
    assert.equal(decision.format, "png");
    assert.deepEqual(decision.png_fallback_evidence, samplePngFallbackEvidence());
  });
});

test("author-icon allows a deliberate imported complex background over an explicit fill", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.layers[0].composer = {
      format: "png",
      background_role: "complex",
      reason: "complex background texture cannot be represented by icon.json fill alone",
    };
    const specPath = join(root, "complex-background.json");
    const out = join(root, "complex-background-out");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    assert.deepEqual(report.icon_composer_assets, [
      "SampleMark.icon/Assets/01-background.png",
      "SampleMark.icon/Assets/02-main-mark.svg",
      "SampleMark.icon/Assets/03-word-layer.png",
    ]);
    assert.deepEqual(report.icon_composer_json_assets, [
      "SampleMark.icon/Assets/03-word-layer.png",
      "SampleMark.icon/Assets/02-main-mark.svg",
      "SampleMark.icon/Assets/01-background.png",
    ]);
    assert.equal(report.icon_composer_layer_decisions[0].layer, "background");
    assert.equal(report.icon_composer_layer_decisions[0].background_role, "complex");

    const icon = await readJson(join(out, "SampleMark.icon/icon.json"));
    assert.deepEqual(
      icon.groups[0].layers.map((layer) => layer["image-name"]),
      ["03-word-layer.png", "02-main-mark.svg", "01-background.png"],
    );
    assert.deepEqual(icon.fill, sampleSpec().fill);
  });
});

test("author-icon rejects source analysis that does not cover included foreground layers", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "visually-close",
      identity_risk: "medium",
      basis: "source contract must map generated layers to source components",
      route: "semantic-svg-approximation",
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.source_analysis.components = spec.source_analysis.components.filter((component) => component.layer !== "main mark");
    const specPath = join(root, "source-analysis-missing-layer.json");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "source-analysis-missing-layer-out")], { stdio: "pipe" }),
      /source_analysis.components/,
    );
  });
});

test("author-icon preserves allowed source vector provenance", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "visually-close",
      identity_risk: "medium",
      basis: "user supplied a clean source vector for the foreground mark",
      route: "semantic-svg-approximation",
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.source_analysis.components[0].source_vector = "assets/user-logo.svg";
    spec.source_analysis.components[0].source_provenance = "user-provided";
    spec.source_analysis.components[0].alignment_basis = "fitted to generated reference bbox and center";
    const specPath = join(root, "source-vector-provenance.json");
    const out = join(root, "source-vector-provenance-out");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    assert.equal(report.source_analysis.components[0].source_vector, "assets/user-logo.svg");
    assert.equal(report.source_analysis.components[0].source_provenance, "user-provided");
    assert.equal(report.source_analysis.components[0].alignment_basis, "fitted to generated reference bbox and center");
  });
});

test("author-icon rejects unapproved public web source vectors", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "visually-close",
      identity_risk: "medium",
      basis: "public web SVG must not replace generated icon work without explicit approval",
      route: "semantic-svg-approximation",
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.source_analysis.components[0].source_vector = "https://example.com/public-brand.svg";
    spec.source_analysis.components[0].source_provenance = "public-web";
    spec.source_analysis.components[0].alignment_basis = "fitted to generated reference bbox and center";
    const specPath = join(root, "source-vector-public-web.json");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "source-vector-public-web-out")], { stdio: "pipe" }),
      /source_provenance/,
    );
  });
});

test("author-icon rejects self-approved model visual review acceptance", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.semantic_review = {
      status: "accepted-approximation",
      identity_risk: "medium",
      basis: "self-approved model review must not complete an approximation",
      route: "accepted-approximation",
    };
    spec.source_analysis = sampleSourceAnalysis();
    spec.acceptance = {
      accepted_by: "model_visual_review",
      evidence: "same authoring agent says it looks acceptable",
      scope: "stop strict pixel repair",
    };
    const specPath = join(root, "self-approved-acceptance.json");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "self-approved-acceptance-out")], { stdio: "pipe" }),
      /accepted_by/,
    );
  });
});

test("author-icon rejects invalid semantic review status", async () => {
  await withTempDir(async (root) => {
    const badSpec = sampleSpec();
    badSpec.semantic_review.status = "looks-good";
    const specPath = join(root, "bad-semantic-review.json");
    await writeFile(specPath, `${JSON.stringify(badSpec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "bad-semantic-review-out")], { stdio: "pipe" }),
      /Command failed/,
    );
  });
});

test("author-icon rejects invalid semantic review route and missing basis", async () => {
  await withTempDir(async (root) => {
    const invalidRoute = sampleSpec();
    invalidRoute.semantic_review.route = "freeform-route";
    const invalidRoutePath = join(root, "bad-semantic-route.json");
    await writeFile(invalidRoutePath, `${JSON.stringify(invalidRoute, null, 2)}\n`, "utf8");
    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", invalidRoutePath, "--out", join(root, "bad-semantic-route-out")], { stdio: "pipe" }),
      /Command failed/,
    );

    const missingBasis = sampleSpec();
    missingBasis.semantic_review.status = "visually-close";
    missingBasis.semantic_review.basis = "";
    missingBasis.semantic_review.route = "semantic-svg-approximation";
    const missingBasisPath = join(root, "bad-semantic-basis.json");
    await writeFile(missingBasisPath, `${JSON.stringify(missingBasis, null, 2)}\n`, "utf8");
    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", missingBasisPath, "--out", join(root, "bad-semantic-basis-out")], { stdio: "pipe" }),
      /Command failed/,
    );
  });
});

test("author-icon rejects SVG text imported as Icon Composer SVG", async () => {
  await withTempDir(async (root) => {
    const badSpec = sampleSpec();
    badSpec.layers[2].composer = { format: "svg" };
    const specPath = join(root, "bad-spec.json");
    await writeFile(specPath, `${JSON.stringify(badSpec, null, 2)}\n`, "utf8");

    assert.throws(() => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "bad-out")], { stdio: "pipe" }), /Command failed/);
  });
});

test("author-icon rejects SVG text imported as PNG without render metadata", async () => {
  await withTempDir(async (root) => {
    const badSpec = sampleSpec();
    delete badSpec.layers[2].text_rendering;
    const specPath = join(root, "bad-text-png-spec.json");
    await writeFile(specPath, `${JSON.stringify(badSpec, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "bad-text-png-out")], { stdio: "pipe" }),
      /Command failed/,
    );
  });
});

test("author-icon rejects embedded SVG images imported as Icon Composer SVG", async () => {
  await withTempDir(async (root) => {
    const badSpec = sampleSpec();
    badSpec.layers[1].svg = '<image href="logo.png" width="1024" height="1024"/>';
    badSpec.layers[1].composer = { format: "svg" };
    const specPath = join(root, "bad-image-spec.json");
    await writeFile(specPath, `${JSON.stringify(badSpec, null, 2)}\n`, "utf8");

    assert.throws(() => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, "bad-image-out")], { stdio: "pipe" }), /Command failed/);
  });
});

test("author-icon writes embedded image PNG fallbacks as source PNG layers", async () => {
  await withTempDir(async (root) => {
    const sourcePng = new PNG({ width: 8, height: 8 });
    for (let offset = 0; offset < sourcePng.data.length; offset += 4) {
      sourcePng.data[offset] = 255;
      sourcePng.data[offset + 1] = 255;
      sourcePng.data[offset + 2] = 255;
      sourcePng.data[offset + 3] = 255;
    }
    const sourcePngPath = join(root, "source.png");
    await writeFile(sourcePngPath, PNG.sync.write(sourcePng));

    const spec = sampleSpec();
    spec.layers[2] = {
      name: "image layer",
      png: sourcePngPath,
      composer: {
        format: "png",
        reason: "image layer imports the user-provided raster source as a foreground PNG fallback",
        png_fallback_evidence: samplePngFallbackEvidence({
          category: "embedded-raster",
          svg_route: "not-viable",
          evidence: "source layer is an embedded raster fixture rather than editable vector geometry",
        }),
      },
    };
    const specPath = join(root, "image-fallback.json");
    const out = join(root, "image-fallback-out");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    const decision = report.icon_composer_layer_decisions.find((item) => item.layer === "image layer");
    assert.equal(decision.source_layer, "layers/03-image-layer.png");
    assert.equal(decision.asset, "SampleMark.icon/Assets/02-image-layer.png");
    assert.equal(decision.editability, "imported as raster; source PNG fallback evidence retained");

    const layerPng = PNG.sync.read(await readFile(join(out, "layers", "03-image-layer.png")));
    assert.equal(layerPng.width, 1024);
    assert.equal(layerPng.height, 1024);
    assert.ok(countVisiblePixels(layerPng) > 0);

    const previewSvg = await readFile(join(out, "SampleMark.preview.svg"), "utf8");
    assert.ok(previewSvg.includes('href="layers/03-image-layer.png"'));
    await assert.rejects(() => readFile(join(out, "layers", "03-image-layer.svg")));
  });
});

test("author-icon rejects duplicate layer names, filenames, and SVG ids", async () => {
  await withTempDir(async (root) => {
    const duplicateName = sampleSpec();
    duplicateName.layers[2].name = "main mark";
    const duplicateNamePath = join(root, "duplicate-name.json");
    await writeFile(duplicateNamePath, `${JSON.stringify(duplicateName, null, 2)}\n`, "utf8");
    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", duplicateNamePath, "--out", join(root, "duplicate-name-out")], { stdio: "pipe" }),
      /Command failed/,
    );

    const duplicateFileStem = sampleSpec();
    duplicateFileStem.layers[2].name = "main_mark";
    const duplicateFileStemPath = join(root, "duplicate-file-stem.json");
    await writeFile(duplicateFileStemPath, `${JSON.stringify(duplicateFileStem, null, 2)}\n`, "utf8");
    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", duplicateFileStemPath, "--out", join(root, "duplicate-file-stem-out")], { stdio: "pipe" }),
      /Command failed/,
    );

    const duplicateId = sampleSpec();
    duplicateId.layers[1].svg.defs = duplicateId.layers[1].svg.defs.replace('id="mark"', 'id="bg"');
    const duplicateIdPath = join(root, "duplicate-id.json");
    await writeFile(duplicateIdPath, `${JSON.stringify(duplicateId, null, 2)}\n`, "utf8");
    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", duplicateIdPath, "--out", join(root, "duplicate-id-out")], { stdio: "pipe" }),
      /Command failed/,
    );
  });
});

test("author-icon rejects unsafe Icon Composer SVG constructs", async () => {
  await withTempDir(async (root) => {
    for (const [label, svg] of [
      ["filter", '<path d="M200 200H820V820H200Z" fill="#111" filter="url(#shadow)"/>'],
      ["mask", '<mask id="m"><rect width="1024" height="1024"/></mask><path d="M200 200H820V820H200Z" mask="url(#m)" fill="#111"/>'],
      ["full-mask", '<rect width="1024" height="1024" rx="224" fill="#111"/>'],
    ]) {
      const badSpec = sampleSpec();
      badSpec.layers[1].svg = svg;
      badSpec.layers[1].composer = { format: "svg" };
      const specPath = join(root, `${label}.json`);
      await writeFile(specPath, `${JSON.stringify(badSpec, null, 2)}\n`, "utf8");
      assert.throws(
        () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, `${label}-out`)], { stdio: "pipe" }),
        /Command failed/,
      );
    }
  });
});

test("author-icon protects unrelated output directories and can refresh its own output", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "generated-icon");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    await mkdir(out);
    await writeFile(join(out, "unrelated.txt"), "do not delete\n", "utf8");
    assert.throws(() => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"], { stdio: "pipe" }), /Command failed/);

    await rm(out, { force: true, recursive: true });
    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    const report = await readJson(join(out, "style-report.json"));
    assert.equal(report.name, "SampleMark");
  });
});

test("author-icon rejects missing required CLI boundaries", async () => {
  assert.throws(() => execFileSync("node", [scriptPath, "--out", "/tmp/no-spec"], { stdio: "pipe" }));
  assert.throws(() => execFileSync("node", [scriptPath, "--spec", "/tmp/no-spec.json"], { stdio: "pipe" }));
});
