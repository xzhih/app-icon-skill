import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { PNG, scriptsDir } from "./helpers/deps.mjs";

const scriptPath = join(scriptsDir, "prepare_foreground_layer.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "foreground-layer-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

function setPixel(png, x, y, rgba) {
  const offset = (y * png.width + x) * 4;
  png.data[offset] = rgba[0];
  png.data[offset + 1] = rgba[1];
  png.data[offset + 2] = rgba[2];
  png.data[offset + 3] = rgba[3];
}

function pixel(png, x, y) {
  const offset = (y * png.width + x) * 4;
  return [
    png.data[offset],
    png.data[offset + 1],
    png.data[offset + 2],
    png.data[offset + 3],
  ];
}

test("prepare-foreground-layer keeps the main light foreground component and removes isolated highlights", async () => {
  await withTempDir(async (root) => {
    const input = new PNG({ width: 12, height: 12 });
    for (let y = 0; y < input.height; y += 1) {
      for (let x = 0; x < input.width; x += 1) {
        setPixel(input, x, y, [12, 13, 13, 255]);
      }
    }
    setPixel(input, 1, 1, [230, 230, 225, 255]);
    setPixel(input, 1, 2, [218, 218, 214, 255]);
    for (let y = 4; y <= 8; y += 1) {
      for (let x = 4; x <= 8; x += 1) {
        setPixel(input, x, y, [238, 238, 234, 255]);
      }
    }

    const inputPath = join(root, "input.png");
    const outPath = join(root, "out.png");
    await writeFile(inputPath, PNG.sync.write(input));

    execFileSync("node", [
      scriptPath,
      "--input",
      inputPath,
      "--out",
      outPath,
      "--mode",
      "light-on-dark",
      "--threshold",
      "180",
      "--alpha-low",
      "120",
      "--alpha-high",
      "220",
      "--color",
      "#ffffff",
    ]);

    const output = PNG.sync.read(await readFile(outPath));
    assert.deepEqual([output.width, output.height], [12, 12]);
    assert.equal(pixel(output, 1, 1)[3], 0);
    assert.equal(pixel(output, 1, 2)[3], 0);
    assert.deepEqual(pixel(output, 6, 6), [255, 255, 255, 255]);
    assert.deepEqual(pixel(output, 0, 0), [0, 0, 0, 0]);
  });
});

test("prepare-foreground-layer can preserve source foreground RGB with a minimum channel floor", async () => {
  await withTempDir(async (root) => {
    const input = new PNG({ width: 4, height: 4 });
    for (let y = 0; y < input.height; y += 1) {
      for (let x = 0; x < input.width; x += 1) {
        setPixel(input, x, y, [8, 9, 10, 255]);
      }
    }
    setPixel(input, 1, 1, [170, 180, 190, 255]);
    setPixel(input, 2, 1, [220, 225, 230, 255]);
    setPixel(input, 1, 2, [220, 225, 230, 255]);
    setPixel(input, 2, 2, [220, 225, 230, 255]);

    const inputPath = join(root, "input.png");
    const outPath = join(root, "out.png");
    await writeFile(inputPath, PNG.sync.write(input));

    execFileSync("node", [
      scriptPath,
      "--input",
      inputPath,
      "--out",
      outPath,
      "--mode",
      "light-on-dark",
      "--threshold",
      "150",
      "--alpha-low",
      "120",
      "--alpha-high",
      "220",
      "--preserve-rgb",
      "--min-rgb",
      "200",
    ]);

    const output = PNG.sync.read(await readFile(outPath));
    assert.deepEqual(pixel(output, 1, 1).slice(0, 3), [200, 200, 200]);
    assert.deepEqual(pixel(output, 2, 2).slice(0, 3), [220, 225, 230]);
    assert.deepEqual(pixel(output, 0, 0), [0, 0, 0, 0]);
  });
});

test("prepare-foreground-layer can keep multiple non-background foreground components", async () => {
  await withTempDir(async (root) => {
    const input = new PNG({ width: 12, height: 12 });
    for (let y = 0; y < input.height; y += 1) {
      for (let x = 0; x < input.width; x += 1) {
        setPixel(input, x, y, [4, 5, 6, 255]);
      }
    }
    setPixel(input, 2, 5, [160, 20, 30, 255]);
    setPixel(input, 3, 5, [180, 24, 32, 255]);
    setPixel(input, 8, 6, [20, 40, 190, 255]);
    setPixel(input, 9, 6, [22, 44, 205, 255]);

    const inputPath = join(root, "input.png");
    const outPath = join(root, "out.png");
    await writeFile(inputPath, PNG.sync.write(input));

    execFileSync("node", [
      scriptPath,
      "--input",
      inputPath,
      "--out",
      outPath,
      "--mode",
      "non-background",
      "--background",
      "#000000",
      "--threshold",
      "40",
      "--alpha-low",
      "20",
      "--alpha-high",
      "80",
      "--keep-components",
      "all",
      "--preserve-rgb",
    ]);

    const output = PNG.sync.read(await readFile(outPath));
    assert.ok(pixel(output, 2, 5)[3] > 0);
    assert.ok(pixel(output, 9, 6)[3] > 0);
    assert.deepEqual(pixel(output, 0, 0), [0, 0, 0, 0]);
  });
});

test("prepare-foreground-layer extracts light foreground from colored backgrounds", async () => {
  await withTempDir(async (root) => {
    const input = new PNG({ width: 8, height: 8 });
    for (let y = 0; y < input.height; y += 1) {
      for (let x = 0; x < input.width; x += 1) {
        setPixel(input, x, y, [0, 198, 232, 255]);
      }
    }
    setPixel(input, 3, 3, [235, 245, 248, 255]);
    setPixel(input, 4, 3, [220, 230, 236, 255]);
    setPixel(input, 3, 4, [210, 224, 232, 255]);
    setPixel(input, 4, 4, [238, 248, 250, 255]);

    const inputPath = join(root, "input.png");
    const outPath = join(root, "out.png");
    await writeFile(inputPath, PNG.sync.write(input));

    execFileSync("node", [
      scriptPath,
      "--input",
      inputPath,
      "--out",
      outPath,
      "--mode",
      "light-on-color",
      "--threshold",
      "190",
      "--alpha-low",
      "170",
      "--alpha-high",
      "235",
      "--keep-components",
      "largest",
      "--preserve-rgb",
    ]);

    const output = PNG.sync.read(await readFile(outPath));
    assert.ok(pixel(output, 3, 3)[3] > 0);
    assert.deepEqual(pixel(output, 0, 0), [0, 0, 0, 0]);
  });
});
