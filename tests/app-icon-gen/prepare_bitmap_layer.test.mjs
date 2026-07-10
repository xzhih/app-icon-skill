import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { PNG, scriptsDir } from "./helpers/deps.mjs";

const scriptPath = join(scriptsDir, "prepare_bitmap_layer.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "bitmap-layer-"));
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

test("prepare-bitmap-layer converts white-background dark art to clean black alpha", async () => {
  await withTempDir(async (root) => {
    const input = new PNG({ width: 4, height: 1 });
    setPixel(input, 0, 0, [255, 255, 255, 255]);
    setPixel(input, 1, 0, [235, 235, 235, 255]);
    setPixel(input, 2, 0, [128, 128, 128, 255]);
    setPixel(input, 3, 0, [0, 0, 0, 255]);
    const inputPath = join(root, "input.png");
    const outPath = join(root, "out.png");
    await writeFile(inputPath, PNG.sync.write(input));

    execFileSync("node", [scriptPath, "--input", inputPath, "--out", outPath, "--mode", "dark-on-light", "--padding", "1"]);

    const output = PNG.sync.read(await readFile(outPath));
    assert.deepEqual([output.width, output.height], [4, 1]);
    assert.deepEqual(pixel(output, 0, 0), [0, 0, 0, 0]);
    assert.equal(pixel(output, 1, 0)[0], 0);
    assert.equal(pixel(output, 1, 0)[1], 0);
    assert.equal(pixel(output, 1, 0)[2], 0);
    assert.ok(pixel(output, 1, 0)[3] > 0 && pixel(output, 1, 0)[3] < 80);
    assert.deepEqual(pixel(output, 2, 0).slice(0, 3), [0, 0, 0]);
    assert.ok(pixel(output, 2, 0)[3] > 100 && pixel(output, 2, 0)[3] < 180);
    assert.deepEqual(pixel(output, 3, 0), [0, 0, 0, 255]);
  });
});

test("prepare-bitmap-layer trims transparent padding and adds requested padding", async () => {
  await withTempDir(async (root) => {
    const input = new PNG({ width: 8, height: 8 });
    for (let y = 0; y < input.height; y += 1) {
      for (let x = 0; x < input.width; x += 1) {
        setPixel(input, x, y, [255, 255, 255, 255]);
      }
    }
    setPixel(input, 3, 3, [0, 0, 0, 255]);
    setPixel(input, 4, 3, [0, 0, 0, 255]);
    setPixel(input, 3, 4, [0, 0, 0, 255]);
    setPixel(input, 4, 4, [0, 0, 0, 255]);
    const inputPath = join(root, "input.png");
    const outPath = join(root, "out.png");
    await writeFile(inputPath, PNG.sync.write(input));

    execFileSync("node", [scriptPath, "--input", inputPath, "--out", outPath, "--padding", "1"]);

    const output = PNG.sync.read(await readFile(outPath));
    assert.deepEqual([output.width, output.height], [4, 4]);
    assert.deepEqual(pixel(output, 0, 0), [0, 0, 0, 0]);
    assert.deepEqual(pixel(output, 1, 1), [0, 0, 0, 255]);
  });
});

test("prepare-bitmap-layer can preserve the source canvas for positioned PNG fallbacks", async () => {
  await withTempDir(async (root) => {
    const input = new PNG({ width: 8, height: 8 });
    for (let y = 0; y < input.height; y += 1) {
      for (let x = 0; x < input.width; x += 1) {
        setPixel(input, x, y, [255, 255, 255, 255]);
      }
    }
    setPixel(input, 5, 2, [0, 0, 0, 255]);
    const inputPath = join(root, "input.png");
    const outPath = join(root, "out.png");
    await writeFile(inputPath, PNG.sync.write(input));

    execFileSync("node", [scriptPath, "--input", inputPath, "--out", outPath, "--preserve-canvas"]);

    const output = PNG.sync.read(await readFile(outPath));
    assert.deepEqual([output.width, output.height], [8, 8]);
    assert.deepEqual(pixel(output, 5, 2), [0, 0, 0, 255]);
    assert.deepEqual(pixel(output, 0, 0), [0, 0, 0, 0]);
  });
});
