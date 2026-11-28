import fs from "node:fs/promises";

/**
 * Rasterize one trusted, self-contained report SVG without viewport screenshots.
 * @param {import('puppeteer-core').Page} page Local browser page; no user session.
 * @param {string} markup Complete SVG with explicit positive width/height.
 * @param {string} outputPath Caller-allowlisted .png path; replaced on success.
 * @param {number} [scale=2] Raster scale, >0 and <=2. No text/layout is changed.
 * @returns {Promise<{width: number, height: number}>} Written PNG dimensions.
 * @throws {Error} Invalid SVG/scale/path, canvas limit, decode or file failure.
 * Input contains diagram markup only. No network or application data is used.
 */
export async function writeSvgPng(page, markup, outputPath, scale = 2) {
  if (!outputPath.endsWith(".png") || !Number.isFinite(scale) || scale <= 0 || scale > 2) {
    throw new Error("Expected a PNG path and a raster scale in (0, 2]");
  }
  const result = await page.evaluate(async ({ markup, scale }) => {
    const svg = new DOMParser().parseFromString(markup, "image/svg+xml");
    if (svg.querySelector("parsererror") || svg.documentElement.localName !== "svg") {
      throw new Error("Invalid SVG markup");
    }
    const width = Math.ceil(Number.parseFloat(svg.documentElement.getAttribute("width")) * scale);
    const height = Math.ceil(Number.parseFloat(svg.documentElement.getAttribute("height")) * scale);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 ||
        width > 32767 || height > 32767 || width * height > 268435456) {
      throw new Error("Report SVG exceeds the safe PNG canvas limit");
    }
    const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      // CPU readback avoids compositor tiling/repeated-header artifacts in
      // screenshots of very tall SVG elements.
      const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
      if (!ctx) throw new Error("PNG raster context is unavailable");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/png");
      if (!dataUrl.startsWith("data:image/png;base64,")) throw new Error("PNG encoding failed");
      return { width, height, base64: dataUrl.slice("data:image/png;base64,".length) };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, { markup, scale });
  await fs.writeFile(outputPath, Buffer.from(result.base64, "base64"));
  return { width: result.width, height: result.height };
}
