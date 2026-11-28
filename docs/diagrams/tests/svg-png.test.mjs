import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { writeSvgPng } from "../svg-png.mjs";

const prefix = process.env.STUDYFLOW_DIAGRAM_TOOLS;

test("invalid raster arguments fail before using a browser or writing output", async () => {
  await assert.rejects(writeSvgPng(null, "", "diagram.jpg"), /Expected a PNG path/);
  await assert.rejects(writeSvgPng(null, "", "diagram.png", 0), /raster scale/);
});

test("a tall SVG keeps distinct top, middle and final content in the PNG", { skip: !prefix }, async () => {
  const { default: puppeteer } = await import(pathToFileURL(path.join(prefix,
    "node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js")).href);
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "studyflow-png-test-"));
  const output = path.join(directory, "tall.png");
  const browser = await puppeteer.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true, args: ["--no-sandbox", "--allow-file-access-from-files"],
  });
  try {
    const page = await browser.newPage();
    const markup = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="11000">' +
      '<rect width="100" height="11000" fill="white"/>' +
      '<rect width="100" height="100" fill="red"/>' +
      '<rect y="5450" width="100" height="100" fill="lime"/>' +
      '<rect y="10900" width="100" height="100" fill="blue"/></svg>';
    assert.deepEqual(await writeSvgPng(page, markup, output), { width: 200, height: 22000 });
    await page.goto(pathToFileURL(output).href);
    const pixels = await page.evaluate(async () => {
      const img = document.images[0];
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 1; canvas.height = 1;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      return [100, 11000, 21900].map(y => {
        ctx.drawImage(img, 100, y, 1, 1, 0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      });
    });
    assert.deepEqual(pixels, [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255]]);
    await assert.rejects(writeSvgPng(page, "<svg>", output), /Invalid SVG/);
  } finally {
    await browser.close();
    await fs.rm(output, { force: true });
    await fs.rmdir(directory);
  }
});
