const crypto = require("crypto");
const { createCanvas } = require("@napi-rs/canvas");
const objectStorage = require("./objectStorage");

const MAX_PREVIEW_PAGES = 100;
const TARGET_WIDTH = 720;
const BLUR_TARGET_WIDTH = 180;

let pdfjsPromise = null;
async function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs");
  }
  return pdfjsPromise;
}

/**
 * Downscales and blurs a canvas in-place on the server so pages 2+ cannot be
 * unblurred on the client.
 */
function createServerBlurredCanvas(sourceCanvas) {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;

  // Step 1: heavy downsample destroys fine glyph detail irreversibly
  const smallW = Math.max(24, Math.round(w * 0.1));
  const smallH = Math.max(24, Math.round(h * 0.1));
  const smallCanvas = createCanvas(smallW, smallH);
  const sCtx = smallCanvas.getContext("2d");
  sCtx.drawImage(sourceCanvas, 0, 0, smallW, smallH);

  // Step 2: upscale back + box/gaussian filter blur
  const outCanvas = createCanvas(w, h);
  const oCtx = outCanvas.getContext("2d");
  oCtx.filter = "blur(10px)";
  oCtx.drawImage(smallCanvas, 0, 0, w, h);
  oCtx.filter = "none";
  oCtx.fillStyle = "rgba(15, 23, 42, 0.08)";
  oCtx.fillRect(0, 0, w, h);

  return outCanvas;
}

/**
 * Rasterizes up to 3 pages of a PDF buffer into WebP preview images in the
 * public `previews/` category. Page 1 is a readable low-DPI thumbnail; pages 2+
 * are server-blurred.
 *
 * @param {Buffer} pdfBuffer
 * @param {string} [sourceKey] - Optional storage key used to derive deterministic hash
 * @returns {Promise<{ previewKeys: string[], pageCount: number }>}
 */
async function generatePdfPreviews(pdfBuffer, sourceKey = "") {
  if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length === 0) {
    return { previewKeys: [], pageCount: 0 };
  }

  const pdfjs = await getPdfJs();
  const data = new Uint8Array(pdfBuffer);
  const loadingTask = pdfjs.getDocument({
    data,
    verbosity: 0,
    useWorkerFetch: false,
    isEvalSupported: false,
  });
  const doc = await loadingTask.promise;
  const pageCount = doc.numPages || 0;
  const pagesToRender = Math.min(pageCount, MAX_PREVIEW_PAGES);

  const hash = crypto
    .createHash("sha256")
    .update(sourceKey || pdfBuffer)
    .digest("hex")
    .slice(0, 32);

  const previewKeys = [];

  for (let pageNum = 1; pageNum <= pagesToRender; pageNum++) {
    const isClear = pageNum <= 3;
    const page = await doc.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetW = isClear ? TARGET_WIDTH : BLUR_TARGET_WIDTH;
    const scale = isClear
      ? Math.min(1.5, Math.max(0.5, targetW / (baseViewport.width || targetW)))
      : Math.min(0.45, Math.max(0.15, targetW / (baseViewport.width || targetW)));
    const viewport = page.getViewport({ scale });

    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;

    const finalCanvas = isClear ? canvas : createServerBlurredCanvas(canvas);
    const webpBuffer = await finalCanvas.encode("webp", isClear ? 80 : 55);

    const previewKey = `previews/${hash}-v2-p${pageNum}.webp`;
    await objectStorage.putObject({
      key: previewKey,
      body: webpBuffer,
      contentType: "image/webp",
    });
    previewKeys.push(previewKey);
  }

  if (typeof doc.destroy === "function") {
    await doc.destroy();
  } else if (typeof loadingTask.destroy === "function") {
    await loadingTask.destroy();
  }
  return { previewKeys, pageCount };
}

module.exports = {
  generatePdfPreviews,
  MAX_PREVIEW_PAGES,
};
