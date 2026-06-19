import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { PNG, scriptsDir } from "./helpers/deps.mjs";

const scriptPath = join(scriptsDir, "shape_facts.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "shape-facts-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function setPixel(png, x, y, rgba) {
  const offset = (y * png.width + x) * 4;
  png.data[offset] = rgba[0];
  png.data[offset + 1] = rgba[1];
  png.data[offset + 2] = rgba[2];
  png.data[offset + 3] = rgba[3];
}

function fillRect(png, minX, minY, maxX, maxY, rgba) {
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      setPixel(png, x, y, rgba);
    }
  }
}

function ringFixture({ shiftX = 0, shiftY = 0 } = {}) {
  const png = new PNG({ width: 64, height: 64 });
  fillRect(png, 0, 0, 63, 63, [0, 85, 254, 255]);
  fillRect(png, 10 + shiftX, 10 + shiftY, 53 + shiftX, 53 + shiftY, [255, 255, 255, 255]);
  fillRect(png, 24 + shiftX, 24 + shiftY, 39 + shiftX, 39 + shiftY, [0, 85, 254, 255]);
  return png;
}

test("shape-facts reports components, holes, and scanline intervals for a clean foreground mask", async () => {
  await withTempDir(async (root) => {
    const inputPath = join(root, "reference.png");
    const reportPath = join(root, "shape-facts.json");
    await writeFile(inputPath, PNG.sync.write(ringFixture()));

    execFileSync("node", [
      scriptPath,
      "--reference",
      inputPath,
      "--out",
      reportPath,
      "--background",
      "#0055FE",
      "--threshold",
      "80",
      "--samples",
      "5",
    ]);

    const report = await readJson(reportPath);
    assert.equal(report.schema_version, 1);
    assert.equal(report.reference.width, 64);
    assert.equal(report.reference.height, 64);
    assert.equal(report.reference.mask.background.hex, "#0055FE");
    assert.equal(report.reference.components.count, 1);
    assert.equal(report.reference.components.interior_count, 1);
    assert.equal(report.reference.components.edge_touching_count, 0);
    assert.deepEqual(report.reference.components.items[0].bbox, { min_x: 10, min_y: 10, max_x: 53, max_y: 53, width: 44, height: 44 });
    assert.equal(report.reference.components.items[0].holes.count, 1);
    assert.deepEqual(report.reference.components.items[0].holes.items[0].bbox, { min_x: 24, min_y: 24, max_x: 39, max_y: 39, width: 16, height: 16 });
    assert.deepEqual(
      report.reference.scanlines.horizontal.find((line) => line.y === 32).intervals,
      [
        [10, 23],
        [40, 53],
      ],
    );
    assert.deepEqual(
      report.reference.scanlines.vertical.find((line) => line.x === 32).intervals,
      [
        [10, 23],
        [40, 53],
      ],
    );
  });
});

test("shape-facts compares candidate drift without approving completion", async () => {
  await withTempDir(async (root) => {
    const referencePath = join(root, "reference.png");
    const candidatePath = join(root, "candidate.png");
    const reportPath = join(root, "shape-facts.json");
    await writeFile(referencePath, PNG.sync.write(ringFixture()));
    await writeFile(candidatePath, PNG.sync.write(ringFixture({ shiftX: 4 })));

    execFileSync("node", [
      scriptPath,
      "--reference",
      referencePath,
      "--candidate",
      candidatePath,
      "--out",
      reportPath,
      "--background",
      "#0055FE",
      "--threshold",
      "80",
      "--samples",
      "5",
    ]);

    const report = await readJson(reportPath);
    assert.equal(report.candidate.components.count, 1);
    assert.equal(report.comparison.diagnostic_only, true);
    assert.equal(report.comparison.not_a_completion_gate, true);
    assert.deepEqual(report.comparison.component_count_delta, { reference: 1, candidate: 1, delta: 0 });
    assert.deepEqual(report.comparison.interior_component_count_delta, { reference: 1, candidate: 1, delta: 0 });
    assert.deepEqual(report.comparison.edge_touching_component_count_delta, { reference: 0, candidate: 0, delta: 0 });
    assert.equal(report.comparison.primary_component.bbox_delta.min_x, 4);
    assert.equal(report.comparison.primary_component.bbox_delta.max_x, 4);
    assert.equal(report.comparison.primary_component.centroid_distance_px, 4);
    assert.equal(report.comparison.scanline_drift.horizontal.max_endpoint_delta_px, 4);
    assert.ok(report.comparison.scanline_drift.vertical.max_endpoint_delta_px > 0);
    assert.deepEqual(report.comparison.summary.component_counts, {
      all_delta: 0,
      interior_delta: 0,
      edge_touching_delta: 0,
    });
    assert.equal(report.comparison.summary.primary_component.centroid_distance_px, 4);
    assert.equal(report.comparison.summary.scanline_drift.horizontal.max_endpoint_delta_px, 4);
    assert.equal(report.comparison.summary.interior_scanline_drift.horizontal.max_endpoint_delta_px, 4);
    assert.ok(report.comparison.summary.interpretation.includes("shape_facts_are_diagnostic_only"));
  });
});

test("shape-facts marks edge-touching components as likely canvas artifacts", async () => {
  await withTempDir(async (root) => {
    const input = ringFixture();
    fillRect(input, 0, 0, 4, 4, [255, 255, 255, 255]);
    const inputPath = join(root, "reference.png");
    const reportPath = join(root, "shape-facts.json");
    await writeFile(inputPath, PNG.sync.write(input));

    execFileSync("node", [
      scriptPath,
      "--reference",
      inputPath,
      "--out",
      reportPath,
      "--background",
      "#0055FE",
      "--threshold",
      "80",
      "--samples",
      "5",
    ]);

    const report = await readJson(reportPath);
    assert.equal(report.reference.components.count, 2);
    assert.equal(report.reference.components.interior_count, 1);
    assert.equal(report.reference.components.edge_touching_count, 1);
    const edgeComponent = report.reference.components.items.find((component) => component.touches_canvas_edge);
    assert.ok(edgeComponent);
    assert.equal(edgeComponent.role_hint, "edge_or_canvas_artifact");
    assert.deepEqual(
      report.reference.interior_scanlines.horizontal.find((line) => line.y === 32).intervals,
      [
        [10, 23],
        [40, 53],
      ],
    );
  });
});
