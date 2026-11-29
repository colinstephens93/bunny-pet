// Face-tight fur-fringe capture + report.
//
//   node verification/fringe.cjs [baseUrl]
//
// Browser plumbing only: launch Playwright, isolate the bunny on a flat
// background, grab the WebGL canvas pixels, scan rows inside the page and hand
// the compact per-row summary to the pure maths in fringe-lib.cjs. This module
// also exports runFringeSuite() so verify-runtime.cjs can reuse it in-process.

const fs = require('fs');
const path = require('path');
const {
  THRESHOLD,
  BACKGROUND,
  CORNER_PATCH,
  FOREGROUND_DISTANCE,
  SOLID_RUN,
  VIEWPORTS,
  withVerify,
  summarizeViewport,
} = require('./fringe-lib.cjs');

function loadChromium() {
  try {
    return require('playwright').chromium;
  } catch {
    const fallback =
      process.env.PLAYWRIGHT_PATH ||
      'C:\\Users\\colin\\Documents\\DeepSeek\\duramaxsimulatorblender\\sandboxforgamedev\\node_modules\\playwright';
    return require(fallback).chromium;
  }
}
const chromium = loadChromium();

const REPO = path.resolve(__dirname, '..');
const DEFAULT_BASE = 'http://127.0.0.1:5199/';
const SHOTS = path.join(__dirname, 'shots');

/**
 * Force a fresh faceTight render and read the WebGL canvas back as a compact
 * row summary. Preferred source is createImageBitmap(canvas) ->
 * OffscreenCanvas.getImageData; a synchronous gl.readPixels taken immediately
 * after the render is the fallback when the compositor has already cleared the
 * drawing buffer. Only per-row pairs, the bbox and the sampled background
 * colour cross into Node.
 */
async function extractFringeRows(page) {
  return page.evaluate(
    async ({ corner, maxDistance, solidRun }) => {
      const canvas = document.getElementById('scene');
      if (!canvas) throw new Error('#scene canvas not found');
      const width = canvas.width;
      const height = canvas.height;
      if (!width || !height) throw new Error(`#scene canvas has no drawing buffer (${width}x${height})`);

      // Re-render synchronously: this keeps the drawing buffer valid in this task.
      window.__melt.setShot('faceTight');

      // Backup readback, taken before any await so the compositor cannot clear it.
      let readback = null;
      try {
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        if (gl) {
          readback = new Uint8Array(width * height * 4);
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, readback);
        }
      } catch {
        readback = null;
      }

      // Preferred path: canvas snapshot -> OffscreenCanvas -> RGBA.
      let bitmapData = null;
      try {
        const image = await createImageBitmap(canvas);
        const offscreen = new OffscreenCanvas(image.width, image.height);
        const ctx = offscreen.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(image, 0, 0);
        if (typeof image.close === 'function') image.close();
        bitmapData = ctx.getImageData(0, 0, offscreen.width, offscreen.height);
      } catch {
        bitmapData = null;
      }

      // A snapshot that does not contain the flat magenta background is stale
      // (or the drawing buffer was cleared); use the synchronous readback.
      // Average each 8x8 patch so one stray antialiased pixel cannot decide.
      const patchIsMagenta = (data, w, h, px0, py0) => {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let y = py0; y < py0 + corner; y++) {
          for (let x = px0; x < px0 + corner; x++) {
            const i = (y * w + x) * 4;
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
          }
        }
        const n = corner * corner;
        return r / n > 140 && g / n < 120 && b / n > 140;
      };
      const looksMagenta = (data, w, h) => {
        const patches = [
          [0, 0],
          [w - corner, 0],
          [0, h - corner],
          [w - corner, h - corner],
        ];
        let hits = 0;
        for (const [px0, py0] of patches) {
          if (patchIsMagenta(data, w, h, px0, py0)) hits++;
        }
        // One corner may clip the bunny's body at very tight framings; three
        // magenta corners still prove this is the isolated flat-background shot.
        return hits >= 3;
      };

      let data;
      let w;
      let h;
      let source;
      if (bitmapData && looksMagenta(bitmapData.data, bitmapData.width, bitmapData.height)) {
        data = bitmapData.data;
        w = bitmapData.width;
        h = bitmapData.height;
        source = 'createImageBitmap+OffscreenCanvas';
      } else if (readback && looksMagenta(readback, width, height)) {
        // readPixels is bottom-up; flip to a top-left-origin buffer.
        const stride = width * 4;
        data = new Uint8ClampedArray(width * height * 4);
        for (let y = 0; y < height; y++) {
          data.set(readback.subarray((height - 1 - y) * stride, (height - y) * stride), y * stride);
        }
        w = width;
        h = height;
        source = 'gl.readPixels';
      } else {
        throw new Error('canvas pixel readback is blank or missing the flat magenta background');
      }

      // Background sampled from four 8x8 corner patches, never assumed.
      const patches = [
        [0, 0],
        [w - corner, 0],
        [0, h - corner],
        [w - corner, h - corner],
      ];
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let patchPixels = 0;
      for (const [px0, py0] of patches) {
        for (let y = py0; y < py0 + corner; y++) {
          for (let x = px0; x < px0 + corner; x++) {
            const i = (y * w + x) * 4;
            sumR += data[i];
            sumG += data[i + 1];
            sumB += data[i + 2];
            patchPixels++;
          }
        }
      }
      const background = [sumR / patchPixels, sumG / patchPixels, sumB / patchPixels];
      const maxDistanceSq = maxDistance * maxDistance;

      const rowMask = new Uint8Array(w);
      const leftRows = [];
      const rightRows = [];
      let foregroundPixels = 0;
      let minX = w;
      let minY = h;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < h; y++) {
        const rowBase = y * w;
        for (let x = 0; x < w; x++) {
          const i = (rowBase + x) * 4;
          const dr = data[i] - background[0];
          const dg = data[i + 1] - background[1];
          const db = data[i + 2] - background[2];
          const foreground = dr * dr + dg * dg + db * db > maxDistanceSq ? 1 : 0;
          rowMask[x] = foreground;
          if (foreground) {
            foregroundPixels++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }

        // Left edge: outer = first foreground, solid = first run of >= 8.
        let outerLeft = -1;
        for (let x = 0; x < w; x++) {
          if (rowMask[x]) {
            outerLeft = x;
            break;
          }
        }
        if (outerLeft >= 0) {
          for (let x = outerLeft; x <= w - solidRun; x++) {
            let run = true;
            for (let k = 0; k < solidRun; k++) {
              if (!rowMask[x + k]) {
                run = false;
                break;
              }
            }
            if (run) {
              leftRows.push([outerLeft, x]);
              break;
            }
          }
        }

        // Right edge: same scan inward.
        let outerRight = -1;
        for (let x = w - 1; x >= 0; x--) {
          if (rowMask[x]) {
            outerRight = x;
            break;
          }
        }
        if (outerRight >= 0) {
          for (let x = outerRight; x >= solidRun - 1; x--) {
            let run = true;
            for (let k = 0; k < solidRun; k++) {
              if (!rowMask[x - k]) {
                run = false;
                break;
              }
            }
            if (run) {
              rightRows.push([outerRight, x]);
              break;
            }
          }
        }
      }

      return {
        width: w,
        height: h,
        source,
        background,
        foregroundPixels,
        bbox: maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
        leftRows,
        rightRows,
      };
    },
    { corner: CORNER_PATCH, maxDistance: FOREGROUND_DISTANCE, solidRun: SOLID_RUN },
  );
}

/**
 * Open a fresh page for one viewport, isolate the bunny, save the face-tight
 * PNG and measure that exact frame.
 */
async function captureFringe(browser, baseUrl, name, pngFile) {
  const viewport = VIEWPORTS[name];
  if (!viewport) throw new Error(`unknown fringe viewport: ${name}`);
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: viewport.dpr,
    isMobile: viewport.isMobile,
    hasTouch: viewport.hasTouch,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  try {
    await page.goto(withVerify(baseUrl), { waitUntil: 'load' });
    await page.waitForFunction(() => window.__melt && window.__melt.getState().ready === true, null, {
      timeout: 60000,
    });
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      window.__melt.setPaused(true);
      window.__melt.setUI(false);
      window.__melt.setRoomVisible(false);
      window.__melt.setBackground('#FF00FF');
      window.__melt.setShot('faceTight');
    });
    await page.waitForTimeout(250);

    // Save the reviewable shot first so a measurement failure still leaves a PNG.
    let png = null;
    if (pngFile) {
      fs.mkdirSync(path.dirname(pngFile), { recursive: true });
      await page.screenshot({ path: pngFile, type: 'png' });
      png = path.relative(REPO, pngFile).split(path.sep).join('/');
    }

    const raw = await extractFringeRows(page);
    const summary = summarizeViewport({ name, png, raw, viewport });
    summary.consoleErrors = errors;
    return summary;
  } finally {
    await context.close();
  }
}

/** Both viewports; shared by fringe.cjs and verify-runtime.cjs. */
async function runFringeSuite(browser, baseUrl, shotsDir = SHOTS) {
  fs.mkdirSync(shotsDir, { recursive: true });
  const viewports = {};
  for (const name of Object.keys(VIEWPORTS)) {
    const viewport = VIEWPORTS[name];
    const pngFile = path.join(shotsDir, `face-tight-${name}.png`);
    try {
      viewports[name] = await captureFringe(browser, baseUrl, name, pngFile);
    } catch (error) {
      // Keep the suite alive so one bad viewport cannot abort a runtime run.
      viewports[name] = {
        name,
        viewport: `${viewport.width}x${viewport.height} DPR ${viewport.dpr}`,
        png: path.relative(REPO, pngFile).split(path.sep).join('/'),
        error: error.message,
        p95: null,
        median: null,
        samples: 0,
        meanCoverage: 0,
        bbox: null,
        gated: viewport.gate === true,
        pass: false,
        consoleErrors: [],
      };
    }
  }
  return {
    generatedAt: new Date().toISOString(),
    base: withVerify(baseUrl),
    threshold: THRESHOLD,
    background: BACKGROUND,
    foregroundDistance: FOREGROUND_DISTANCE,
    solidRun: SOLID_RUN,
    pass: viewports.desktop ? viewports.desktop.pass === true : false,
    viewports,
  };
}

async function main() {
  const baseInput = process.argv[2] || DEFAULT_BASE;
  const browser = await chromium.launch({
    headless: false,
    args: [
      '--use-angle=d3d11',
      '--force_high_performance_gpu',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--enable-gpu-rasterization',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--window-size=1400,900',
    ],
  });

  let report = null;
  try {
    report = await runFringeSuite(browser, baseInput, SHOTS);
    fs.writeFileSync(path.join(REPO, 'verification', 'fringe-report.json'), JSON.stringify(report, null, 2));
    for (const name of Object.keys(report.viewports)) {
      const view = report.viewports[name];
      const gate = view.gated ? 'gate: p95 >= 3' : 'recorded, not gated';
      if (view.error) {
        console.log(`FAIL  ${name}  measurement error: ${view.error}  (${gate})`);
        continue;
      }
      const bbox = view.bbox ? JSON.stringify(view.bbox) : 'none';
      console.log(
        `${view.pass ? 'PASS' : 'FAIL'}  ${name}  p95=${view.p95 === null ? 'n/a' : view.p95} px  median=${
          view.median === null ? 'n/a' : view.median
        }  samples=${view.samples}  coverage=${view.meanCoverage}  bbox=${bbox}  (${gate})`,
      );
    }
    console.log(`desktop fringe gate: p95 >= ${report.threshold} device px -> ${report.pass ? 'PASS' : 'FAIL'}`);
    console.log('written: verification/fringe-report.json');
  } finally {
    await browser.close();
  }
  process.exitCode = report && report.pass ? 0 : 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = {
  extractFringeRows,
  captureFringe,
  runFringeSuite,
};
