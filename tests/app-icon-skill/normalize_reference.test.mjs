import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { PNG, scriptsDir } from "./helpers/deps.mjs";

const scriptPath = join(scriptsDir, "normalize_reference.mjs");

async function withTempDir(fn) {
  const root = await mkdtemp(join(tmpdir(), "normalize-reference-"));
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

test("normalize-reference renders a fixed-size PNG with the requested icon mask", async () => {
  await withTempDir(async (root) => {
    const input = new PNG({ width: 4, height: 4 });
    for (let y = 0; y < input.height; y += 1) {
      for (let x = 0; x < input.width; x += 1) {
        setPixel(input, x, y, [0, 0, 0, 255]);
      }
    }
    const inputPath = join(root, "input.png");
    const outPath = join(root, "reference.png");
    await writeFile(inputPath, PNG.sync.write(input));

    execFileSync("node", [scriptPath, "--input", inputPath, "--out", outPath, "--width", "16", "--radius", "4"]);

    const output = PNG.sync.read(await readFile(outPath));
    assert.deepEqual([output.width, output.height], [16, 16]);
    assert.equal(pixel(output, 0, 0)[3], 0);
    assert.deepEqual(pixel(output, 8, 8), [0, 0, 0, 255]);
  });
});
