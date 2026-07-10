import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmod, link, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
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
    target_platforms: ["iOS", "iPadOS", "macOS", "watchOS"],
    deliverable_type: "icon-composer-package",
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
    assert.deepEqual(report.target_platforms, ["iOS", "iPadOS", "macOS", "watchOS"]);
    assert.equal(report.deliverable_type, "icon-composer-package");
    assert.equal("icon_svg" in report, false);
    assert.equal("icon_png" in report, false);
    assert.equal(report.preview_svg, "SampleMark.preview.svg");
    assert.equal(report.preview_png, "SampleMark.preview.png");
    assert.equal(report.app_svg, "SampleMark.app.svg");
    assert.equal(report.app_png, "SampleMark.app.png");
    assert.equal(Object.keys(report).some((key) => key.includes("alias")), false);
    assert.equal(report.icon_composer_asset_format, "mixed");
    assert.deepEqual(report.semantic_review, sampleSpec().semantic_review);
    assert.ok(report.claims.includes("spec-driven reusable cross-platform icon source package"));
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
    assert.deepEqual(tmpFiles, ["README.md", "reports", "work"]);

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
    await writeFile(join(out, "review-notes.txt"), "keep reviewer notes\n", "utf8");
    await writeFile(join(out, "tmp", "reports", "custom-evidence.json"), "{}\n", "utf8");

    const refreshedSpec = sampleSpec();
    refreshedSpec.brief = "refreshed layered icon package";
    await writeFile(specPath, `${JSON.stringify(refreshedSpec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

    assert.equal(await readFile(scratchPath, "utf8"), "scratch mask from repair pass\n");
    assert.equal(await readFile(join(out, "review-notes.txt"), "utf8"), "keep reviewer notes\n");
    assert.equal(await readFile(join(out, "tmp", "reports", "custom-evidence.json"), "utf8"), "{}\n");
    const copiedSpec = await readJson(join(out, "tmp", "work", "spec.json"));
    assert.equal(copiedSpec.brief, "refreshed layered icon package");
  });
});

test("author-icon preserves delivery origin assets when authoring output", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    for (const [name, originFile, originContent] of [
      ["delivery-png", "delivery-png.origin.png", "selected generated concept png\n"],
      ["delivery-svg", "delivery-svg.origin.svg", "<svg>user source vector</svg>\n"],
    ]) {
      const out = join(root, name);
      await mkdir(out, { recursive: true });
      await writeFile(join(out, originFile), originContent, "utf8");

      execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

      assert.equal(await readFile(join(out, originFile), "utf8"), originContent);
      await writeFile(join(out, "review-notes.txt"), "keep reviewer notes\n", "utf8");

      const refreshedSpec = sampleSpec();
      refreshedSpec.brief = `refreshed while keeping ${name} origin evidence`;
      await writeFile(specPath, `${JSON.stringify(refreshedSpec, null, 2)}\n`, "utf8");

      execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

      assert.equal(await readFile(join(out, originFile), "utf8"), originContent);
      assert.equal(await readFile(join(out, "review-notes.txt"), "utf8"), "keep reviewer notes\n");
      const copiedSpec = await readJson(join(out, "tmp", "work", "spec.json"));
      assert.equal(copiedSpec.brief, `refreshed while keeping ${name} origin evidence`);
    }
  });
});

test("author-icon exports Apple rendered icons when Icon Composer ictool is available", { skip: process.platform !== "darwin" }, async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "delivery-sample");
    const fakeIctool = join(root, "fake-ictool.mjs");
    const fakeLog = join(root, "fake-ictool.log");
    const spec = sampleSpec();
    spec.target_platforms = ["iOS", "watchOS"];
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
    await writeFile(
      fakeIctool,
      `#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
const args = process.argv.slice(2);
const valueAfter = (name) => args[args.indexOf(name) + 1];
const output = valueAfter("--output-file");
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, "fake rendered png\\n");
writeFileSync(process.env.FAKE_ICTOOL_LOG, JSON.stringify({
  input: args[0],
  output,
  platform: valueAfter("--platform"),
  rendition: valueAfter("--rendition"),
  width: valueAfter("--width"),
  height: valueAfter("--height"),
  scale: valueAfter("--scale"),
  tintColor: args.includes("--tint-color") ? valueAfter("--tint-color") : null,
  tintStrength: args.includes("--tint-strength") ? valueAfter("--tint-strength") : null
}) + "\\n", { flag: "a" });
`,
      "utf8",
    );
    await chmod(fakeIctool, 0o755);

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out], {
      env: {
        ...process.env,
        APP_ICON_GEN_SKIP_APPLE_EXPORTS: "",
        APP_ICON_GEN_ICON_COMPOSER_ICTOOL: fakeIctool,
        FAKE_ICTOOL_LOG: fakeLog,
      },
    });

    const renditions = ["ClearDark", "ClearLight", "Dark", "Default", "TintedDark", "TintedLight"];
    assert.deepEqual((await readdir(join(out, "apple", "iOS"))).sort(), renditions.map((name) => `${name}.png`).sort());
    assert.deepEqual(await readdir(join(out, "apple", "watchOS")), ["Default.png"]);
    await assert.rejects(readdir(join(out, "apple", "macOS")), /ENOENT/);

    const calls = (await readFile(fakeLog, "utf8"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.equal(calls.length, 7);
    assert.ok(calls.every((call) => call.input.endsWith("SampleMark.icon")));
    assert.ok(calls.filter((call) => call.platform !== "watchOS").every((call) => call.width === "1024" && call.height === "1024"));
    assert.ok(calls.filter((call) => call.platform === "watchOS").every((call) => call.width === "1088" && call.height === "1088"));
    assert.ok(calls.every((call) => call.scale === "1"));
    assert.ok(calls.every((call) => ["iOS", "watchOS"].includes(call.platform)));
    assert.ok(calls.every((call) => ["Default", "Dark", "TintedLight", "TintedDark", "ClearLight", "ClearDark"].includes(call.rendition)));
    assert.ok(calls.filter((call) => call.rendition.startsWith("Tinted")).every((call) => call.tintColor === "0.25" && call.tintStrength === "0.75"));
    assert.ok(calls.filter((call) => !call.rendition.startsWith("Tinted")).every((call) => call.tintColor == null && call.tintStrength == null));

    const report = await readJson(join(out, "tmp", "reports", "style-report.json"));
    assert.equal(report.apple_exports.status, "generated");
    assert.equal(report.apple_exports.scale, 1);
    assert.equal(report.apple_exports.files.length, 7);
    assert.deepEqual(report.apple_exports.platforms, ["iOS", "watchOS"]);
    assert.deepEqual(report.apple_exports.profiles, [
      {
        platform: "iOS",
        width: 1024,
        height: 1024,
        renditions: ["Default", "Dark", "TintedLight", "TintedDark", "ClearLight", "ClearDark"],
      },
      { platform: "watchOS", width: 1088, height: 1088, renditions: ["Default"] },
    ]);
  });
});

test("author-icon treats source-package as generic-only output", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.target_platforms = ["iOS", "watchOS"];
    spec.deliverable_type = "source-package";
    const specPath = join(root, "source-package.json");
    const out = join(root, "source-package-out");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

    const report = await readJson(join(out, "tmp", "reports", "style-report.json"));
    assert.equal(report.deliverable_type, "source-package");
    assert.equal(report.apple_adapter, null);
    await assert.rejects(readdir(join(out, "SampleMark.icon")), /ENOENT/);
    await assert.rejects(readdir(join(out, "apple")), /ENOENT/);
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

test("author-icon refuses to replace an unowned non-empty output directory", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "generated-icon");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    await mkdir(out);
    await writeFile(join(out, "unrelated.txt"), "do not delete\n", "utf8");
    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"], { stdio: "pipe" }),
      /Command failed/,
    );
    assert.equal(await readFile(join(out, "unrelated.txt"), "utf8"), "do not delete\n");
  });
});

test("author-icon refreshes owned output without deleting unrelated files", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "generated-icon");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await writeFile(join(out, "unrelated.txt"), "preserve me\n", "utf8");
    await writeFile(join(out, "layers", "user-notes.txt"), "preserve nested notes\n", "utf8");
    await writeFile(join(out, "SampleMark.icon", "Assets", "user-notes.txt"), "preserve bundle notes\n", "utf8");
    await mkdir(join(out, "apple"), { recursive: true });
    await writeFile(join(out, "apple", "user-notes.txt"), "preserve Apple notes\n", "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    assert.equal(await readFile(join(out, "unrelated.txt"), "utf8"), "preserve me\n");
    assert.equal(await readFile(join(out, "layers", "user-notes.txt"), "utf8"), "preserve nested notes\n");
    assert.equal(await readFile(join(out, "SampleMark.icon", "Assets", "user-notes.txt"), "utf8"), "preserve bundle notes\n");
    assert.equal(await readFile(join(out, "apple", "user-notes.txt"), "utf8"), "preserve Apple notes\n");
    const report = await readJson(join(out, "style-report.json"));
    assert.equal(report.name, "SampleMark");
  });
});

test("author-icon rejects a manifest that claims preserved delivery work", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "delivery");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

    const workNote = join(out, "tmp", "work", "reviewer-notes.txt");
    await writeFile(workNote, "preserve me\n", "utf8");
    const reportPath = join(out, "tmp", "reports", "style-report.json");
    const report = await readJson(reportPath);
    report.generated_files.push("tmp/work/reviewer-notes.txt");
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out], { stdio: "pipe" }),
      /Command failed/,
    );
    assert.equal(await readFile(workNote, "utf8"), "preserve me\n");
  });
});

test("author-icon rejects a manifest that claims an unowned nested leaf", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "generated-icon");
    const userFile = join(out, "layers", "user-notes.txt");
    const reportPath = join(out, "style-report.json");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await writeFile(userFile, "keep nested notes\n", "utf8");

    const report = await readJson(reportPath);
    report.generated_files.push("layers/user-notes.txt");
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"], { stdio: "pipe" }),
      /Command failed/,
    );
    assert.equal(await readFile(userFile, "utf8"), "keep nested notes\n");
  });
});

test("author-icon rejects coordinated dot-segment manifest tampering before deleting any leaf", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "generated-icon");
    const reportPath = join(out, "style-report.json");
    const userFile = join(out, "SampleMark.icon", "Assets", "user-owned.svg");
    const disguisedUserFile = "SampleMark.icon/Assets/fake/../user-owned.svg";
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);
    await writeFile(userFile, '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H1V1Z"/></svg>\n', "utf8");

    const report = await readJson(reportPath);
    report.icon_composer_assets.push(disguisedUserFile);
    report.generated_files.push(disguisedUserFile);
    report.generated_directories.push("SampleMark.icon/Assets/fake/..", "SampleMark.icon/Assets/fake");
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"], { stdio: "pipe" }),
      /Command failed/,
    );
    assert.match(await readFile(userFile, "utf8"), /M0 0H1V1Z/);
  });
});

test("author-icon atomically replaces a hardlinked delivery spec without modifying the linked file", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "delivery");
    const workSpec = join(out, "tmp", "work", "spec.json");
    const victim = join(root, "outside-spec.txt");
    const sentinel = "outside output must remain unchanged\n";
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);

    await rm(workSpec);
    await writeFile(victim, sentinel, "utf8");
    await link(victim, workSpec);

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out]);
    assert.equal(await readFile(victim, "utf8"), sentinel);
    assert.deepEqual(await readJson(workSpec), sampleSpec());
  });
});

test("author-icon rejects a symlink output directory without touching its target", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const victim = join(root, "victim");
    const out = join(root, "linked-output");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    await mkdir(victim);
    await writeFile(join(victim, "sentinel.txt"), "keep me\n", "utf8");
    await symlink(victim, out, "dir");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out], { stdio: "pipe" }),
      /Command failed/,
    );
    assert.equal(await readFile(join(victim, "sentinel.txt"), "utf8"), "keep me\n");
  });
});

test("author-icon rejects a symlink delivery work directory without writing outside output", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "delivery");
    const victim = join(root, "victim");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    await mkdir(join(out, "tmp"), { recursive: true });
    await mkdir(victim);
    await writeFile(join(victim, "sentinel.txt"), "keep me\n", "utf8");
    await symlink(victim, join(out, "tmp", "work"), "dir");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out], { stdio: "pipe" }),
      /Command failed/,
    );
    assert.equal(await readFile(join(victim, "sentinel.txt"), "utf8"), "keep me\n");
    await assert.rejects(() => readFile(join(victim, "spec.json")));
  });
});

test("author-icon rejects a symlink delivery spec file without overwriting its target", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "delivery");
    const victim = join(root, "victim-spec.json");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    await writeFile(victim, "keep me\n", "utf8");
    await mkdir(join(out, "tmp", "work"), { recursive: true });
    await symlink(victim, join(out, "tmp", "work", "spec.json"), "file");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out], { stdio: "pipe" }),
      /Command failed/,
    );
    assert.equal(await readFile(victim, "utf8"), "keep me\n");
  });
});

test("author-icon rejects a symlink at a newly named bundle path", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "generated-icon");
    const victim = join(root, "victim");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const renamed = sampleSpec();
    renamed.name = "Renamed Mark";
    await writeFile(specPath, `${JSON.stringify(renamed, null, 2)}\n`, "utf8");
    await mkdir(victim);
    await symlink(victim, join(out, "RenamedMark.icon"), "dir");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"], { stdio: "pipe" }),
      /Command failed/,
    );
    await assert.rejects(() => readFile(join(victim, "icon.json")));
    await assert.rejects(() => readdir(join(victim, "Assets")));
  });
});

test("author-icon refuses a new generated file that collides with an unowned nested file", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "generated-icon");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const collisionPath = join(out, "layers", "04-user-collision.svg");
    await writeFile(collisionPath, "user-owned collision\n", "utf8");
    const expanded = sampleSpec();
    expanded.layers.push({
      name: "user collision",
      svg: '<circle cx="512" cy="512" r="40" fill="#FF0000"/>',
      composer: { format: "svg", reason: "test new semantic accent" },
    });
    await writeFile(specPath, `${JSON.stringify(expanded, null, 2)}\n`, "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"], { stdio: "pipe" }),
      /Command failed/,
    );
    assert.equal(await readFile(collisionPath, "utf8"), "user-owned collision\n");
  });
});

test("author-icon does not offer destructive force-clean for unowned output", async () => {
  await withTempDir(async (root) => {
    const specPath = join(root, "icon-spec.json");
    const out = join(root, "unowned-output");
    await writeFile(specPath, `${JSON.stringify(sampleSpec(), null, 2)}\n`, "utf8");
    await mkdir(out);
    await writeFile(join(out, "sentinel.txt"), "keep me\n", "utf8");

    assert.throws(
      () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--force-clean"], { stdio: "pipe" }),
      /Command failed/,
    );
    assert.equal(await readFile(join(out, "sentinel.txt"), "utf8"), "keep me\n");
  });
});

test("author-icon rejects missing required CLI boundaries", async () => {
  assert.throws(() => execFileSync("node", [scriptPath, "--out", "/tmp/no-spec"], { stdio: "pipe" }));
  assert.throws(() => execFileSync("node", [scriptPath, "--spec", "/tmp/no-spec.json"], { stdio: "pipe" }));
});

test("author-icon accepts optional platform metadata but rejects malformed platform lists", async () => {
  await withTempDir(async (root) => {
    for (const [label, mutate] of [
      ["empty-platforms", (spec) => { spec.target_platforms = []; }],
      ["blank-platform", (spec) => { spec.target_platforms = [""]; }],
    ]) {
      const spec = sampleSpec();
      mutate(spec);
      const specPath = join(root, `${label}.json`);
      await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
      assert.throws(
        () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, `${label}-out`)], { stdio: "pipe" }),
        /Command failed/,
      );
    }
  });
});

test("author-icon rejects non-integer or non-positive generic canvases", async () => {
  await withTempDir(async (root) => {
    for (const canvas of [0, -1, 512.5]) {
      const spec = sampleSpec();
      spec.canvas = canvas;
      const specPath = join(root, `invalid-canvas-${canvas}.json`);
      await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
      assert.throws(
        () => execFileSync("node", [scriptPath, "--spec", specPath, "--out", join(root, `invalid-canvas-${canvas}`)], { stdio: "pipe" }),
        /Command failed/,
      );
    }
  });
});

test("author-icon creates generic assets for non-Apple platforms without an Icon Composer bundle", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    spec.canvas = 512;
    spec.radius = 112;
    spec.target_platforms = ["Android", "Windows", "Web"];
    delete spec.deliverable_type;
    spec.layers[0].svg.content = '<rect width="512" height="512" fill="url(#bg)"/>';
    const specPath = join(root, "generic-spec.json");
    const out = join(root, "generic-icon");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const report = await readJson(join(out, "style-report.json"));
    assert.equal(report.canvas, 512);
    assert.deepEqual(report.target_platforms, ["Android", "Windows", "Web"]);
    assert.equal(report.apple_adapter, null);
    assert.equal(report.preview_png, "SampleMark.preview.png");
    await assert.rejects(() => readFile(join(out, "SampleMark.icon", "icon.json")), /ENOENT/);
  });
});

test("author-icon serializes observed Icon Composer material controls and default appearance specializations", async () => {
  await withTempDir(async (root) => {
    const spec = sampleSpec();
    const defaultFill = structuredClone(spec.fill);
    spec.fill["fill-specializations"] = [
      { value: defaultFill },
      { appearance: "dark", value: { solid: "gray:0.08000,1.00000" } },
    ];
    spec.composer = {
      features: ["refractivity", "specular-location"],
      group: {
        "blend-mode": "screen",
        "blend-mode-specializations": [{ value: "normal" }, { appearance: "dark", value: "screen" }],
        "blur-material": 0.5,
        "blur-material-specializations": [{ value: 0.3 }, { appearance: "tinted", value: 0.6 }],
        specular: "inside",
        "specular-specializations": [{ value: true }, { appearance: "tinted", value: "outside" }],
        opacity: 0.8,
        "opacity-specializations": [{ value: 1 }, { appearance: "dark", value: 0.6 }],
        refractivity: { enabled: true, strength: 0.4, depth: 0.2 },
        translucency: { enabled: true, value: 0.3 },
        shadow: { kind: "neutral", opacity: 0.5 },
      },
    };
    spec.layers[1].composer = {
      ...spec.layers[1].composer,
      opacity: 0.7,
      "opacity-specializations": [{ value: 0.9 }, { appearance: "tinted", value: 0.5 }],
      "fill-specializations": [{ value: { solid: "srgb:1.00000,1.00000,1.00000,1.00000" } }],
    };
    const specPath = join(root, "advanced-composer.json");
    const out = join(root, "advanced-composer");
    await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

    execFileSync("node", [scriptPath, "--spec", specPath, "--out", out, "--layout", "package"]);

    const icon = await readJson(join(out, "SampleMark.icon", "icon.json"));
    const group = icon.groups[0];
    assert.deepEqual(icon.features, ["refractivity", "specular-location"]);
    assert.equal(group.specular, "inside");
    assert.deepEqual(group["specular-specializations"], [{ value: true }, { appearance: "tinted", value: "outside" }]);
    assert.equal(group.opacity, 0.8);
    assert.deepEqual(group["opacity-specializations"], [{ value: 1 }, { appearance: "dark", value: 0.6 }]);
    assert.deepEqual(group["blend-mode-specializations"], [{ value: "normal" }, { appearance: "dark", value: "screen" }]);
    assert.deepEqual(group["blur-material-specializations"], [{ value: 0.3 }, { appearance: "tinted", value: 0.6 }]);
    const mark = group.layers.find((layer) => layer.name === "main mark");
    assert.equal(mark.opacity, 0.7);
    assert.deepEqual(mark["opacity-specializations"], [{ value: 0.9 }, { appearance: "tinted", value: 0.5 }]);
    assert.deepEqual(mark["fill-specializations"], [{ value: { solid: "srgb:1.00000,1.00000,1.00000,1.00000" } }]);
  });
});
