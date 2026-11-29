// Pure fur-fringe measurement maths for the face-tight verification shots.
//
// This module has no DOM, no Playwright and no I/O on purpose: it takes pixel
// data (or the compact per-row summary a browser returns) and produces the
// measurements. `fringe.cjs` owns the browser plumbing and injects the same
// per-row scan into the page; `verify-runtime.cjs` reuses this module through
// `fringe.cjs`.
//
// Definition of the metric (matches the acceptance gate):
//   background   = mean RGB of four 8x8 corner patches (tone mapping shifts
//                  #FF00FF, so it is sampled, never assumed)
//   foreground   = Euclidean RGB distance from background > 12/255
//   outer        = first foreground pixel scanning inward from an edge
//   solid        = first x that begins a run of >= 8 consecutive foreground px
//   fringe(row)  = solid - outer scanning inward (equivalently |solid - outer|:
//                  solid - outer on the left, outer - solid on the right), in
//                  device (PNG) pixels
//   p95          = nearest-rank 95th percentile over every fringe sample in
//                  a viewport (left + right, all rows that have a solid run)

const THRESHOLD = 3; // device pixels, desktop 1280x800 gate
const BACKGROUND = '#FF00FF';
const CORNER_PATCH = 8;
const FOREGROUND_DISTANCE = 12; // Euclidean RGB distance on the 0-255 scale
const SOLID_RUN = 8;

const VIEWPORTS = {
  desktop: {
    width: 1280,
    height: 800,
    dpr: 1,
    isMobile: false,
    hasTouch: false,
    gate: true,
  },
  phone: {
    width: 390,
    height: 844,
    dpr: 2,
    isMobile: true,
    hasTouch: true,
    gate: false,
  },
};

function percentile(sortedAsc, p) {
  if (!sortedAsc.length) return null;
  const rank = Math.ceil((p / 100) * sortedAsc.length);
  return sortedAsc[Math.min(sortedAsc.length - 1, Math.max(0, rank - 1))];
}

function medianOf(sortedAsc) {
  if (!sortedAsc.length) return null;
  const mid = Math.floor(sortedAsc.length / 2);
  return sortedAsc.length % 2 ? sortedAsc[mid] : (sortedAsc[mid - 1] + sortedAsc[mid]) / 2;
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Mean RGB over the four 8x8 corner patches of a top-left-origin RGBA buffer. */
function sampleBackground(rgba, width, height, corner = CORNER_PATCH) {
  if (!rgba || rgba.length < width * height * 4) throw new Error('sampleBackground: RGBA buffer is too small');
  if (width < corner || height < corner) throw new Error('sampleBackground: image is smaller than the corner patch');
  const patches = [
    [0, 0],
    [width - corner, 0],
    [0, height - corner],
    [width - corner, height - corner],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (const [px0, py0] of patches) {
    for (let y = py0; y < py0 + corner; y++) {
      for (let x = px0; x < px0 + corner; x++) {
        const i = (y * width + x) * 4;
        r += rgba[i];
        g += rgba[i + 1];
        b += rgba[i + 2];
        count++;
      }
    }
  }
  return [r / count, g / count, b / count];
}

/** Boolean foreground mask (1 = foreground) as a width*height Uint8Array. */
function buildForegroundMask(rgba, width, height, background, distance = FOREGROUND_DISTANCE) {
  const mask = new Uint8Array(width * height);
  const maxDistanceSq = distance * distance;
  for (let p = 0, i = 0; p < mask.length; p++, i += 4) {
    const dr = rgba[i] - background[0];
    const dg = rgba[i + 1] - background[1];
    const db = rgba[i + 2] - background[2];
    mask[p] = dr * dr + dg * dg + db * db > maxDistanceSq ? 1 : 0;
  }
  return mask;
}

/**
 * Scan every row inward from both edges.
 * Returns per-row `[outer, solid]` pairs plus the foreground bbox.
 */
function scanRows(mask, width, height, solidRun = SOLID_RUN) {
  if (mask.length < width * height) throw new Error('scanRows: mask is smaller than width*height');
  const leftRows = [];
  const rightRows = [];
  let foregroundPixels = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowBase = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[rowBase + x]) {
        foregroundPixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    // Left edge, scanning inward: first foreground pixel, then first run of 8.
    let outerLeft = -1;
    for (let x = 0; x < width; x++) {
      if (mask[rowBase + x]) {
        outerLeft = x;
        break;
      }
    }
    if (outerLeft >= 0) {
      for (let x = outerLeft; x <= width - solidRun; x++) {
        let run = true;
        for (let k = 0; k < solidRun; k++) {
          if (!mask[rowBase + x + k]) {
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

    // Right edge, scanning inward.
    let outerRight = -1;
    for (let x = width - 1; x >= 0; x--) {
      if (mask[rowBase + x]) {
        outerRight = x;
        break;
      }
    }
    if (outerRight >= 0) {
      for (let x = outerRight; x >= solidRun - 1; x--) {
        let run = true;
        for (let k = 0; k < solidRun; k++) {
          if (!mask[rowBase + x - k]) {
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

  const bbox = maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  return { leftRows, rightRows, bbox, foregroundPixels };
}

/**
 * Full pure measurement from an RGBA buffer (top-left origin). This is the
 * reference implementation the browser-side scan mirrors, and the entry point
 * the synthetic tests exercise.
 */
function measurePixels({
  rgba,
  width,
  height,
  background,
  corner = CORNER_PATCH,
  foregroundDistance = FOREGROUND_DISTANCE,
  solidRun = SOLID_RUN,
}) {
  const sampled = background || sampleBackground(rgba, width, height, corner);
  const mask = buildForegroundMask(rgba, width, height, sampled, foregroundDistance);
  const rows = scanRows(mask, width, height, solidRun);
  return {
    width,
    height,
    background: sampled.map((value) => round(value, 2)),
    foregroundPixels: rows.foregroundPixels,
    bbox: rows.bbox,
    leftRows: rows.leftRows,
    rightRows: rows.rightRows,
    source: 'pixels',
  };
}

/** Flatten a compact raw row summary into sorted fringe samples. */
function fringeSamples(raw) {
  // Rows store [outer, solid] for both sides. On the right, solid < outer.
  const left = raw.leftRows.map(([outer, solid]) => solid - outer);
  const right = raw.rightRows.map(([outer, solid]) => outer - solid);
  return { left, right, combined: [...left, ...right].sort((a, b) => a - b) };
}

/**
 * Turn a compact raw summary (the shape returned by the in-page scan) into the
 * per-viewport report entry. `expected` is a VIEWPORTS entry.
 */
function summarizeViewport({ name, png, raw, viewport }) {
  const fringe = fringeSamples(raw);
  const p95 = percentile(fringe.combined, 95);
  const median = medianOf(fringe.combined);
  const totalPixels = raw.width * raw.height;
  return {
    name,
    viewport: `${viewport.width}x${viewport.height} DPR ${viewport.dpr}`,
    cssWidth: viewport.width,
    cssHeight: viewport.height,
    dpr: viewport.dpr,
    devicePixels: {
      width: raw.width,
      height: raw.height,
      expectedWidth: viewport.width * viewport.dpr,
      expectedHeight: viewport.height * viewport.dpr,
    },
    png,
    pixelSource: raw.source || 'unknown',
    backgroundSampled: raw.background.map((value) => round(value, 2)),
    p95,
    median,
    samples: fringe.combined.length,
    leftSamples: fringe.left.length,
    rightSamples: fringe.right.length,
    meanCoverage: totalPixels > 0 ? round(raw.foregroundPixels / totalPixels, 6) : 0,
    foregroundPixels: raw.foregroundPixels,
    bbox: raw.bbox,
    gated: viewport.gate === true,
    pass: p95 !== null && p95 >= THRESHOLD,
  };
}

function withVerify(url) {
  const parsed = new URL(url);
  parsed.searchParams.set('verify', '1');
  return parsed.toString();
}

module.exports = {
  THRESHOLD,
  BACKGROUND,
  CORNER_PATCH,
  FOREGROUND_DISTANCE,
  SOLID_RUN,
  VIEWPORTS,
  withVerify,
  percentile,
  medianOf,
  sampleBackground,
  buildForegroundMask,
  scanRows,
  measurePixels,
  fringeSamples,
  summarizeViewport,
};
